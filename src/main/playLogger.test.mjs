import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { execFileSync } from 'node:child_process';
import ts from 'typescript';

const read = file => readFileSync(new URL(file, import.meta.url), 'utf8');
function load(source, dependencies = {}, globals = {}) {
  const exports = {};
  const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  vm.runInNewContext(code, { exports, require: name => {
    if (!(name in dependencies)) throw new Error(`Unexpected import ${name}`);
    return dependencies[name];
  }, Buffer, ...globals });
  return exports;
}
const shared = load(read('../shared/uploadSnapshot.ts'));
const play = load(read('./playLog.ts'));
const detail = load(read('./playDetail.ts'));
function fixture(loggerSource = read('./playLogger.ts')) {
  let now = 0, serial = 0;
  const timers = new Map();
  const s = { pid: 1, id: 'A123456789012', marker: true, playing: true, song: 1,
    mtimeMs: 1, size: 10, missing: false, invalid: false, racing: false, fail: '', memoryFail: false,
    rows: [], details: [], logs: [], closed: [], appends: 0, scans: 0, stats: 0, versions: 0, addresses: [], laneFailP1: false, laneFailP2: false, laneP1: [0,1,2,3,4,5,6], laneP2: [6,5,4,3,2,1,0], header: '', headerWritten: false, selectLayout: null, selectionCalls: 0, songEntries: [],
    judge16: [1, ...Array(15).fill(0)], playData: null, currentSong: null, speedStep: 10, battle: false };
  const fs = {
    statSync() { s.stats++; if (s.missing) throw Error('missing'); return { mtimeMs: s.mtimeMs, size: s.size }; },
    readFileSync(file) { if (String(file).endsWith('plays.csv')) return s.header; if (s.racing) s.mtimeMs++; return s.invalid ? '' : ['judgeData','playSettings','playData','songList'].map((k,i) => `${k}=0x${(0x140001000n + BigInt(i * 4096)).toString(16)}`).join('\n') + '\ncurrentSong=0x140003100'; },
    existsSync: () => s.header.length > 0,
    mkdirSync() { if (s.fail === 'mkdir') throw Error('mkdir'); },
    writeFileSync(file, text) { if (s.fail === 'header') throw Error('header'); s.header = text; },
    appendFileSync(file, row) { if (String(file).endsWith('plays_detail.jsonl')) { s.details.push(row); return; } if (s.fail === 'append') throw Error('append'); s.rows.push(row); },
  };
  const memory = {
    findInfinitas: () => s.pid ? { pid: s.pid, handle: s.pid, modBaseAddr: 0x140000000n } : null,
    closeHandle: h => s.closed.push(h),
    readBytes(h, address, size) {
      s.addresses.push({ address, size });
      const b = Buffer.alloc(size);
      if (address === 0x1400057ccn + BigInt(s.laneOffsetP1 ?? 0)) { if (s.laneFailP1) throw Error('p1 lane read'); s.laneP1.forEach((v,i) => b.writeInt32LE(v,i*4)); return b; }
      if (address === 0x1400057ecn + BigInt(s.laneOffsetP2 ?? 0)) { if (s.laneFailP2) throw Error('p2 lane read'); s.laneP2.forEach((v,i) => b.writeInt32LE(v,i*4)); return b; }
      if (address === 0x140004000n && size > 0x1000) {
        for (const entry of s.songEntries) {
          const o = entry.index * entry.stride;
          if (o + entry.stride > size) continue;
          b.writeInt32LE(entry.id, o + entry.idOffset);
          for (let d = 0; d < 10; d++) b.writeInt32LE(entry.noteCounts?.[d] ?? entry.notes ?? 100, o + entry.noteOffset + d * 4);
          b.write(entry.title ?? 'Tune', o, 'utf16le');
        }
      } else if (address === 0x140001000n && size === 64 && s.judge16) s.judge16.forEach((v,i) => b.writeInt32LE(v,i*4));
      else if (address === 0x140001000n + BigInt(77 * 4) && size === 8) { b.writeInt32LE(s.gauge?.[0] ?? 0, 0); b.writeInt32LE(s.gauge?.[1] ?? 0, 4); }
      else if (address === 0x140002000n && size === 44) { if (s.battle) b.writeInt32LE(1, 0x28); }
      else if (address === 0x140003000n && size === 32 && s.playData) s.playData.forEach((v,i) => b.writeInt32LE(v,i*4));
      else if (address === 0x140003100n && size === 20 && s.currentSong) s.currentSong.forEach((v,i) => b.writeInt32LE(v,i*4));
      else if (address === 0x140001000n + BigInt(detail.PLAY_DETAIL_LAYOUT.laneWordsP1 * 4) && size === 192 && s.detailLaneP1) s.detailLaneP1.forEach((v,i) => b.writeInt32LE(v,i*4));
      else if (size === 96) {
        s.scans++;
        if (s.marker) for (const i of [0,8,16]) b.writeInt32LE(20000,i);
      } else if (address === 0x1400010b0n + BigInt(s.markerOffset ?? 0)) b.writeInt32LE(s.playing ? 1 : 0);
      else if (address === 0x140001fe8n) b.writeInt32LE(0);
      else if (address === 0x140003000n && !s.playData) b.writeInt32LE(s.song);
      else if (address === 0x1400037a0n + BigInt(s.speedOffset ?? 0)) b.writeInt32LE(s.speedStep); // 속도 단계
      if (s.memoryFail && size === 64) throw Error('memory');
      if (s.detailFail && size === 192) throw Error('detail');
      return b;
    },
  };
  const api = load(loggerSource, { fs, path: { dirname: () => '/users' },
    './accountTsvStore': { accountPlayCsvPath: id => `/users/${id}/plays.csv`, accountPlayDetailPath: id => `/users/${id}/plays_detail.jsonl` }, './memory': memory,
    './playLog': play, './playDetail': detail, '../shared/uploadSnapshot': shared }, {
    performance: { now: () => now },
    Date: class extends Date { constructor(...args) { super(...(args.length ? args : [1700000000000 + now])); } },
    setTimeout(fn, ms) { const id = ++serial; timers.set(id, { at: now + ms, fn }); return id; },
    clearTimeout: id => timers.delete(id),
  });
  const stop = api.startPlayLogger({ offsetsPath: '/offsets', appVersion: 'app',
    getGameVersion: () => { s.versions++; return 'real-game'; }, getAccount: () => s.id,
    onAppend: () => s.appends++, log: line => s.logs.push(line),
    selectPlayLoggerLayout: (...args) => { if (!s.selectLayout) return { state: 'ready', build: null, layout: baseLayout(), applied: [], defaults: [], unknownKeys: [], timedOut: false }; s.selectionCalls++; return s.selectLayout(...args); } });
  function advance(to) {
    for (;;) {
      const next = [...timers].filter(([,t]) => t.at <= to).sort((a,b) => a[1].at-b[1].at || a[0]-b[0])[0];
      if (!next) break;
      timers.delete(next[0]); now = next[1].at; next[1].fn();
    }
    now = to;
  }
  const errors = code => s.logs.filter(x => x.includes(`error ${code} `)).length;
  function result() { s.playing = false; advance(now + 500); advance(now + 1500); }
  return { s, advance, result, stop, errors, timers, setNow: value => { now = value; } };
}

