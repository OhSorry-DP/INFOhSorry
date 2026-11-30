# 메모리 리딩 — Reflux 관리 / tracker.tsv / koffi Win32 스캔 / 프로필 offset / gist 원격 갱신

> INFINITAS(`bm2dx.exe`) 메모리에서 플레이 데이터와 프로필을 어떻게 끌어오는지, 그리고 게임 패치로 offset 이 깨질 때 어떻게 자동 복구하는지를 다룹니다.
> 상위 조망: [`../../docs/INFOhSorry.md`](../../docs/INFOhSorry.md) · 인덱스: [README.md](README.md)

메모리 데이터는 두 경로로 들어옵니다:

1. **곡/점수 데이터** — 서드파티 **Reflux**의 [OhSorry-DP fork](https://github.com/OhSorry-DP/Reflux)(원본 olji/Reflux)를 자식 프로세스로 띄워 `tracker.tsv`를 dump시키고, 검증된 계정 스냅샷 TSV를 파싱합니다.
2. **프로필(DJ NAME / IIDX ID / SP·DP 단위)** — INF오소리가 koffi 로 직접 `bm2dx.exe` 메모리를 읽습니다(`memory.ts` + `useProfile`).

---

## 1. Reflux 자동 다운로드 + 관리 (`src/main/reflux.ts`)

`RefluxManager`(EventEmitter, `src/main/reflux.ts:245`)가 Reflux.exe 의 설치·실행·감시 전체 생명주기를 관리합니다.

### 작업 디렉토리

`%APPDATA%/infohsorry/Reflux/`(= `app.getPath('userData')/Reflux`, `src/main/reflux.ts:29-31`). 주요 파일:
- `Reflux.exe`, `config.ini`, `tracker.tsv`, `offsets.txt`, `sessions/`, `tracker.db`

### `startAll()` 흐름 (`src/main/reflux.ts:293-317`)

1. `ensureInstalled()` — GitHub `OhSorry-DP/Reflux` 최신 릴리스 태그와 설치 태그를 비교해 설치·갱신합니다. 조회 실패 시 기존 exe가 있으면 그대로 사용하며, 교체 전 실행 중 Reflux를 종료합니다.
2. `ensureConfig()` — `config.ini` 없으면 기본값 생성(`savelocal=true` 등, `src/main/reflux.ts:120-147`, `397-402`). 있으면 보존.
3. `ensureOffsets()` — offsets.txt + 보조 파일 확보. **버전 비교로 자동 갱신**(아래 4절).
4. offsets 가 갱신됐는데 Reflux 가 이미 떠 있으면 강제 재시작(새 offset 재로드, `src/main/reflux.ts:304-308`).
5. `spawnReflux()` — 기존 Reflux kill 후 새로 spawn.
6. `watchTsv()` — `tracker.tsv` 변경 감지.
7. `startHealthCheck()` — Reflux.exe 생존 감시.

### spawn 방식 (`spawnReflux`, `src/main/reflux.ts:539-584`)

PowerShell `Start-Process -WindowStyle Hidden` 으로 띄웁니다(`src/main/reflux.ts:551-569`). 이유(`src/main/reflux.ts:480-493` 주석):
- Reflux 는 hook 직후 `Console.Clear()` 를 호출 → 콘솔이 없으면 즉사(IOException). ShellExecute 류 launch 가 새 콘솔을 부여해야 동작.
- 트레이드오프: cmd/PowerShell 은 곧 종료되어 Reflux 본체의 PID 를 직접 모름 → cleanup 은 image name 기준 `taskkill /IM Reflux.exe`. stdout 도 캡처 안 됨(hooking stage 매칭 비활성). 대신 `tracker.tsv` watch 만으로 'ready' 감지.

`spawned` state 는 "뭔가 떠 있다" 신호이고 Reflux 본체는 별도 프로세스로 생존(`src/main/reflux.ts:570-578`).

### 세션 정리 정책 (`src/main/reflux.ts:498-518`, `cleanedUp` 플래그 `263`)

- `tracker.tsv` — 파일 자체는 유지하고 내용만 `truncateSync(path, 0)` 으로 비움. Reflux 의 watch handle / 새 파일 생성 race 회피.
- `tracker.db` / `sessions/` — `rmSync(recursive)` 로 제거.
- `spawnReflux()`는 child가 없는 실제 spawn마다 기존 Reflux를 종료하고 `cleanupPreviousSession()`을 호출합니다. 작업 TSV 내용과 tracker.db/sessions를 정리하며, 계정별 정본(`users/{IIDX_ID}/tracker.tsv`, `meta.json`)은 별도로 보존합니다. 최초 spawn만 정리하는 가드는 현재 호출 경로에 없습니다.

### Health check (`src/main/reflux.ts:322-377`)

- `tasklist /FI "IMAGENAME eq Reflux.exe"`(System32 절대경로, `src/main/reflux.ts:349-363`)로 생존 확인.
- tsv 첫 로드 전: `HEALTH_CHECK_INITIAL_MS = 30초`(IIDX 가 늦게 떴을 때 빠른 회복). tsv 첫 로드 후: `HEALTH_CHECK_STEADY_MS = 5분`(`src/main/reflux.ts:258-259`, transition `331-338`).
- 죽음 감지 시 자동 `spawnReflux()`(`src/main/reflux.ts:365-377`). 사용자가 명시적으로 stop 했으면(`spawned=false`) skip.
- tasklist 실행 실패 시 "alive 로 가정" → 무한 spawn 방지(`src/main/reflux.ts:358-362`).

### tsv watch (`watchTsv`, `src/main/reflux.ts:587-612`)

`fs.watch(workDir)` 로 디렉토리 감시(파일이 아직 없을 수 있어 디렉토리 단위). `tracker.tsv` mtime 변경 시 `stage:'ready'` + `lastTsvMtime` 갱신 + health check 를 STEADY 로 전환.

### RefluxState (`src/shared/types.ts:108-125`)

`stage`: `idle | downloading | starting | hooking | hooked | ready | error`. + `installed`/`spawned`/`download`/`lastTsvMtime`/`error`/`recentLines`. `getState()` 는 디스크에 exe 존재하면 `installed:true` 보강(`src/main/reflux.ts:265-273`).

---

## 2. tracker.tsv 파싱 (`src/main/tsv.ts`)

Reflux TSV를 곡별 `SongRow`로 변환합니다. `tsv:read` IPC도 제공하지만 현재 앱의 주 읽기 흐름은 `account:snapshot`으로 검증·저장한 계정 정본을 `account:readTsv`로 읽는 경로입니다.

### 컬럼 구조 (`src/main/tsv.ts:1-7` 주석)

곡당 1행. 메타(`title`/`Type`/`Label`) + 9개 차트 slot(`SPB SPN SPH SPA SPL DPN DPH DPA DPL`, `src/main/tsv.ts:11`) 각각 8개 컬럼:
`Unlocked, Rating, Lamp, Letter, EX Score, Miss Count, Note Count, DJ Points`.

### 파싱 세부 (`parseRow`, `src/main/tsv.ts:33-60`)

- 헤더 라인으로 `col 이름 → index` 맵 빌드(`buildHeaderIndex`, `src/main/tsv.ts:26-31`) — 컬럼 위치가 아닌 이름 기준.
- **`Rating` 컬럼은 사실 게임 내 LEVEL(1~12 정수)** 입니다(`src/main/tsv.ts:51`, `ChartCell.level` 주석 `src/shared/types.ts:12`). 별값(★)과 혼동 주의.
- Lamp: Reflux 의 `PFC`(Perfect FC)는 `FC` 로 통합(`src/main/tsv.ts:45-46`).
- `Unlocked` 컬럼 자체가 없으면 그 slot skip(구버전 TSV 호환).

결과 `SongRow`(`src/shared/types.ts:23-28`): `{ title, type, label, charts: Partial<Record<ChartSlot, ChartCell>> }`. `ChartCell` 은 `{ unlocked, level, lamp, letter, exScore, missCount, noteCount, djPoints }`.

`extractCharts(rows, {slots, level?})`(`src/shared/types.ts:62-87`)로 차트 단위 평탄화(`SongChart`) — 별값 추정/추천 모델 input.

### tsv:clear (`src/main/index.ts:155-173`)

`tsv:clear` IPC는 지정 파일 내용을 truncate하는 기능으로 남아 있습니다. 현재 IIDX ID 전환은 이전 계정 업로드 스냅샷 캡처 후 `reflux.restart()`와 20초 스냅샷 안정화 가드로 처리하며 계정별 정본은 보존합니다. 상세는 [data-flow.md](data-flow.md)의 "IIDX ID·세션·계정 소유권 가드".

---

## 3. koffi Win32 메모리 스캔 (`src/main/memory.ts`)

`koffi`(prebuilt, 빌드 도구 불필요)로 `kernel32.dll` 함수를 직접 호출해 `bm2dx.exe` 에 attach 후 메모리를 읽습니다.

### 기본 흐름 (`src/main/memory.ts:1-11` 주석)

1. `CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS)` → 프로세스 enum → exe 이름 매칭 PID(`findProcessId`, `src/main/memory.ts:114-147`).
2. `OpenProcess(PROCESS_VM_READ | PROCESS_QUERY_INFORMATION, ...)` → handle(`findInfinitas`, `src/main/memory.ts:246-269`).
3. `CreateToolhelp32Snapshot(TH32CS_SNAPMODULE|MODULE32, pid)` → 주 모듈 base/size(`findMainModule`, `src/main/memory.ts:199-243`).
4. `ReadProcessMemory(handle, base+offset, ...)`(`readBytes`, `src/main/memory.ts:273-282`).

API 바인딩은 `kernel32.func('... __stdcall ...')` 시그니처 문자열로(`src/main/memory.ts:58-80`). 구조체는 `koffi.struct`(`PROCESSENTRY32W` `src/main/memory.ts:30-41`, `MODULEENTRY32W` `44-55`, `MEMORY_BASIC_INFORMATION` `329-339`).

> 64-bit 주소는 모두 `bigint` 로 다룹니다(`InfinitasHandle.modBaseAddr: bigint`, `src/main/memory.ts:104-110`). 핸들은 `unknown` 으로 받아 그대로 `CloseHandle` 에 전달. 핸들 누수 방지 위해 호출부는 `finally { closeHandle(...) }`(예: `src/main/index.ts:250-252`).

### read 헬퍼

`readInt32`/`readUint32`/`readFloat`/`readDouble`/`readPointer`/`readStringW`/`readStringA`(`src/main/memory.ts:285-316`).

### 문자열 인코딩 (`StringEncoding`, `src/main/memory.ts:444`)

`utf16le | utf8 | ascii | shiftjis`. `encodeString`/`decodeString`(`src/main/memory.ts:446-471`) — shiftjis 는 `iconv-lite`. INFINITAS 곡명의 한자/가나를 위해 4 인코딩 모두 시도.

### region enumerate + 스캔

`listMemoryRegions`(`src/main/memory.ts:358-403`) — `VirtualQueryEx` 로 commit + readable 영역만 수집(`MEM_COMMIT`, `READABLE_MASK`, PAGE_GUARD/NOACCESS 제외).

스캔 함수 3종:
- `scanForBytes(handle, pattern, maxMatches=200)`(`src/main/memory.ts:407-441`) — 4MB 청크로 byte 패턴 검색. (청크 경계 걸침은 미처리 — 패턴이 짧아 false negative 확률 낮음, `src/main/memory.ts:427-428` 주석).
- `scanString(handle, text, encodings, maxMatches)`(`src/main/memory.ts:481-500`) — 인코딩별 매칭 그룹.
- `scanForPointer`(`src/main/memory.ts:545-579`) / `scanForPointersInRange`(`509-541`) — 정적 영역에서 heap 주소(또는 그 근처)를 가리키는 8-byte 포인터 검색. anchor 발견에 사용.

### ASLR 대응 + anchor 메커니즘

ASLR 때문에 절대 주소는 실행마다 바뀝니다. 그래서 **module base 기준 상대 offset** 으로 저장합니다(`memory:scan` 결과의 `relative`/`relativeRaw`, `src/main/index.ts:226-249`).

heap 값(매번 위치가 바뀌는 동적 버퍼)을 안정적으로 따라가기 위한 anchor 방식(`memory:find-anchor` `src/main/index.ts:332-414`, `memory:read-via-anchor` `421-450`):
1. heap 주소를 가리키는 정적 포인터를 찾고, 없으면 struct base(앞 0x1000 바이트)를 가리키는 포인터를 찾음 → `valueOffset = heapAddr - structBase`.
2. Reflux `offsets.txt` 의 가장 가까운 anchor 와의 `delta` 계산.
3. 다음 실행에서 `modBase + anchor의 현재 relative + delta` = 포인터 위치 → `*포인터 + valueOffset` = 문자열 위치.

이 anchor 발견 UI 가 `MemoryScanner.tsx`(개발 모드 `startdev()` 로 노출). 사용하는 IPC: `memory.scan`/`refineScan`/`findAnchor`/`readViaAnchor`/`readString`. 저장 키는 `localStorage`(아래 5절).

`memory:refine-scan`(`src/main/index.ts:261-325`) — Cheat Engine 의 next-scan 처럼 이전 매치 목록에서 새 값과 일치하는 것만 keep. 빈 문자열 검색은 NULL byte 매치(현재 안 보이는 상태)로 해석.

---

## 4. 프로필 offset + useProfile

### profileOffsets 상수 (`src/shared/profileOffsets.ts`)

`bm2dx.exe` modBase 기준 정적 offset 의 코드 fallback. 문자열 필드(`PROFILE_OFFSETS`)와 숫자 필드(`PROFILE_NUMERIC_OFFSETS`)로 나뉩니다.

**문자열 — `PROFILE_OFFSETS`** (게임 빌드 `P2D:J:B:A:2026111100` 기준)
- `djName`(`0x699d4e`, utf8), `iidxId`(`0x699d40`, utf8). 14 bytes 간격 인접 — 같은 player profile struct 필드.
- **게임 패치로 `.data` section layout 이 바뀌면 깨짐** → MemoryScanner 로 재스캔. 이동 이력: 2026-04-22 +0x80(`0x690cbe→0x690d3e`), 2026-08-05 +0x6fc0(`0x690d3e→0x697cfe`), 2026-11-11 +0x2050(`0x697cfe→0x699d4e`).

**숫자 — `PROFILE_NUMERIC_OFFSETS`** (int32 배열로 읽음, `memory:read-ints`)
- `radar`(`0x69b7e0`, 12개, scale 100) — 노트레이더. 축마다 **[SP, DP] 쌍이 연속**입니다:
  `SP.NOTES DP.NOTES | SP.PEAK DP.PEAK | SP.SCRATCH DP.SCRATCH | SP.SOF-LAN DP.SOF-LAN | SP.CHARGE DP.CHARGE | SP.CHORD DP.CHORD`
  (`RADAR_AXIS_ORDER`). 값은 100 배 정수(`9234` = `92.34`). **합계 레이더 스코어는 메모리에 없고 6개 합**입니다.
- `dan`(`0x699d6c`, 2개) — 단위 `[SP, DP]`. 값은 `DAN_NAMES` 의 index(0=七級 … 6=一級, 7=初段 … 16=十段, 17=中伝, 18=皆伝), **미취득은 `-1`**.
  같은 struct 의 DJ POINT 도 `[SP=0x699d64, DP=0x699d68]` 순서라 SP→DP 배치가 일관됩니다.
- `danIndexToRankInt()` — 게임 index → supabase `users.sp_rank/dp_rank` 스케일(`idx - 6`. 一級 이 양쪽 0). 미취득/범위 밖은 `null`.

> **옛 `spRank`/`dpRank` 문자열 offset(`0x58d9f8`/`0x58d9f0`)은 제거했습니다.** 그 주소는 플레이어 값이 아니라
> **게임의 단위 이름 테이블**(`bm2dx+0x592970`, 七級…皆伝 19개, 8바이트 stride)의 두 칸이었습니다. 모듈 전체에서
> `"十段"`(utf16le)은 그 테이블에 **딱 한 번** 나옵니다 — 즉 문자열 스캔으로는 애초에 플레이어 단위를 찾을 수 없고,
> 누구에게나 같은 문자열이 나오거나 엉뚱한 값이 나왔습니다. 이것이 "단위 리딩이 자주 실패" 의 정체였습니다.
> 사용자 저장 문자열 슬롯은 `normal` 정책에서만 legacy 호환으로 읽습니다. `constants-only`에서는 저장 슬롯을 사용하지 않으며 `blocked`에서는 프로필 판독을 막습니다.

### useProfile (`src/renderer/src/useProfile.ts`)

`refluxState` 가 ready/hooked 일 때 5초 주기 polling(`POLL_INTERVAL_MS=5000`)으로 읽습니다 —
문자열 2개(`djName`/`iidxId`, `memory.readString`) + 정수 블록 2개(`radar` 12개 / `dan` 2개, `memory.readInts`).

offset 우선순위(`effective`, `normal` 정책):
1. **사용자 저장값**(`localStorage`, MemoryScanner 로 저장) — anchor 또는 direct 모드(`SavedSlot`). 문자열 필드 전용.
2. **gist offsets.json 의 profile**(IPC `offsets:getProfile`, `pickDef` / 숫자는 `pickNumericDef`).
3. **코드 상수** `PROFILE_OFFSETS` / `PROFILE_NUMERIC_OFFSETS`.

읽기(`readField`)는 anchor 면 `memory.readViaAnchor`, direct 면 `memory.readString` 호출. 인코딩별 제어문자 trim.
숫자는 `readNumeric` → `memory.readInts`. gist 의 숫자 항목은 `{offset, count, scale?}` 형태로 같은 `profile` 맵에 섞여 옵니다.

파싱/검증(`parseRadarBlock` / `parseDanBlock`) — **offset 이 어긋나면 조용히 쓰레기를 표시하지 않고 버립니다**:
- 레이더: 12개 전부 `0 ~ 60000`(=0~600.00) 범위여야 하고, 전부 0 이면(로그인 전) `null`. 한쪽 스타일 6개가 전부 0 이면 그 스타일만 `null` — SP 만/DP 만 하는 유저 대응.
- 단위: `-1 ~ 18` 밖이면 `null`. `-1` 은 "미취득"이라 정상값이고 표기는 `null`(ProfileCard 가 `-` 로 그림).

stage 가 idle/starting/downloading 이면 profile state 를 null 리셋(옛 값 sticky 방지, `src/renderer/src/useProfile.ts:155-161`).

`iidxIdFormatted`: 13자 `^[A-Z]\d{12}$` 면 `C-NNNN-NNNN-NNNN` 로 변환(`src/renderer/src/useProfile.ts:195-198`).

localStorage 키(`STORAGE_KEY`, `src/renderer/src/useProfile.ts:17-22`):
`infohsorry-scanner-djname-v2` / `-iidxid-v2` / `-sprank-v2` / `-dprank-v2`. (MemoryScanner 는 추가로 `-matches-v1` 류 스캔 매치 캐시도 저장.)

`ProfileInfo` 반환: `djName` / `iidxId` / `iidxIdFormatted` / `spRank`·`dpRank`(표기 문자열) / `spRankInt`·`dpRankInt`(supabase 스케일 int) / `spRadar`·`dpRadar`(`RadarValues`, 실수값).

> **프로필 출처**: 선택 계정 meta 세트를 기본으로, 같은 계정의 live non-null 값을 카드에 우선 표시합니다. Supabase DP 레이더·단위 fallback은 같은 rows/account epoch이고 프로필 세트가 없는 구 meta에서만 허용합니다.
> INF오소리는 대상 계정 프로필 세트의 SP/DP 단위를 `upsert_user`의 `p_sp_rank`/`p_dp_rank`로 업로드하며, SP/DP 노트레이더도 스타일별로 업로드합니다. 상세는 [data-flow.md](data-flow.md).

---

## 5. gist offsets.json 원격 갱신 (`src/main/offsetsRemote.ts`)

INFINITAS 패치로 메모리 offset 이 이동하면, **gist `offsets.json` 한 파일만 갱신**하면 앱이 다음 실행 때 자동 반영합니다(재빌드/재배포 불필요).

### gist 구조 (`src/main/offsetsRemote.ts:9-21`)

앱이 읽는 gist 원본은 `src/main/offsetsRemote.ts` 의 `GIST_OFFSETS_URL` 이다.
`RemoteOffsets`:
- `schema: 2`; 최상위 `version`/`reflux`/`profile` 은 `builds[0]` 미러로 구버전 호환을 유지한다. `playLogger` 는 `builds[]` 안에만 둔다.
- `version`: `'P2D:J:B:A:YYYYMMDDxx'` — 끝 10자리가 클수록 최신.
- `reflux?`: `{ songList, unlockdata, ... }` = 절대주소 문자열.
- `profile?`: 문자열 항목 `djName`·`iidxId`·`spRank`·`dpRank`는 `{ offset, encoding, maxBytes? }`, 숫자 항목 `radar`·`dan`은 `{ offset, count, scale? }`다. 항목의 명시적 `null`은 해당 필드를 읽지 않는다는 뜻이다.

`getRemoteOffsets(force)`(`src/main/offsetsRemote.ts:26-43`) — fetch + 메모리 캐시(`_cache`). 실패 시 이전 캐시(or null). `getRemoteProfileOffsets()`(`46-49`) 가 IPC `offsets:getProfile` 로 노출되어 useProfile 의 기본값이 됨.

새 앱은 위 URL 하나만 fetch 한다. 플레이 기록기 layout은 `builds[]`의 버전에서 끝 10자리 datecode가 실행 게임과 일치하는 항목만 사용한다. 일치 항목이 없거나 버전·원격 데이터를 읽지 못하면 코드 상수를 사용한다. `playLogger` 또는 하위 키 생략도 상수이며 명시적 `null`·잘못된 값은 전체 기록 보류, 미지 키는 진단 대상이다. 기존 `resolveBuild`의 Reflux/profile latest/blind 정책과 `pickDef`의 생략/null 구분은 별도 유지한다.

### Reflux offsets.txt 자동 갱신 (`ensureOffsetsFile`, `src/main/reflux.ts:433-478`)

게임 패치로 깨진 메모리 offset 을 앱을 켜기만 해도(startAll) 자동 복구하는 핵심 로직입니다.

실행 게임 빌드가 gist의 build와 매칭되면 해당 빌드 값을 적용하며 다운그레이드도 허용합니다. 매칭하지 못했을 때만 아래 후보 버전의 최댓값을 비교합니다:
1. **디스크** offsets.txt 의 버전(헤더 끝 10자리, `offsetsVersionNum` `src/main/reflux.ts:73-77`).
2. **번들** `BUNDLED_OFFSETS`(코드 fallback, `BUNDLED_OFFSETS_VERSION = 2026111100`, `src/main/reflux.ts:89`).
3. **우리 gist** `offsets.json` 의 reflux(`refluxObjToTxt` 로 텍스트 변환, `src/main/reflux.ts:79-87`).
4. **olji/Reflux master** 의 `offsets.txt`(`src/main/reflux.ts:459-468`).

게임 빌드가 `matched`이면 일치하는 build를 선택하고 디스크 버전과 다르면 덮어씁니다(다운그레이드 허용, olji 제외). `latest`/`blind`/`legacy` 또는 매칭 실패 시에만 `max(디스크, 번들, gist, olji)`를 적용합니다. 파일을 바꾸면 `true`를 반환해 Reflux가 새 offset을 읽도록 재시작.

### offsets.txt 파싱 (`readRefluxOffsets`, `src/main/reflux.ts:89-117`)

첫 줄 = version 헤더. 이후 `key = hex_address`. Reflux 는 preferred base `0x140000_0000`(`REFLUX_PREFERRED_BASE`, `src/main/reflux.ts:57`) 가정으로 절대주소 기록 → `relative = abs - preferredBase` 로 module-base 상대 offset 계산. anchor 매칭(`memory:find-anchor`)이 이 `relative` 를 사용.

### INFINITAS 패치 시 offset 깨짐 이슈

- **곡/점수(Reflux 경로)**: olji master 가 새 offset 을 올리기 전까지 라이브 트래킹이 깨질 수 있음. 대응 = 번들 `BUNDLED_OFFSETS` 갱신 또는 gist `offsets.json` 갱신(둘 다 `ensureOffsetsFile` 가 자동 반영). 패치마다 `src/main/reflux.ts:62-72` 의 `BUNDLED_OFFSETS` + `BUNDLED_OFFSETS_VERSION` 을 갱신(주석 `src/main/reflux.ts:59-61`).
- **프로필(직접 리딩 경로)**: `profileOffsets.ts` 상수가 깨짐 → gist `offsets.json` 의 profile 갱신 또는 MemoryScanner 재스캔.
- **확인 필요(메모리 노트)**: 라이브 트래킹 재패치(djName/iidxId 수동 갱신 외 전체) 는 별도 보류 작업으로 추적 중(`project_infohsorry_offset_repatch`). 코드 상으로는 자동 복구 메커니즘이 갖춰져 있으나, 새 패치의 실제 offset 값 발굴은 수동 단계가 필요합니다.

---

## 5-A. 게임 빌드별 offset 분기 (v0.0.104+)

### 왜 필요한가

v0.0.103 까지의 `version` 은 gist 의 **자기 신고 라벨**일 뿐이었고, 앱은 **실행 중인 `bm2dx.exe` 가 어느 빌드인지 물어본 적이 없었습니다**. 그래서 gist 에 최신 offset 을 올리면 구버전 클라이언트를 쓰는 유저도 그 값을 받아갔고, 반대로 구버전용 값을 되돌릴 수단도 없었습니다.

### 5-A.1 게임 datecode 직접 읽기 (`src/main/gameBuild.ts`)

**게임이 자기 버전 문자열을 메모리에 들고 있으므로 그걸 그대로 읽습니다.** Reflux 가 쓰는 방법과 같습니다(`Program.cs` 가 modBase 부터 훑어 `"P2D:J:B:A:"` 를 찾음).

```
findInfinitas('bm2dx.exe') → modBaseAddr / modBaseSize
  → 그 범위를 4MB 청크로 읽으며 "P2D:J:B:A:" 바이트 패턴 전부 검색
  → 매치들 중 datecode 가 가장 큰 것 채택. 예: P2D:J:B:A:2026080500
```

> ⚠️ **첫 매치에서 멈추면 안 됩니다** (v0.0.108 에서 고침). 모듈에는 옛 빌드 문자열이 상수로 여러 개 박혀 있고,
> 실측상 앞쪽에 있습니다 — `2016090700` / `2026031200` / `2022031600` / `2016051600` 이 실제 빌드 `2026080500` 보다 먼저 나옵니다.
> 앞쪽을 잡으면 `resolveBuild` 가 매번 미매칭(`latest`) 으로 떨어져 빌드 분기가 사실상 무력화됩니다.

**offset 하드코딩이 전혀 없어서 패치에 깨지지 않는 것**이 이 방식의 핵심입니다. PE 타임스탬프·파일크기로 지문을 만드는 방법도 검토했지만, 그건 빌드를 *간접 추론* 하는 것이라 빌드마다 지문을 미리 수집해 둬야 합니다. datecode 는 게임 자신이 알려주므로 수집이 필요 없습니다.

- 청크 경계에 걸친 매치를 놓치지 않도록 `패턴 + 10바이트` 만큼 겹쳐 읽습니다.
- 주 모듈 범위(보통 ~70MB)만 훑습니다 — 전체 프로세스 메모리가 아니라서 비용이 제한적입니다.
- 게임 미실행 시를 위해 **마지막으로 본 datecode 를 메모리에 캐시**합니다. `ensureOffsetsFile` 은 `startAll` 시점(게임이 아직 안 켜졌을 수 있음)에 돌기 때문입니다.
- 비교는 **끝 10자리 숫자**(`datecodeNum`)로 합니다 — 접두사 표기가 달라도 같은 빌드면 매칭됩니다.

### 5-A.2 gist 스키마 v2 — top-level 유지 (하위호환)

이미 배포된 클라이언트가 현장에 있으므로 **기존 top-level 필드를 그대로 두고 `builds` 배열을 추가**합니다. 구버전 앱은 top-level 만 보고 계속 동작합니다.

> **최상위를 배열로 바꾸면 안 됩니다.** `getRemoteOffsets`(`src/main/offsetsRemote.ts:34`)가 `typeof j.version === 'string'` 을 검사하고 실패 시 파일 전체를 거부합니다. 배열에는 `.version` 이 없어 **배포된 모든 구버전 앱의 원격 갱신이 죽습니다.** top-level `version`/`reflux`/`profile` 3개는 `builds[0]` 의 미러로 항상 함께 갱신할 것.

```json
{
  "schema": 2,
  "version": "P2D:J:B:A:2026080500",
  "reflux": { "songList": "0x1431D4870" },
  "profile": { "djName": {}, "spRank": null },

  "builds": [
    {
      "version": "P2D:J:B:A:2026080500",
      "note": "2026-08-05 패치. 곡 엔트리 0x730 + UTF-16LE — Reflux fork 1.17.0 필요.",
      "reflux": {},
      "profile": {}
    }
  ]
}
```

`builds[0]` 이 최신입니다(별도 `latest` 필드 없음 — 중복 관리 회피). 새 패치는 배열 맨 위에 추가하고, top-level 미러 3개를 같은 값으로 함께 갱신합니다.

**매칭 키는 `version` 하나뿐입니다.** 게임에서 읽은 datecode 와 끝 10자리를 비교합니다. 별도 지문 필드는 없습니다.

`profile` 의 필드가 **`null` 이면 "이 빌드에서 그 주소를 아직 모른다"** 는 뜻입니다. 키 생략은 코드 상수 fallback 이고, `null` 은 `pickDef`/`pickNumericDef`가 그 필드를 읽지 않습니다. 프로필 전체 정책은 `normal | constants-only | blocked`이며 Reflux의 별도 선택 정책과 혼동하지 않습니다.

### 5-A.3 선택 로직 (`resolveBuild`, `src/main/offsetsRemote.ts`)

```
1. builds 가 없음(v1 gist)      → top-level 필드를 build 로 사용   [legacy, normal]
2. datecode 와 version 일치     → 그 build                        [matched, normal]
3. datecode 는 읽었으나 불일치  → builds[0]                       [latest]
4. datecode 를 못 읽음          → builds[0]                       [blind, normal]
5. gist 자체 실패               → 상수 빌드 일치면 constants-only, 실측 null이면 normal + profile null, 불일치면 blocked
```

matched·blind·legacy 는 `normal`로 선택 profile을 읽으며 사용자 저장 슬롯도 적용합니다. latest는 실측 빌드와 상수 빌드가 같으면 `constants-only`로 코드 상수만 사용하고, 다르면 `blocked`로 읽기를 막습니다. gist를 못 받으면 실측 datecode가 상수 빌드와 같을 때 `constants-only`, 실측값이 null일 때 `normal` 정책과 null profile(기존 상수 fallback), 상수 빌드와 다르면 `blocked`입니다. 이는 Reflux의 matched/latest/blind/legacy offset 선택 정책과 별도입니다.

**프로필 단위 판독의 권위 조건**은 같은 poll·세션의 유효 IIDX ID와 최상위 non-null 레이더입니다. dan 두 값 중 `-1`은 읽힌 미취득(`none`), 유효 index는 `value`, 읽기 실패·범위 밖은 `unread`입니다. 카드 교정은 정상 판독이 반영되는 렌더부터 적용됩니다. meta는 기존 snapshot/profile 업로드 기회에 교정되고, 서버는 `upsert_user_upload_profile_memory` 호출에서 `p_sp_rank_overwrite`/`p_dp_rank_overwrite`로 교정됩니다. `value`와 `none`은 덮어쓰며 `none`은 삭제, `unread`는 보존입니다. 레이더 null은 삭제 명령이 아닙니다. DB migration 42를 먼저 배포하고 PostgREST schema reload를 확인한 뒤 새 INF를 배포해야 하며 구 DB RPC 폴백은 없습니다.

### 5-A.4 ⚠️ reflux 경로의 비교 축 전환

**가장 조심할 지점.** 원래 `ensureOffsetsFile` 은 `bestVer > diskVer`, 즉 "더 최신이면 덮어쓴다" 였는데 빌드별 선택과 충돌합니다:

> datecode 가 `2026060300` 으로 매칭됐는데 디스크 offsets.txt 가 `2026080500` 이면 → `bestVer > diskVer` 가 false → 덮어쓰지 않고 **틀린 offset 을 계속 사용**.

| 상태 | 비교 축 | olji master 참여 |
|---|---|---|
| `matched` | `diskVer ≠ buildVer` 면 덮어씀 (**다운그레이드 허용**) | ❌ 배제 |
| `latest` / `blind` / `legacy` | 기존 `max(디스크, 번들, gist, olji)` 유지 | ✅ |

`matched` 에서 olji 를 배제하는 이유: olji `offsets.txt` 에는 어느 빌드용인지 표시가 없습니다. 확신 있는 정보(datecode 일치)와 없는 정보를 `max` 로 섞으면 매칭이 무의미해집니다.

### 5-A.5 (미구현) 프로필 저장 슬롯 무효화

`effective()`(`src/renderer/src/useProfile.ts`) 의 최우선인 **사용자 저장값에는 여전히 빌드 정보가 없습니다** — MemoryScanner 로 한 번 저장하면 게임이 패치돼도 옛 offset 을 계속 씁니다. IPC 가 `buildVersion` 을 이미 함께 넘기고 있으므로, 저장 슬롯에 그 값을 기록해 비교하는 것만 남았습니다(레거시 슬롯은 신뢰 유지). **아직 구현하지 않았습니다.**

### 5-A.6 변경 파일 (v0.0.104)

| 파일 | 변경 |
|---|---|
| `src/main/gameBuild.ts` | **신규** — 게임 메모리에서 datecode 스캔 + 캐시, `datecodeNum` |
| `src/main/offsetsRemote.ts` | v2 `builds` 파싱 + `resolveBuild()` + v1 하위호환, `getRemoteProfileOffsets` 가 `{profile, buildVersion, confidence}` 반환 |
| `src/main/reflux.ts` | `ensureOffsetsFile` 비교 축 분기(5-A.4) |
| `src/preload/index.ts`, `index.d.ts` | `offsets:getProfile` 반환 타입 확장 |
| `src/renderer/src/useProfile.ts` | `profile` 을 build 기준으로, `null` 필드는 읽기 스킵 |
| gist `offsets.json` | v2 구조(`builds` 배열) 로 확장 |

`PROFILE_OFFSETS` / `BUNDLED_OFFSETS` 상수는 최종 fallback 으로 유지합니다.
