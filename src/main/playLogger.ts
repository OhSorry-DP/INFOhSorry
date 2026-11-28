// 플레이 기록기 (런타임): 실행 중인 bm2dx.exe 메모리를 주기적으로 읽어서,
// 플레이 중 -> 결과 화면으로 바뀌는 순간에만 한 줄을 plays.csv 에 추가한다.
// 규칙과 열 정의: docs/play-logger.md
import { appendFileSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'fs';
import { buildPlayErrorRow, PLAY_CSV_KEYS } from '../shared/uploadSnapshot';
import { dirname } from 'path';
import { accountPlayCsvPath, accountPlayDetailPath } from './accountTsvStore';
import { LANE_BLOCK_WORDS, PLAY_DETAIL_LAYOUT, PlayDetailTracker, type DetailSample } from './playDetail';
import { closeHandle, findInfinitas, readBytes, type InfinitasHandle } from './memory';
import type { PlayLoggerLayout, PlayLoggerSelection } from './offsetsRemote';
import {
  PLAY_LOG_HEADER,
  PLAY_LOG_HEADER_V2,
  PLAY_LOG_HEADER_V3,
  playSpeedFromSettingValue,
  PLAY_LOG_LAYOUT as L,
  PREFERRED_BASE,
  buildPlayRow,
  csvField,
  decideState,
  findMarkerDelta,
  lookupSongInBuffer,
  parseOffsetsText,
  resolvePlay,
  aggregateAbortedJudge,
  type PlayState,
} from './playLog';

const GAME_EXE = 'bm2dx.exe';
const TICK_ATTACHED_MS = 500;
const TICK_DETACHED_MS = 2000;
// 결과 화면 진입 후 값이 안정될 때까지 기다리는 시간
const RESULT_SETTLE_MS = 1500;
// 플레이 중 판정 카운터를 읽는 간격. 짧을수록 등급별 FAST/SLOW 짝짓기가 정확하다 (docs/play-logger.md 12장)
const DETAIL_SAMPLE_MS = 4;

export interface PlayLoggerOptions {
  appVersion?: string;
  getGameVersion?: (handle: InfinitasHandle) => string | null;
  /** 저장 순간 게임 핸들에서 실제 계정을 확인한다. */
  getAccount: (handle: InfinitasHandle) => string | null;
  onAppend: (event: { iidxId: string }) => void;
  /** Reflux 가 쓰는 offsets.txt 경로 (songList, judgeData, playSettings, playData 를 여기서 읽는다) */
  offsetsPath: string;
  log: (line: string) => void;
  selectPlayLoggerLayout?: (gameVersion: string, startedAt: number, now: number) => PlayLoggerSelection;
}

interface Addresses {
  judge: bigint;
  playSettings: bigint;
  playData: bigint;
  songList: bigint;
  /** 배틀에서 곡 정보를 얻는 블록. offsets.txt 에 없으면 null (일반 플레이만 기록) */
  currentSong: bigint | null;
  marker: bigint | null;
}

// play_speed 열이 생기기 전(21열) 파일: 첫 줄만 새 헤더로 바꾼다. 옛 줄은 그대로 두며 마지막 칸이 빈 값(NULL)으로 읽힌다.
const headerChecked = new Set<string>();
function upgradeHeader(csvPath: string): void {
  if (headerChecked.has(csvPath)) return;
  const text = readFileSync(csvPath, 'utf8');
  const nl = text.indexOf('\n');
  const first = (nl < 0 ? text : text.slice(0, nl)).replace(/\r$/, '');
  const legacyHeader = 'timestamp,song_id,title,difficulty,notes,ex_score,pgreat,great,miss_count,clear_lamp,dj_rate_pct,dj_rank,judge_16,settings_p1_11,settings_p2_11,battle_flag,gauge_p1_w77,gauge_p2_w78,source';
  if ([PLAY_LOG_HEADER_V2, PLAY_LOG_HEADER_V3, legacyHeader].includes(first)) {
    const lineEnding = nl < 0 ? '\n' : text.slice(nl - (nl > 0 && text[nl - 1] === '\r' ? 1 : 0), nl + 1);
    writeFileSync(csvPath, PLAY_LOG_HEADER + lineEnding + (nl < 0 ? '' : text.slice(nl + 1)), 'utf8');
  }
  headerChecked.add(csvPath);
}

function ints(handle: unknown, addr: bigint, n: number): number[] {
  const b = readBytes(handle, addr, n * 4);
  return Array.from({ length: n }, (_, i) => b.readInt32LE(i * 4));
}

// 플레이 기록기를 시작한다. 반환값은 정지 함수.
export function startPlayLogger(opts: PlayLoggerOptions): () => void {
  let stopped = false;
  let timer: NodeJS.Timeout | null = null;
  let handle: InfinitasHandle | null = null;
  let addr: Addresses | null = null;
  let prev: PlayState | null = null;
  let busy = false;
  let pid: number | null = null;
  let versions = { appVersion: opts.appVersion ?? '', gameVersion: '' };
  const observed = new Set<string>();
  let fingerprint: { mtimeMs: number; size: number } | null = null;
  let attachedAt = 0;
  let detailTracker: PlayDetailTracker | null = null;
  let sampler: NodeJS.Timeout | null = null;
  let layoutStartedAt: number | null = null;
  let layout: PlayLoggerLayout | null = null;
  let layoutSelectionDone = false;
  let blockedDiagnostic = '';
  type Captured = { sample: DetailSample; p1Settings: number[]; p2Settings: number[]; gauge: [number, number]; playSpeed: number | null; laneOrderP1: string; laneOrderP2: string };
  type Ending = { captured: Captured | null; playData: number[]; currentSong: number[]; readError: unknown | null };
  let lastPositiveSample: DetailSample | null = null;
  let lastExtras: Omit<Captured, 'sample'> | null = null;
  let ending: Ending | null = null;
  let detailFrozen = false;

  const clearPlay = (): void => { lastPositiveSample = null; lastExtras = null; ending = null; detailFrozen = false; };

  const account = (game: InfinitasHandle): string | null => {
    try {
      const id = opts.getAccount(game);
      return id && /^[A-Z]\d{12}$/.test(id) ? id : null;
    } catch { return null; }
  };
  const append = (iidxId: string, row: string): boolean => {
    try {
      const csvPath = accountPlayCsvPath(iidxId);
      if (!csvPath) throw new Error('Invalid account CSV path');
      mkdirSync(dirname(csvPath), { recursive: true });
      if (!existsSync(csvPath)) writeFileSync(csvPath, PLAY_LOG_HEADER + '\n', 'utf8');
      else upgradeHeader(csvPath);
      appendFileSync(csvPath, row + '\n', 'utf8');
    } catch (e) {
      diagnose(-4, iidxId, String(e));
      return false;
    }
    opts.onAppend({ iidxId });
    return true;
  };
  const diagnose = (code: number, iidxId: string | null, detail = ''): void => {
    const timestamp = new Date().toISOString();
    const key = `${pid}/${code}/${iidxId ?? '?'}`;
    if (observed.has(key) || observed.has(`${pid}/${code}/?`)) return;
    observed.add(key);
    opts.log(`[playlog] error ${code} pid=${pid} id=${iidxId ?? '?'} ${detail}`);
    if (code === -1 || code === -4 || !iidxId) return;
    const row = buildPlayErrorRow(code, versions, timestamp);
    append(iidxId, PLAY_CSV_KEYS.map(key => csvField(row[key])).join(','));
  };
  const sameFile = (a: { mtimeMs: number; size: number }, b: { mtimeMs: number; size: number }): boolean =>
    a.mtimeMs === b.mtimeMs && a.size === b.size;

  const stopSampler = (): void => {
    if (sampler) clearTimeout(sampler);
    sampler = null;
  };
  const readDetailSample = (activeLayout: PlayLoggerLayout | null = layout): DetailSample => {
    const a = addr!;
    const h = handle!.handle;
    return {
      judge: ints(h, a.judge, 16),
      p1Lanes: ints(h, a.judge + BigInt((activeLayout?.detail.laneWordsP1 ?? PLAY_DETAIL_LAYOUT.laneWordsP1) * 4), LANE_BLOCK_WORDS),
      p2Lanes: ints(h, a.judge + BigInt((activeLayout?.detail.laneWordsP2 ?? PLAY_DETAIL_LAYOUT.laneWordsP2) * 4), LANE_BLOCK_WORDS),
      at: performance.now(),
    };
  };
  // 플레이 중에만 짧은 간격으로 읽는다. 실패하면 상세 기록만 포기하고 plays.csv 기록은 그대로 둔다.
  const startSampler = (): void => {
    if (sampler || !handle || !addr) return;
    const tracker = new PlayDetailTracker();
    detailTracker = tracker;
    let previousSample: DetailSample | null = null;
    const step = (): void => {
      if (stopped || !handle || !addr || detailTracker !== tracker) { sampler = null; return; }
      let sample: DetailSample;
      try {
        sample = readDetailSample();
        if (previousSample) {
          const total = (values: number[], start: number, end: number): number => values.slice(start, end).reduce((sum, n) => sum + n, 0);
          if (total(sample.judge, 0, 5) < total(previousSample.judge, 0, 5)
            || total(sample.judge, 5, 10) < total(previousSample.judge, 5, 10)
            || total(sample.p1Lanes, 0, sample.p1Lanes.length) < total(previousSample.p1Lanes, 0, previousSample.p1Lanes.length)
            || total(sample.p2Lanes, 0, sample.p2Lanes.length) < total(previousSample.p2Lanes, 0, previousSample.p2Lanes.length)) tracker.freeze();
        }
        tracker.feed(sample);
        previousSample = sample;
      }
      catch (e) {
        opts.log(`[playlog] detail sampling stopped: ${String(e)}`);
        detailTracker = null;
        sampler = null;
        return;
      }
      if (sample.judge.slice(0, 10).reduce((sum, n) => sum + n, 0) > 0 && !detailFrozen) lastPositiveSample = sample;
      sampler = setTimeout(step, DETAIL_SAMPLE_MS);
    };
    sampler = setTimeout(step, 0);
  };

  const detach = (): void => {
    stopSampler();
    detailTracker = null;
    clearPlay();
    try {
      if (handle) closeHandle(handle.handle);
    } catch {
      /* 이미 닫힌 핸들 */
    }
    handle = null;
    addr = null;
    prev = null;
    fingerprint = null;
    attachedAt = 0;
    layout = null;
    layoutSelectionDone = false;
    layoutStartedAt = null;
  };

  // 게임에 붙는다. offsets.txt 가 없거나 게임이 떠 있지 않으면 false
  const attach = (): boolean => {
    if (handle) return true;
    const found = findInfinitas(GAME_EXE);
    if (!found) {
      layoutStartedAt = null;
      pid = null;
      observed.clear();
      return false;
    }
    try {
      if (pid !== found.pid) {
        layoutStartedAt = performance.now();
        layout = null;
        layoutSelectionDone = false;
        blockedDiagnostic = '';
        pid = found.pid;
        observed.clear();
        versions = { appVersion: opts.appVersion ?? '', gameVersion: '' };
        try { versions.gameVersion = opts.getGameVersion?.(found) ?? ''; }
        catch (e) { opts.log(`[playlog] game version unavailable: ${String(e)}`); }
        if (!versions.appVersion || !versions.gameVersion) opts.log('[playlog] version unavailable');
      }
      let offs: ReturnType<typeof parseOffsetsText>;
      let before: ReturnType<typeof statSync>;
      let after: ReturnType<typeof statSync>;
      try {
        before = statSync(opts.offsetsPath);
        offs = parseOffsetsText(readFileSync(opts.offsetsPath, 'utf8'));
        after = statSync(opts.offsetsPath);
      } catch (e) {
        diagnose(-6, account(found), String(e));
        return false;
      }
      if (!sameFile(before, after)) return false;
      if (layoutStartedAt === null) layoutStartedAt = performance.now();
      const selection = opts.selectPlayLoggerLayout && !layoutSelectionDone
        ? opts.selectPlayLoggerLayout(versions.gameVersion, layoutStartedAt, performance.now()) : undefined;
      if (selection?.state === 'waiting' || selection?.state === 'blocked') {
        if (selection.state === 'blocked') {
          const issues = selection.issues.join(',') || '-';
          const key = `${found.pid}/${issues}`;
          if (blockedDiagnostic !== key) {
            blockedDiagnostic = key;
            opts.log(`[playlog] layout blocked pid=${found.pid} version=${versions.gameVersion || '?'} build=${selection.build ?? '?'} issues=${issues} unknown=${selection.unknownKeys.join(',') || '-'}`);
          }
        }
        return false;
      }
      const readySelection = selection?.state === 'ready' ? selection : undefined;
      if (!offs.judgeData || !offs.playSettings || !offs.playData || !offs.songList) {
        diagnose(-7, account(found));
        return false;
      }
      // ready layout 은 위 -7 검사를 통과해 attach 가 성공할 때만 고정한다(layout 진단 로그도 그때 한 번).
      if (!opts.selectPlayLoggerLayout) layoutSelectionDone = true;
      // offsets.txt 의 절대주소(선호 베이스 기준) -> 지금 프로세스의 실제 주소
      const live = (abs: bigint) => found.modBaseAddr + (abs - PREFERRED_BASE);
      handle = found;
      if (readySelection) {
        layout = readySelection.layout;
        layoutSelectionDone = true;
        if (readySelection.timedOut) opts.log(`[playlog] layout timeout pid=${found.pid} after=1000ms`);
        const defaults = readySelection.defaults.map(d => `${d.key}:${d.reason}`);
        opts.log(`[playlog] layout pid=${found.pid} version=${versions.gameVersion || '?'} build=${readySelection.build ?? '?'} applied=${readySelection.applied.join(',') || '-'} defaults=${defaults.join(',') || '-'} unknown=${readySelection.unknownKeys.join(',') || '-'}`);
      }
      addr = {
        judge: live(offs.judgeData),
        playSettings: live(offs.playSettings),
        playData: live(offs.playData),
        songList: live(offs.songList),
        currentSong: offs.currentSong ? live(offs.currentSong) : null,
        marker: null,
      };
      fingerprint = { mtimeMs: after.mtimeMs, size: after.size };
      attachedAt = performance.now();
      opts.log(`[playlog] attached pid ${found.pid}`);
      return true;
    } finally {
      if (handle !== found) closeHandle(found.handle);
    }
  };

  const currentState = (): PlayState => {
    const a = addr!;
    const h = handle!.handle;
    if (a.marker === null) {
      const activeLayout = layout?.log ?? L;
      const scanAt = a.judge + BigInt(activeLayout.markerScanFromJudge);
      const d = findMarkerDelta(readBytes(h, scanAt, 96), activeLayout.markerDelta);
      if (d === null) {
        if (performance.now() - attachedAt >= 30000) diagnose(-5, account(handle!));
        return 'select';
      }
      a.marker = scanAt + BigInt(d);
    }
    const marker = readBytes(h, a.marker, 4).readInt32LE(0);
    const activeLayout = layout?.log ?? L;
    const ps18 = readBytes(h, a.playSettings - BigInt(activeLayout.settingsStateDelta), 4).readInt32LE(0);
    return decideState(marker, ps18);
  };

  // 저장할 플레이가 없으면 null (PlayData 도 비고 배틀 보정도 불가능한 경우)
  const buildSnapshotRow = (): { row: string; songId: number; source: string; timestamp: string } | 'zero' | null => {
    const a = addr!;
    const h = handle!.handle;
    const activeLayout = layout?.log ?? L;
    const judge16 = ints(h, a.judge, 16);
    if (judge16.slice(0, 10).reduce((sum, n) => sum + n, 0) === 0) return 'zero';
    const p1Settings = ints(h, a.playSettings, L.settingsWords);
    const readLaneOrder = (offset: number): string => {
      try {
        const order = ints(h, a.playSettings + BigInt(offset), 7);
        return order.every(value => Number.isInteger(value) && value >= 0 && value <= 6) && new Set(order).size === 7
          ? order.join('') : '';
      } catch { return ''; }
    };
    const laneOrderP1 = readLaneOrder(activeLayout.laneOrderP1FromSettings);
    const laneOrderP2 = readLaneOrder(activeLayout.laneOrderP2FromSettings);
    const battle = p1Settings[activeLayout.battleFlagDelta / 4] === 1;
    const playSpeed = playSpeedFromSettingValue(readBytes(h, a.playSettings + BigInt(activeLayout.playSpeedFromSettings), 4).readInt32LE(0));
    const currentSong = a.currentSong ? ints(h, a.currentSong, L.currentSongWords) : new Array<number>(L.currentSongWords).fill(0);
    const songBuf = readBytes(h, a.songList, L.songCount * activeLayout.songStride);
    const speedChanged = playSpeed !== null && playSpeed !== 1;
    const play = resolvePlay({
      playData: ints(h, a.playData, L.playDataWords),
      currentSong,
      judge16,
      battle,
      speedChanged,
      chartNotes: speedChanged ? {
        sp: lookupSongInBuffer(songBuf, currentSong[0], currentSong[1], activeLayout)?.notes ?? 0,
        dp: lookupSongInBuffer(songBuf, currentSong[0], currentSong[1] + 5, activeLayout)?.notes ?? 0,
      } : undefined,
    });
    if (!play) return null;
    const song = lookupSongInBuffer(songBuf, play.songId, play.diff, activeLayout) ?? { title: '', notes: 0 };
    const gauge = ints(h, a.judge + BigInt(activeLayout.gaugeWordP1 * 4), 2);
    const timestamp = new Date().toISOString();
    const row = buildPlayRow({
      timestamp,
      songId: play.songId,
      title: song.title,
      diff: play.diff,
      notes: play.currentNotes ?? song.notes,
      exScore: play.exScore,
      miss: play.miss,
      pgreat: play.pgreat,
      great: play.great,
      lamp: play.lamp,
      judge16,
      p1Settings,
      p2Settings: ints(h, a.playSettings + BigInt(activeLayout.p2SettingsDelta), L.settingsWords),
      gauge: [gauge[0], gauge[1]],
      source: play.source,
      ...versions,
      playSpeed: speedChanged && play.source === 'playdata' ? 1 : playSpeed,
      laneOrderP1,
      laneOrderP2,
    }, activeLayout.battleFlagDelta);
    return { row, songId: play.songId, source: play.source, timestamp };
  };

  // 같은 timestamp 로 plays_detail.jsonl 에 한 줄. 실패해도 plays.csv 기록에는 영향이 없다.
  const saveDetail = (iidxId: string, timestamp: string): void => {
    const tracker = detailTracker;
    detailTracker = null;
    if (!tracker) return;
    try {
      const path = accountPlayDetailPath(iidxId);
      if (!path) return;
      const detail = tracker.finish(readDetailSample(), timestamp);
      appendFileSync(path, JSON.stringify(detail) + '\n', 'utf8');
      opts.log(`[playlog] detail saved complete=${detail.complete} samples=${detail.samples} dt=${detail.dt_ms}ms unresolved=${detail.p1.fs_unresolved}/${detail.p2.fs_unresolved} lanes_ok=${detail.p1.lanes_ok}/${detail.p2.lanes_ok}`);
    } catch (e) {
      opts.log(`[playlog] detail save failed: ${String(e)}`);
    }
  };

  const buildCapturedRow = (captured: Captured, input: Ending): { row: string; songId: number; source: string; timestamp: string } | null => {
    const a = addr!; const h = handle!.handle; const activeLayout = layout?.log ?? L;
    const judge16 = captured.sample.judge;
    const p1Settings = captured.p1Settings;
    const battle = p1Settings[activeLayout.battleFlagDelta / 4] === 1;
    const speedChanged = captured.playSpeed !== null && captured.playSpeed !== 1;
    const songBuf = readBytes(h, a.songList, L.songCount * activeLayout.songStride);
    const play = resolvePlay({ playData: input.playData, currentSong: input.currentSong, judge16, battle, speedChanged,
      chartNotes: speedChanged ? { sp: lookupSongInBuffer(songBuf, input.currentSong[0], input.currentSong[1], activeLayout)?.notes ?? 0, dp: lookupSongInBuffer(songBuf, input.currentSong[0], input.currentSong[1] + 5, activeLayout)?.notes ?? 0 } : undefined });
    if (!play) return null;
    const song = lookupSongInBuffer(songBuf, play.songId, play.diff, activeLayout) ?? { title: '', notes: 0 };
    const score = aggregateAbortedJudge(judge16);
    const timestamp = new Date().toISOString();
    const row = buildPlayRow({ timestamp, songId: play.songId, title: song.title, diff: play.diff, notes: play.currentNotes ?? song.notes,
      exScore: score.exScore, miss: score.miss, pgreat: score.pgreat, great: score.great, lamp: 1, judge16,
      p1Settings, p2Settings: captured.p2Settings, gauge: captured.gauge, source: 'aborted', ...versions,
      playSpeed: speedChanged && play.source === 'playdata' ? 1 : captured.playSpeed,
      laneOrderP1: captured.laneOrderP1, laneOrderP2: captured.laneOrderP2 }, activeLayout.battleFlagDelta);
    return { row, songId: play.songId, source: play.source, timestamp };
  };

  const saveOnce = (finished: Ending | null): void => {
    try {
      const state = currentState();
      let snap: ReturnType<typeof buildSnapshotRow>;
      if (state === 'playing') snap = 'zero';
      else snap = buildSnapshotRow();
      if (snap === 'zero') {
        if (!finished?.captured) { opts.log('[playlog] skipped: restarted without judgments'); return; }
        if (finished.readError) throw finished.readError;
        const id = account(handle!);
        if (!id) { diagnose(-1, null); return; }
        const captured = buildCapturedRow(finished.captured, finished);
        if (!captured) { opts.log('[playlog] skipped: no resolvable play data'); diagnose(-2, id); return; }
        if (append(id, captured.row)) {
          opts.log(`[playlog] saved play song_id=${captured.songId} source=aborted -> ${accountPlayCsvPath(id)}`);
          try {
            const detail = detailTracker?.finishFrozen(captured.timestamp);
            detailTracker = null;
            const path = accountPlayDetailPath(id);
            if (detail && path) appendFileSync(path, JSON.stringify(detail) + '\n', 'utf8');
          } catch (e) { opts.log(`[playlog] detail save failed: ${String(e)}`); }
        }
        return;
      }
      const iidxId = account(handle!);
      if (!iidxId) { diagnose(-1, null); return; }
      if (!snap) {
      opts.log('[playlog] skipped: 저장할 플레이 정보가 없음 (PlayData·CurrentSong 모두 비어 있음)');
        diagnose(-2, iidxId);
        return;
      }
      if (append(iidxId, snap.row)) {
        opts.log(`[playlog] saved play song_id=${snap.songId} source=${snap.source} -> ${accountPlayCsvPath(iidxId)}`);
        saveDetail(iidxId, snap.timestamp);
      }
    } catch (e) {
      const id = account(handle!);
      opts.log(`[playlog] save failed: ${String(e)}`);
      diagnose(-3, id, String(e));
    } finally { clearPlay(); }
  };

  const tick = (): void => {
    if (stopped) return;
    if (busy) return schedule();
    try {
      if (handle && fingerprint) {
        try {
          if (!sameFile(fingerprint, statSync(opts.offsetsPath))) detach();
        } catch { detach(); }
      }
      if (!attach()) {
        prev = null;
        return schedule();
      }
      const now = currentState();
      if (now === 'playing') { if (prev !== 'playing') clearPlay(); startSampler(); }
      if (now === 'playing' && !detailFrozen) {
        try {
          const a = addr!; const h = handle!.handle; const activeLayout = layout?.log ?? L;
          if (lastPositiveSample && !detailTracker?.frozenSample()) {
            const lane = (offset: number, previous: string): string => {
              try { const order = ints(h, a.playSettings + BigInt(offset), 7); return order.every(v => Number.isInteger(v) && v >= 0 && v <= 6) && new Set(order).size === 7 ? order.join('') : previous; }
              catch { return previous; }
            };
            if (!lastExtras) {
              let p1Settings: number[] = []; let p2Settings: number[] = []; let gauge: [number, number] = [0, 0]; let playSpeed: number | null = null;
              try { p1Settings = ints(h, a.playSettings, L.settingsWords); } catch {}
              try { p2Settings = ints(h, a.playSettings + BigInt(activeLayout.p2SettingsDelta), L.settingsWords); } catch {}
              try { const g = ints(h, a.judge + BigInt(activeLayout.gaugeWordP1 * 4), 2); gauge = [g[0], g[1]]; } catch {}
              try { playSpeed = playSpeedFromSettingValue(readBytes(h, a.playSettings + BigInt(activeLayout.playSpeedFromSettings), 4).readInt32LE(0)); } catch {}
              lastExtras = { p1Settings, p2Settings, gauge, playSpeed, laneOrderP1: lane(activeLayout.laneOrderP1FromSettings, ''), laneOrderP2: lane(activeLayout.laneOrderP2FromSettings, '') };
            } else {
              try { const g = ints(h, a.judge + BigInt(activeLayout.gaugeWordP1 * 4), 2); lastExtras.gauge = [g[0], g[1]]; } catch {}
            }
          }
        } catch { /* Optional play extras do not affect tick state transitions. */ }
      }
      if (now !== 'playing') stopSampler();
      if (prev === 'playing' && now !== 'playing') {
        detailTracker?.freeze(); detailFrozen = true;
        const frozenSample = detailTracker?.frozenSample() ?? lastPositiveSample;
        const captured: Captured | null = frozenSample
          ? { sample: frozenSample, ...(lastExtras ?? { p1Settings: [], p2Settings: [], gauge: [0, 0] as [number, number], playSpeed: null, laneOrderP1: '', laneOrderP2: '' }) }
          : null;
        try {
          const a = addr!; const h = handle!.handle;
          ending = { captured, playData: ints(h, a.playData, L.playDataWords), currentSong: a.currentSong ? ints(h, a.currentSong, L.currentSongWords) : new Array<number>(L.currentSongWords).fill(0), readError: null };
        } catch (e) { ending = { captured, playData: [], currentSong: [], readError: e }; }
        busy = true;
        const ownedEnding = ending;
        setTimeout(() => {
          try {
            if (handle) saveOnce(ownedEnding);
          } catch (e) {
            opts.log(`[playlog] save failed: ${String(e)}`);
          } finally {
            busy = false;
          }
        }, RESULT_SETTLE_MS);
      }
      prev = now;
    } catch (e) {
      // 게임 종료 등 읽기 실패: 붙어 있던 핸들을 버리고 다시 붙는다
      opts.log(`[playlog] detached: ${String(e)}`);
      detach();
    }
    schedule();
  };

  const schedule = (): void => {
    if (stopped) return;
    timer = setTimeout(tick, handle ? TICK_ATTACHED_MS : TICK_DETACHED_MS);
  };

  schedule();

  return () => {
    stopped = true;
    if (timer) clearTimeout(timer);
    detach();
  };
}