test('lane order is read independently and invalid sides become empty', () => {
  for (const configure of [
    s => {},
    s => { s.laneFailP1 = true; },
    s => { s.laneP1 = [0,0,2,3,4,5,6]; },
    s => { s.laneP2 = [0,1,2,3,4,5,7]; },
    s => { s.laneP2 = [-1,1,2,3,4,5,6]; },
  ]) {
    const f=fixture(); configure(f.s); f.advance(2000); f.result();
    assert.equal(fields(f.s.rows[0]).length, 24);
    const lane = fields(f.s.rows[0]).slice(-2);
    if (!f.s.laneFailP1 && f.s.laneP1.join('') === '0123456') assert.equal(lane[0], '0123456');
    else assert.equal(lane[0], '');
    if (f.s.laneP2.join('') === '6543210') assert.equal(lane[1], '6543210');
    else assert.equal(lane[1], '');
    f.stop();
  }
});

const baseLayout = () => ({ log: { ...play.PLAY_LOG_LAYOUT }, detail: { ...detail.PLAY_DETAIL_LAYOUT } });
const ready = (layout = baseLayout(), applied = [], timedOut = false) => ({ state: 'ready', build: 'test', layout, applied, defaults: [], unknownKeys: [], timedOut });

test('가변 바이트 오프셋이 실제 readBytes 주소에 반영되고 곡 목록 크기는 stride를 따른다', () => {
  const f = fixture(); const L = baseLayout();
  L.log.laneOrderP1FromSettings += 4; L.log.playSpeedFromSettings += 8;
  L.log.p2SettingsDelta += 8; L.log.settingsStateDelta += 12;
  L.log.markerScanFromJudge += 12; L.log.markerDelta += 12;
  L.log.songStride += 16; L.log.songIdOffset += 4; L.log.songNoteOffset += 8;
  f.s.laneOffsetP1 = 4;
  f.s.speedOffset = 8;
  f.s.markerOffset = 24;
  f.s.selectLayout = () => ready(L, ['log.laneOrderP1FromSettings=15312']);
  f.s.songEntries = [{ index: 0, stride: L.log.songStride, idOffset: L.log.songIdOffset, noteOffset: L.log.songNoteOffset, id: 1, title: 'Found' }];
  f.advance(2000); f.result();
  assert.ok(f.s.addresses.some(x => x.size === 28 && x.address === 0x1400057ccn + 4n));
  assert.ok(f.s.addresses.some(x => x.size === 4 && x.address === 0x1400037a0n + 8n));
  assert.ok(f.s.addresses.some(x => x.size === 44 && x.address === 0x140002048n + 8n));
  assert.ok(f.s.addresses.some(x => x.size === 4 && x.address === 0x140001fe8n - 12n));
  assert.ok(f.s.addresses.some(x => x.size === 96 && x.address === 0x140001090n + 12n));
  assert.ok(f.s.addresses.some(x => x.size === 4 && x.address === 0x1400010b0n + 24n));
  assert.ok(f.s.addresses.some(x => x.address === 0x140004000n && x.size === 2600 * L.log.songStride));
  assert.equal(f.s.rows.length, 1); assert.equal(fields(f.s.rows[0])[2], 'Found');
  assert.ok(f.s.logs.some(x => x.includes('applied=log.laneOrderP1FromSettings=15312')));
  f.stop();
});

test('gauge 두 워드 연속 읽기와 CSV 열, battleFlagDelta 분기와 CSV가 같은 layout을 쓴다', () => {
  const f = fixture(); const L = baseLayout(); L.log.gaugeWordP1 += 2; L.log.battleFlagDelta += 4;
  f.s.selectLayout = () => ready(L);
  f.advance(2000); f.result();
  const gauge = f.s.addresses.find(x => x.address === 0x140001000n + BigInt(L.log.gaugeWordP1 * 4));
  assert.equal(gauge.size, 8);
  const row = fields(f.s.rows[0]);
  assert.equal(row[15], '0'); assert.equal(row[16], '0'); assert.equal(row[17], '0');
  f.stop();
});

test('waiting과 blocked는 attach 데이터를 읽지 않고 핸들을 닫으며 issues별 차단 로그를 한 번 남긴다', () => {
  const w = fixture(); w.s.selectLayout = () => ({ state: 'waiting' }); w.advance(4000);
  assert.equal(w.s.scans, 0); assert.equal(w.s.closed.length, 2); assert.equal(w.s.rows.length, 0); w.stop();
  const b = fixture(); b.s.selectLayout = () => ({ state: 'blocked', build: 'x', issues: ['k:bad'], unknownKeys: [] }); b.advance(6000);
  assert.equal(b.s.scans, 0); assert.equal(b.s.rows.length, 0); assert.equal(b.s.closed.length, 3);
  assert.equal(b.s.logs.filter(x => x.includes('layout blocked')).length, 1); b.stop();
});

test('ready 선택은 -7 재시도 후 attach 성공에서만 고정하고 실패 시 재선택한다', () => {
  const f = fixture(); const a = baseLayout(); const b = baseLayout(); b.log.markerDelta += 4;
  f.s.invalid = true; f.s.selectLayout = () => f.s.selectionCalls === 1 ? ready(a) : ready(b);
  f.advance(2000); assert.equal(f.s.closed.length, 1); assert.equal(f.s.selectionCalls, 1);
  assert.equal(f.s.logs.filter(x => x.includes('[playlog] layout pid')).length, 0);
  f.s.invalid = false; f.s.markerOffset = 4; f.advance(4000);
  assert.equal(f.s.selectionCalls, 2); assert.equal(f.s.logs.filter(x => x.includes('[playlog] layout pid')).length, 1);
  f.s.playing = false; f.advance(4500); f.advance(6000); assert.equal(f.s.rows.length, 2);
  assert.equal(f.s.addresses.some(x => x.address === 0x1400010b4n), true); f.stop();
});

test('상수 attach는 연결 중 유지하고 detach 뒤 새 선택값을 적용하며 미지정은 상수 주소를 쓴다', () => {
  const f = fixture(); f.advance(2000); const initialScans = f.s.scans;
  const L = baseLayout(); L.log.markerScanFromJudge += 8;
  f.s.selectLayout = () => ready(L); f.s.mtimeMs++; f.advance(2500);
  assert.equal(f.s.addresses.some(x => x.address === 0x140001090n), true);
  f.advance(3000); assert.equal(f.s.addresses.some(x => x.address === 0x140001098n), true);
  assert.ok(initialScans > 0); f.stop();
  const g = fixture(); g.advance(2000); assert.ok(g.s.addresses.some(x => x.address === 0x140001090n)); g.stop();
});

test('only recognized 19, 21, and 22 column headers are upgraded while old data is preserved', () => {
  const old19 = 'timestamp,song_id,title,difficulty,notes,ex_score,pgreat,great,miss_count,clear_lamp,dj_rate_pct,dj_rank,judge_16,settings_p1_11,settings_p2_11,battle_flag,gauge_p1_w77,gauge_p2_w78,source';
  for (const old of [old19, play.PLAY_LOG_HEADER_V2, play.PLAY_LOG_HEADER_V3]) {
    const f=fixture(); f.s.header = `${old}\r\nlegacy,data\n`; f.advance(2000); f.result();
    assert.ok(f.s.header.startsWith(`${play.PLAY_LOG_HEADER}\r\nlegacy,data\n`)); f.stop();
  }
  const f=fixture(); f.s.header = `unknown\r\nlegacy,data\n`; f.advance(2000); f.result();
  assert.equal(f.s.header, 'unknown\r\nlegacy,data\n'); f.stop();
});
const fields = row => row.trim().split(',').map(x => x.replace(/^"|"$/g,''));

function speedFixture({ step = 0, pd = [30006,3,800,50,300,200,4,0], judge = [300,200,100,20,30,0,0,0,0,0], cs = [30006,3,0,14,1500], notes = [1500,2000], battle = false } = {}) {
  const f = fixture();
  f.s.speedStep = step; f.s.playData = pd; f.s.currentSong = cs; f.s.judge16 = [...judge, ...Array(6).fill(0)]; f.s.battle = battle;
  const chartNotes = Array(10).fill(100); chartNotes[3] = notes[0]; chartNotes[8] = notes[1];
  f.s.songEntries = [{ index: 0, stride: play.PLAY_LOG_LAYOUT.songStride, idOffset: play.PLAY_LOG_LAYOUT.songIdOffset,
    noteOffset: play.PLAY_LOG_LAYOUT.songNoteOffset, id: cs[0], title: 'Speed fixture', noteCounts: chartNotes }];
  f.advance(2000); f.result();
  return f;
}

test('일치하는 등속 PlayData는 기록 source와 점수를 유지하고 속도 CSV를 1.00으로 저장한다', () => {
  const f = speedFixture(); const row = fields(f.s.rows[0]);
  assert.equal(row[18], 'playdata', row.join('|')); assert.equal(row[9], '4'); assert.equal(row[5], '800'); assert.equal(row[8], '50'); assert.equal(row[21], '1.00'); f.stop();
});

test('불일치 또는 빈 PlayData는 CurrentSong 기록과 실제 배속을 유지한다', () => {
  const empty = speedFixture({ step: 16, pd: Array(8).fill(0) });
  let row = fields(empty.s.rows[0]); assert.equal(row[18], 'currentsong'); assert.equal(row[9], '-1'); assert.equal(row[21], '0.70'); empty.stop();
  for (const pd of [[30007,3,800,50,300,200,4,0], [30006,8,800,50,300,200,4,0], [30006,3,801,50,300,200,4,0], [30006,3,800,50,299,200,4,0], [30006,3,800,50,300,202,4,0], [30006,3,800,49,300,200,4,0]]) {
    const f = speedFixture({ pd }); row = fields(f.s.rows[0]);
    assert.equal(row[18], 'currentsong'); assert.equal(row[21], '1.50'); f.stop();
  }
});

test('차트 노트가 구별되는 DP 일치 PlayData는 DPA와 등속 CSV로 저장한다', () => {
  const f = speedFixture({ cs: [30006,3,0,14,2000], judge: [300,200,100,20,30,400,250,120,10,15], pd: [30006,8,1850,75,700,450,4,0], notes: [1500,2000] });
  const row = fields(f.s.rows[0]); assert.equal(row[18], 'playdata'); assert.equal(row[3], 'DPA'); assert.equal(row[5], '1850'); assert.equal(row[21], '1.00'); f.stop();
});

test('battle 기록은 PlayData가 일치해도 CurrentSong 및 실제 배속을 쓴다', () => {
  const f = speedFixture({ battle: true }); const row = fields(f.s.rows[0]);
  assert.equal(row[18], 'currentsong'); assert.equal(row[9], '-1'); assert.equal(row[21], '1.50'); f.stop();
});

test('기존 단계 10 PlayData 속도와 판정 승격 경계가 유지된다', () => {
  const normal = speedFixture({ step: 10 }); let row = fields(normal.s.rows[0]);
  assert.equal(row[18], 'playdata'); assert.equal(row[21], '1.00'); normal.stop();
  // 이전 판의 PlayData가 이번 판과 완전히 같은 값이면 메모리만으로 구분할 수 없고, 이 경우에도 일치 판정 결과를 낸다.
  const sameStale = speedFixture(); row = fields(sameStale.s.rows[0]); assert.equal(row[18], 'playdata'); sameStale.stop();
});

test('정상 500ms tick과 결과 전환 1500ms 저장 유지', () => {
  const f = fixture(); f.advance(1999); assert.equal(f.s.stats,0);
  f.advance(2000); f.s.playing = false; f.advance(2499); assert.equal(f.s.rows.length,0);
  f.advance(2500); f.advance(3999); assert.equal(f.s.rows.length,0);
  f.advance(4000); assert.equal(f.s.rows.length,1); assert.equal(f.s.appends,1);
  assert.deepEqual(fields(f.s.rows[0]).slice(-5),['app','real-game','1.00','0123456','6543210']); // versions, play_speed, lane orders
  assert.equal(f.s.versions,1); f.stop();
});

test('플레이 중 샘플링한 상세가 plays.csv 와 같은 timestamp 로 plays_detail.jsonl 에 한 줄 저장된다', () => {
  const f = fixture(); f.s.judge16 = Array(16).fill(0); f.advance(2000); f.advance(2100);
  f.s.judge16[0] = 1; f.s.detailLaneP1 = [1, ...Array(47).fill(0)]; f.result();
  assert.equal(f.s.rows.length, 1); assert.equal(f.s.details.length, 1);
  const d = JSON.parse(f.s.details[0]);
  assert.equal(d.timestamp, fields(f.s.rows[0])[0]);
  assert.equal(d.v, 1); assert.equal(d.complete, true); // 카운터가 0 인 채로 시작했으므로 처음부터 관찰한 것
  assert.ok(d.samples > 20 && d.dt_ms >= 3 && d.dt_ms <= 5, `samples=${d.samples} dt=${d.dt_ms}`);
  assert.equal(d.p1.lanes.length, 8); assert.equal(d.p1.lanes_ok, true);
  assert.equal(f.s.logs.filter(x => x.includes('detail saved')).length, 1);
  f.stop();
});

test('상세 레인 샘플링은 선택된 P1/P2 워드 주소에서 각각 192바이트를 읽는다', () => {
  const f = fixture(); const L = baseLayout();
  L.detail.laneWordsP1 += 64;
  L.detail.laneWordsP2 += 128;
  f.s.selectLayout = () => ready(L);
  f.advance(2000); f.advance(2100); // 플레이 중: 4ms 샘플러 동작
  const judge = 0x140001000n;
  for (const [side, word] of [['P1', L.detail.laneWordsP1], ['P2', L.detail.laneWordsP2]]) {
    assert.ok(f.s.addresses.some(x => x.address === judge + BigInt(word * 4) && x.size === 192), `${side} selected lane block`);
    assert.equal(f.s.addresses.some(x => x.address === judge + BigInt(detail.PLAY_DETAIL_LAYOUT[side === 'P1' ? 'laneWordsP1' : 'laneWordsP2'] * 4) && x.size === 192), false, `${side} must not use constant lane block`);
  }
  f.result(); f.stop();
});

test('상세 읽기가 실패해도 plays.csv 기록은 그대로 저장된다', () => {
  const f = fixture(); f.s.detailFail = true; f.advance(2000); f.advance(2100); f.result();
  assert.equal(f.s.rows.length, 1); assert.equal(f.s.details.length, 0);
  assert.ok(f.s.logs.some(x => x.includes('detail sampling stopped')));
  f.stop();
});

test('ID 없는 오류는 diag만, 뒤늦은 ID 소급 없음과 pid 변경 초기화', () => {
  const f = fixture(); f.s.id = null; f.advance(2000); f.result();
  assert.equal(f.errors(-1),1); assert.equal(f.s.rows.length,0);
  f.s.marker = false; f.s.mtimeMs++; f.advance(4500); f.advance(34500);
  assert.equal(f.errors(-5),1); f.s.id='A123456789012'; f.advance(35500);
  assert.equal(f.s.rows.length,0);
  for (const invalid of [false,true]) {
    const g=fixture(); g.s.id=null; g.s.missing=!invalid; g.s.invalid=invalid; g.advance(6000);
    assert.equal(g.errors(invalid ? -7 : -6),1); g.s.id='A123456789012'; g.advance(8000);
    assert.equal(g.s.rows.length,0); g.s.pid=2; g.advance(10000);
    assert.equal(g.s.rows.length,1); g.stop();
  }
  f.stop();
});

test('-2/-3 CSV timestamp와 18칸, 쓰기 실패 -4는 재시도와 재귀 없음', () => {
  for (const code of [-2,-3]) {
    const f=fixture(); f.advance(2000); f.s.song=0; f.s.memoryFail=code===-3; f.result();
    const values=fields(f.s.rows[0]); assert.equal(values.length,21);
    assert.equal(values[0],new Date(1700000004000).toISOString());
    assert.ok(values.slice(1,19).every(v=>v===String(code)));
    assert.deepEqual(values.slice(19),['app','real-game']); assert.equal(f.s.appends,1); f.stop();
  }
  for (const fail of ['mkdir','header','append']) {
    const f=fixture(); f.advance(2000); f.s.song=0; f.s.fail=fail; f.result();
    assert.equal(f.errors(-4),1); f.s.fail=''; f.advance(10000);
    assert.equal(f.s.rows.length,0); assert.equal(f.s.appends,0); f.stop();
  }
});

test('offsets 없음/필수키와 게임 없음 구별, 핸들 종료와 같은 pid 억제', () => {
  for (const invalid of [false,true]) {
    const f=fixture(); f.s.missing=!invalid; f.s.invalid=invalid; f.advance(6000);
    assert.equal(f.errors(invalid ? -7 : -6),1); assert.equal(f.s.closed.length,3);
    assert.equal(f.s.versions,1); f.s.missing=false; f.s.invalid=false; f.advance(8000);
    f.s.missing=true; f.advance(8500); assert.equal(f.errors(-6),1);
    f.stop();
  }
  const f=fixture(); f.s.pid=null; f.s.missing=true; f.advance(6000);
  assert.equal(f.errors(-6)+f.errors(-7),0); f.stop();
  const g=fixture(); g.s.racing=true; g.advance(2000); assert.equal(g.s.scans,0);
  assert.equal(g.s.closed.length,1); g.stop();
});

test('marker 29999/30000 경계와 이후 발견, 발견 후 재탐색/prev 초기화 없음', () => {
  const f=fixture(); f.s.marker=false; f.advance(2000);
  // 다음 예약 tick을 경계 시각으로 옮겨 단조 시각의 정확한 경계를 관측한다.
  const tick=[...f.timers.values()][0].fn; f.timers.clear();
  f.setNow(31999); tick(); assert.equal(f.errors(-5),0); f.timers.clear();
  f.setNow(32000); tick(); assert.equal(f.errors(-5),1);
  f.s.marker=true; f.advance(32500); const scans=f.s.scans;
  f.s.marker=false; f.s.playing=false; f.advance(33000); f.advance(34500);
  assert.equal(f.s.scans,scans); assert.equal(f.s.rows.length,2); f.stop();
});

test('offsets mtime/size/삭제와 busy 후 재독, 주소와 marker 초기화', () => {
  const f=fixture(); f.advance(2000); f.s.playing=false; f.advance(2500);
  const stats=f.s.stats; f.s.mtimeMs++; f.advance(3999); assert.equal(f.s.stats,stats);
  f.advance(4000); assert.ok(f.s.stats>stats); assert.equal(f.s.scans,2);
  f.s.size++; f.advance(4500); assert.equal(f.s.scans,3);
  f.s.missing=true; f.advance(5000); assert.equal(f.errors(-6),1);
  f.s.missing=false; f.s.playing=true; f.advance(7000); assert.equal(f.s.scans,4);
  assert.equal(f.s.versions,1); assert.equal(f.s.rows.length,2);
  assert.equal(f.s.closed.length,4); f.stop();
});


test('S1: zero judgments skip all output', () => {
  const f = fixture(); f.s.judge16 = Array(16).fill(0); f.advance(2000); f.advance(2600); f.result();
  assert.equal(f.s.rows.length, 0); assert.equal(f.s.details.length, 0); assert.equal(f.s.appends, 0);
  assert.equal(f.s.logs.filter(x => x.includes('[playlog] error ')).length, 0); f.stop();
});

test('S2: reset preserves judgments, layout and detail timestamp', () => {
  const f = fixture(); f.s.judge16 = Array(16).fill(0); f.advance(2000);
  f.s.judge16 = [3,2,1,1,4,0,0,0,0,0,0,0,0,0,0,0]; f.advance(2600);
  f.s.judge16 = Array(16).fill(0); f.advance(2700); f.result();
  assert.equal(f.s.rows.length, 1); assert.equal(f.s.details.length, 1); assert.equal(f.s.appends, 1);
  const row = fields(f.s.rows[0]); assert.deepEqual(row.slice(5,10), ['8','3','2','5','1']);
  assert.equal(row[18], 'aborted'); assert.deepEqual(row.slice(-2), ['0123456','6543210']);
  const detailRow = JSON.parse(f.s.details[0]); assert.equal(detailRow.timestamp, row[0]);
  assert.equal(detailRow.p1.lanes.length, 8); f.stop();
});

test('normal CSV matches HEAD byte for byte', () => {
  const head = execFileSync('git', ['show', '582fd6caf0e49bad2a6d55be1f1bb7e14c544606:src/main/playLogger.ts'], { encoding: 'utf8' });
  const before = fixture(head); const after = fixture();
  for (const f of [before, after]) { f.advance(2000); f.advance(2600); f.result(); }
  assert.deepEqual(after.s.rows, before.s.rows); assert.equal(after.s.rows.length, 1); before.stop(); after.stop();
});

test('next play cannot contaminate the saved play', () => {
  const f = fixture(); f.s.judge16 = Array(16).fill(0); f.advance(2000);
  f.s.judge16 = [3,2,1,1,4,0,0,0,0,0,0,0,0,0,0,0]; f.advance(2600);
  f.s.playing = false; f.advance(3000);
  f.s.playing = true; f.s.song = 999; f.s.judge16 = [99, ...Array(15).fill(0)]; f.s.laneP1 = [6,5,4,3,2,1,0]; f.advance(4500);
  assert.equal(f.s.rows.length, 1); const row = fields(f.s.rows[0]);
  assert.equal(row[1], '1'); assert.equal(row[5], '8'); assert.equal(row[18], 'aborted'); assert.equal(row[22], '0123456');
  assert.equal(JSON.parse(f.s.details[0]).timestamp, row[0]); f.stop();
});

test('miss-only play is saved as S2', () => {
  const f = fixture(); f.s.judge16 = Array(16).fill(0); f.advance(2000);
  f.s.judge16[4] = 2; f.advance(2600); f.s.judge16 = Array(16).fill(0); f.advance(2700); f.result();
  assert.equal(f.s.rows.length, 1); const row = fields(f.s.rows[0]);
  assert.equal(row[5], '0'); assert.equal(row[8], '2'); assert.equal(row[9], '1'); assert.equal(row[18], 'aborted'); f.stop();
});
