# INFOhSorry 변경 이력

INFINITAS DP 뷰어 앱의 버전별 변경 내역입니다. 사용 방법은 [README.md](README.md) 를 참고하세요.

### 0.0.168 — 2026-12-27 OhSorry 데스크톱으로 전환
#### 업데이트 버튼이 OhSorry 데스크톱을 설치한다

- INF오소리 앱 코드는 0.0.167 과 같다. 릴리스에는 OhSorry 데스크톱 전환용 `OhSorry-Desktop-portable.exe` 하나만 올린다. 소스는 OhSorryDesktop 레포의 `inf-bridge/` 다.
- 전환용 exe 는 INF오소리가 꺼지기를 기다렸다가 최신 OhSorry 데스크톱을 설치한다. INF오소리와 기존 기록은 지우지 않는다.

### 미릴리스 — 2026-11-29 compute fixture 해시 갱신 (테스트 전용, 앱 버전 변경 없음)
#### onlyOSR·onlyOSRtoEreter fixture 해시 갱신

- `fixture-manifest.json` 의 `onlyOSR`·`onlyOSRtoEreter` 해시를 갱신했다. 로컬 커밋 `59b9bbf`(DP ★ 3칸 버킷 전환)·`b2537de`(확정 산식)에 이어, fit 재현 계수 반영 후 최종 바이트(`onlyOSRtoEreter.js` sha256 `e4a0708a…`)로 맞췄다.
- 다른 7항목(`normTitle.js`·`spSkillCpi.js`·dist 데이터 5개)은 10-17 이후 미갱신인 기존 범위 밖 문제이고, INF 커널 테스트 3건은 이 작업 전부터 실패했다.
- DP ★ 0.0.5 모듈은 2026-11-29 R2 `lib/`·gist 에 배포됐다. INF 는 실행 중 R2 에서 모듈을 받으므로 앱 릴리스 없이 반영된다.

### 0.0.167 — 2026-11-29 플레이 기록 증분 업로드
#### 판이 끝날 때 새 판만 올린다

- 기존: 판이 끝날 때마다 최근 100판을 통째로 `PUT /api/me/plays` 로 보냈고, 서버는 저장 파일을 그 100판으로 교체했다.
- 변경: 계정별로 마지막으로 서버가 받은 판(`[timestamp, song_id, difficulty]`)을 메모리에 기억하고, 그 뒤의 판만 원본 순서대로 100판씩 나눠 보낸다(`uploadIncrementalPlays`). 평소에는 새 판 1행만 간다.
  - 앱을 켠 뒤 첫 전송이거나, 기억한 판을 CSV 에서 찾지 못하면 기존처럼 최근 100판을 보낸다.
  - 2xx 이고 건너뜀(`game_unrecognized`·`unauthenticated`)이 아닐 때만 기억한 판을 옮긴다. 실패·건너뜀이면 거기서 멈추고, 다음 판이 끝날 때 못 보낸 판부터 다시 보낸다.
  - CSV 를 못 읽거나 형식 오류일 때의 원격 진단용 오류 행(-8·-9·-10·-11)은 기존처럼 1행을 보내고, 기억한 판은 옮기지 않는다.
- 요청 형식(`{ plays }`)·2xx 판정·DBR 자동 저장·리모트 Play Log 갱신·자동/초기 전송 경로는 그대로다. 상세 결합은 기존 `buildUploadPlays` 와 같은 함수(`attachPlayDetails`)를 쓴다.
- 🔴 배포 순서: 서버(`/api/me/plays`)가 받은 행을 기존 파일에 **병합**(중복 제거·1000판 보관)하도록 먼저 배포돼야 한다. 통째 교체 서버에 이 버전이 붙으면 서버에 마지막 판 1행만 남는다. → 웹 병합 서버 2026-11-29 배포(ohSorryWeb `f7653a5`) 뒤 릴리스.
- 검증: `play-upload.test` 50→60, `play-upload-refresh.test` 55→56, `play-account-publish.test` 21건 통과(시험 하네스에 새 함수 대역 주입). 변이 확인: 건너뜀에도 커서를 옮기면 1건, 커서 누락 시 미전송·커서 행 재전송이면 6건, 오류 행 미전송이면 1건이 실패한다.

### 0.0.166 — 2026-11-28 재시작 판 0 기록·랜덤 레인 패턴 방향·등속 판 오기·리모트 단위 표시 수정
#### 게임 도중 재시작한 판의 0 기록 수정

- 증상: 게임 도중 재시작하면 그 판이 판정(PGREAT·GREAT·EX·미스·레인별 판정)과 랜덤 배치가 모두 0인 행으로 기록됐다. 재시작할 때 게임이 판정 메모리를 0으로 지우는데, 기록기는 판이 끝난 뒤 1.5초가 지나서야 메모리를 읽었기 때문이다.
- 변경(사용자 결정): 저장 시점에 판정 합이 0이면 이렇게 처리한다.
  - 판 도중 0이 아닌 판정을 한 번도 보지 못했다면(0에서 변화 없이 재시작) 행을 남기지 않는다. 오류 행도 남기지 않는다.
  - 판 도중 본 적이 있다면(치다가 재시작·종료) 마지막으로 관측한 판정·레인별 판정·배치·설정·게이지로 행을 남긴다. 램프는 FAILED(`clear_lamp=1`), `source=aborted`이며 EX·PG·GR·미스는 판정에서 다시 계산한다.
- 판정 합이 0이 아닌 정상 판은 기존 경로 그대로 기록한다(행 바이트 동일). 기록 루프의 흐름(500ms tick·종료 트리거·1.5초 대기)은 바꾸지 않았다. 4ms 샘플러는 기존에 읽던 판정 값을 보관만 하고, 설정·배치·게이지는 500ms tick에서 읽는다. 상세는 판정이 리셋되기 직전 상태로 고정해 같은 timestamp로 저장한다(`PlayDetailTracker.freeze`·`finishFrozen`).
- DBR(사용자 결정): `source=aborted` 판은 DBR 자동 저장 대상에서 뺀다. 판이 끝난 직후 전송과 자동·초기 전송 두 경로 모두 해당한다(`decodeBattleRandomPlayResult`). 플레이 로그 업로드에는 그대로 올라간다.
- 범위 밖: 이미 쌓인 0 행은 고치지 않는다. 판정이 처음 관측된 뒤 다음 500ms tick 전에 리셋되면 설정·배치·게이지가 비어 있을 수 있다.
- 검증: `playLogger.test` 21→26, `playLog.test` 26, `playDetail.test` 9, `play-upload.test` 47→50건이 모두 통과한다. 기존 시험은 기대값을 바꾸지 않았고, 판정 픽스처만 플레이 중에 양수가 되도록 채웠다. 변이 확인: 램프를 FAILED에서 바꾸면 2건, DBR 제외를 빼면 2건, 판정 0 재시작 생략을 빼면 1건이 실패한다.

#### PLAY LOG 랜덤 레인 패턴 방향 수정

- PLAY LOG 랜덤 레인 패턴이 게임 표기와 반대 방향(역순열)으로 보였다. 예를 들어 게임이 `3147256` 인 판이 `2513674` 로 보였다.
- 기록기가 저장하는 메모리 배열(`lane_order_p1/p2`, 0기반 7자리)을 칸=건반·값=레인으로 가정하고 각 값에 1을 더해 보였는데, 이 방향은 실측하지 않은 가정이었다. 사용자 실기 확인에 따라 저장값의 역순열에 1을 더해 보이도록 바꿨다(`Recent.tsx` `displayLaneOrder`).
- 메모리 읽기·CSV 저장 형식·업로드는 그대로다. 옛 판도 표시만 바뀐다.
- 검증: `play-upload-refresh.test.mjs` 55건 통과(사용자 확인값 저장 `1402563` → `3147256` 추가).

#### 리모트 모드 단위 `-` 표시 수정 (11-18)

- 리모트 v3 프로필(`/api/me/v3profile`)이 `/api/me` 의 단위 한자 문자열(`中伝`·미취득 `-`)을 CDN 정수 `sp_rank`·`dp_rank` 자리에 그대로 덮어써, ohsorry.local 프로필 단위가 `SP - / DP -` 로 보였다.
- `composeV3Profile` 에서 단위만 `DAN_NAMES`·`danIndexToRankInt` 로 정수로 바꿔 넣는다. `-`·모르는 값은 덮어쓰지 않아 CDN 값을 유지한다. `/api/me` 출력은 그대로다.
- 검증: `v3Profile-cache.test.mjs` 통과, 변이(한자 그대로 복사) 검출.

#### 등속 판이 배속 판으로 잘못 기록되던 문제 수정 (11-23)

실제로 등속으로 친 판의 속도 단계값이 1.00 이 아니게 읽히면 `source=currentsong`·`clear_lamp=-1`·`play_speed=1.50` 처럼 기록돼 램프가 사라지고 DBR·자동 계산에서도 빠졌다.

- 비배틀 배속 판에서 CurrentSong·판정과 PlayData 를 교차 검증해, 곡·난이도·EX·PGREAT·GREAT·미스가 모두 맞는 경우에만 PlayData 기록으로 승격한다. 차트의 SP·DP 노트 수로 난이도를 확정할 수 없는 경우에는 승격하지 않는다.
- 승격 성공 시 기존 PlayData 점수·램프와 `source=playdata` 를 유지하고 CSV `play_speed` 는 읽힌 속도 단계값 대신 `1.00` 으로 보정한다. 검증 실패 시 기존 CurrentSong·판정, 램프 `-1`, `source=currentsong` 경로와 읽힌 속도 값을 그대로 기록한다. 배틀은 계속 CurrentSong 경로를 사용한다.
- 적용 범위는 비배틀 `speedChanged` 판이다. 기존 등속 판의 PlayData 기록과 `isNormalSpeedPlay` 는 변경하지 않았다. 같은 곡·난이도와 집계까지 일치하는 이전 판의 잔존 PlayData 는 메모리만으로 구별할 수 없다.

### 0.0.165 — 2026-11-16 앱 아이콘 교체

- 선물받은 오소리 심볼(톱니 테두리)로 `ohsorry.ico`(16·32·48·256)·`ohsorry.png`(1024)를 바꿨다. exe·창·작업표시줄·설치기 아이콘에 쓰인다.
- 원본이 투명 바탕 검정 단색이라 어두운 작업표시줄에서도 보이도록 흰 원판 위에 얹었다.

### 0.0.164 — 2026-11-16 Reflux 로그 창 하단 고정

- Reflux 로그를 프로필 카드·탭 위에서 창 맨 아래로 옮겼다. 로그 줄이 바뀔 때마다 화면 전체가 상하로 흔들리던 문제를 없앴다.
- 닫힌 로그 줄은 한 줄(긴 내용은 말줄임)로 높이를 고정하고, 펼친 로그 영역도 240px 로 고정해 로그가 쌓여도 높이가 변하지 않는다.
- 검증: `typecheck` 통과, 전체 `node --test` 456개 중 실패 12개는 기존 실패와 동일.

### 0.0.163 — 2026-11-15 단위 메모리값 덮어쓰기·빌드 불일치 프로필 주소 차단·플레이 기록기 빌드별 layout

- 빌드별 정확한 상대 offset을 선택하고 생략 키는 상수 fallback, null/오류 layout은 기록을 차단한다.
- attach 준비는 최대 1000ms 기다리고 확정 layout을 연결 단위로 고정한다. 늦은 응답은 재attach 때 반영한다. offsets.txt 생성, 다섯 앵커, Reflux/profile 블록, CSV 형식, 4ms 상세 샘플, 기록 흐름은 바꾸지 않았다.
- 플레이 로거 레인별 판정 word 위치를 gist에서 갱신할 수 있게 했다. `playLogger.detail.laneWordsP1/P2`가 적용되며 코드값은 기본값이다. 2026111100 빌드 위치는 3448385/3452299.
- 프로필 판독 정책을 `normal`/`constants-only`/`blocked`로 분리했다. latest에서 상수 빌드와 불일치하면 차단하고, gist fetch 실패 시 상수 빌드 일치만 상수로 읽는다.
- 유효 ID와 최상위 non-null 레이더가 같은 poll·세션에서 확인된 단위만 권위 있게 반영한다. `none`은 덮어써 지우고 `unread`는 보존하며, 프로필 업로드는 `upsert_user_upload_profile_memory` overwrite 플래그를 사용한다.
- 카드 교정은 정상 판독 렌더부터, meta·서버 교정은 기존 snapshot·업로드 기회에 반영한다. DB migration 42 선배포 및 PostgREST schema reload 확인 후 배포한다.
- 검증: 전체 `node --test` 456개 중 실패 12개는 기존 실패(dbr-recent 5·compute 6·scratchpad 1)와 동일, `typecheck` 통과, 변이 8종 검출. Admin SQL 42 운영 적용 완료.

### 0.0.162 — 2026-11-15 INFINITAS 2026111100 빌드 메모리 offset 갱신

- 2026-11-11 패치(게임 빌드 `P2D:J:B:A:2026111100`)에 맞춰 메모리 offset 을 갱신했다. 프로필(DJ NAME·ID·노트레이더·단위)은 2026080500 대비 +0x2050, Reflux 블록(songList·unlockdata·datamap·playSettings·playData·currentsong·judgeData)은 새 빌드에서 실측했다. DP 플레이 결과 화면·프로필 화면 값과 대조해 확인했다.
- 코드 fallback(`BUNDLED_OFFSETS`·`profileOffsets.ts`)과 gist `offsets.json` 을 같은 값으로 맞췄다. 이전 빌드 항목(2026101400·2026080500·2026060300)은 그대로 둔다.
- gist 를 이미 갱신했으므로 이전 버전도 다음 실행 때 새 offset 을 받는다. 이 버전은 gist 를 못 받는 오프라인 환경에서도 새 빌드를 읽는다.
- 레인 배치 메모리 실측 도구와 보고서(`tools/scan-lanes.ps1`·`tools/scan/`)를 함께 합쳤다. 앱 빌드에는 들어가지 않는다.
- 검증: `typecheck` 통과.

### 0.0.161 — 2026-11-05 DBR 자동 저장 지연 해소·PLAY LOG 를 웹과 같게

- 판이 끝나면 최근 100판의 DBR 후보를 전부 다시 보내지 않고 CSV 마지막 완결 행 하나만 보낸다. 마지막 행이 DBR 판이 아니면 앞의 판으로 거슬러 가지 않는다.
- 판 종료 전송은 자동 전체 전송의 잠금을 기다리지 않는다(`uploadAutomaticDbr` 아홉 번째 인자 `serialize`). 자동 전체 전송은 지금처럼 최근 100판을 보내 빠진 판을 복구한다.
- 배경: 판 종료에서 서버 저장까지 0.0.159 는 13–30초, 0.0.160 은 100–258초 걸렸다. 0.0.160 에서 늘어난 원인은 미확인이다.
- 플레이 로그 전송과 DBR 저장 조건은 바꾸지 않았다.
- 최신 판 자동 펼침이 기록 2판 이상이면 동작하지 않던 결함을 고쳤다(선택 키와 행 비교 키의 인덱스 방향이 반대였다). 맨 위 행이 정상 기록일 때만 열리고, 새 판이 들어오면 맨 위 행만 다시 열린다. 내용이 같은 목록을 다시 받으면 수동으로 연 행을 유지한다.
- 레인별 평가를 웹 Play Log 구조로 맞췄다. 스크래치가 건반과 겹치던 문제와 짝수 건반·스크래치 랭크가 가려지던 문제가 사라졌다. 평가 건반 숫자·`SCRATCH` 글자·`PLAYER1/2` 제목은 웹처럼 표시하지 않는다.
- 사이드가 확정되지 않은 판과 상세 기록이 없는 판은 웹처럼 양쪽 컨트롤러를 비활성으로 둔다. 랭크 유효성 조건도 웹과 같게 맞췄다.
- 건반 상세창을 목록 전체에서 하나만 열고, 문구·실측 기반 위치·마우스/터치/포커스 동작을 웹과 같게 맞췄다. 화면 밖으로 나가지 않는다.
- 패턴과 평가의 좌우 배치 기준을 웹과 같게 `900px 이상 또는 600px 이상 + 마우스 환경` 으로 맞췄다.
- 테스트: 합친 상태 INF 전체 392 중 실패 9 = 기존 기준선(dbr-recent 5·compute 4). DBR 변이 9종 검출. PLAY LOG 변이 7종(옛 펼침·상세창 이중 상자·배지 레인 조건·동일 목록 재수신·패턴 타일 기본 규칙·스크래치 flow·비활성 투명도) 검출. Electron 실제 렌더로 폭 1100·800·560 확인.

### 0.0.160 — 2026-11-04 DBR 저장 뒤 웹 DBR 페이지 자동 갱신

- DBR 자동 저장이 실제 「저장됨」 응답을 받으면 계정별 갱신 번호를 올려 기존 리모트 push(`setUser` → `me:update`)를 한 번 더 보낸다(plays 가 같아도). 웹 DBR 페이지가 이 신호로 정본을 다시 읽어, 새로고침 없이 방금 저장한 DBR 기록이 보인다. 새 IPC·SSE 이벤트·서버 API 는 없다.
- 실패·unchanged 응답은 신호를 보내지 않는다. 갱신 번호는 CSV·R2·코치·서버 응답에 들어가지 않는다.
- 테스트: INF 전체 392 중 실패 10 = 기존 9 + scratchpad/s133(무관). 변이(완료 콜백 끊기) 검출.

### 0.0.159 — 2026-11-03 PLAY LOG 결과 화면 모양 정리·DBR 자동 저장 수정

- PLAY LOG 목록 행을 0.0.157 의 5칸으로 되돌렸다(요약 칸이 화살표 열에 끼어 행이 세로로 길어지던 문제).
- 펼친 상세: 머리 줄은 레벨·옵션만(곡명·채보 코드는 목록 행과 중복이라 제거), 「스코어 정보」·「판정 상세」 제목·`FAST/SLOW 미확정` 줄 제거. 요약 줄은 `램프 · EX 스코어 · Rate · DJ LEVEL · BP`(오소리웹 용어), 콤보 브레이크·P1+P2 합산 제거. 새로고침 때 최신 판을 펼친다.
- 레벨: SP 판도 DP 용 Textage 키로 찾던 결함을 고쳐 SP 는 `SN/SH/SA/SX` 키로 찾는다.
- SP 확정 판의 옵션은 친 쪽 하나만 전체 이름(`RANDOM`·`MIRROR` 등)으로 표시한다. DP·배틀은 `BATTLE, FLIP, RAN / RAN` 처럼 약칭.
- 레인별 평가를 아케이드 컨트롤러 그림(턴테이블 원 + 위 검은 건반 2·4·6 / 아래 흰 건반 1·3·5·7, 랭크 배지)으로, 랜덤 레인 패턴을 1P·2P 좌우 숫자 타일(숫자 1·3·5·7 흰, 2·4·6 검, 아래 `PLAYER 1/2 LANE`)로 바꿨다. 건반은 패턴 타일과 같은 요소·CSS 를 쓴다. SP 안 친 쪽은 어둡게·숫자 없는 회색 타일. `레인 미확정` 문구는 표시하지 않는다.
- 창 폭 900px 이상에서는 랜덤 레인 패턴(왼쪽)·레인별 평가(오른쪽)를 나란히 두고, 좁으면 위아래로 쌓으며 컨테이너 폭에 맞춰 비율 축소한다(스크롤바 대신).
- **DBR 자동 저장**: 판 종료 시점(PLAY LOG 기록 직후)에 바로 DBR 저장을 실행한다. 지금까지는 프로필 자동 업로드 성공 뒤에만 실행돼 한 번도 저장되지 않았다. 후보 조건(배틀 + 양쪽 RANDOM + AUTO SCRATCH·등속)은 그대로이며, 후보 제외 이유·곡 매칭 실패·인증 미확보·HTTP 상태·저장/unchanged 를 진단 로그(`diag.log`)에 남긴다(토큰·비밀번호는 기록하지 않음).
- 테스트: INF 전체 387 중 실패 10 = 기존 9 + scratchpad/s133(무관). 변이(append 경로 DBR 호출 제거) 검출.

### 0.0.158 — 2026-11-03 PLAY LOG 계정·레인 배치와 레인별 평가

- PLAY LOG 탭이 게임 메모리의 실시간 계정(`profile.iidxId`) 대신 선택된 계정(`cardId`)의 `plays.csv` 를 읽는다. 게임이 꺼져 있으면 실시간 계정이 없어 「플레이 기록이 없습니다」만 보이던 문제를 고쳤다. 다른 탭과 같이 선택한 계정 카드 기준으로 표시한다.
- PLAY LOG 판정 막대에서 GREAT·GOOD·BAD·POOR·空POOR 라벨에도 배경색이 칠해져 글자가 안 보이던 CSS 를 고쳤다. 라벨은 글자색만, 막대는 배경색만 준다(웹 Play Log 와 같은 방식).
- 플레이 CSV에 양쪽 레인 배치 2열을 추가하고 기존 19·21·22열 행을 함께 읽는다. PLAY LOG를 세로 상세로 정리하고 랜덤 레인 패턴·건반별 랭크와 상호작용 상세를 표시한다. 배치 방향·건반 인덱스와 실기 화면은 확인 대기다.
- 웹의 코치 필드 제외 및 PUT 수용을 먼저 배포한 뒤 INF를 릴리스한다. 저장 형식과 검증 기록은 [play-logger.md](docs/play-logger.md#13-레인-배치와-레인별-평가-2026-11-03) 및 [페이즈 기록](docs/phases/phase-1-20261101/play-detail.md)을 참조한다.

### 0.0.157 — 2026-11-02 플레이 세부판정 업로드·PLAY LOG 탭·리모트 Play Log

- 표시 위치를 Recent에서 별도 PLAY LOG 탭(RECENT 다음)으로 이동했다. Recent에서는 판별 목록과 세부 판정을 제거한다. INF 로컬은 최대 100판을 표시한다.
- PLAY LOG 표시: 요약 한 줄(램프·EX·레이트·미스·콤보 브레이크, DP는 P1+P2 합산, 부분 기록·검증 불일치 배지), 전체 판정 막대와 기본 꺼짐인 레인별 판정 보기 체크박스를 제공한다. 전체 판정 막대의 비율 분모는 PG+GR+GD+BD+POOR이며, 레인은 0–7이다. 색상은 게임 결과 화면(判定詳細) 관례를 따른다. BAD/POOR는 FAST/SLOW로 나누지 않는다.
- 이번 표시 위치 변경 검증 수치(Claude, 2026-11-02): INF 전체 `node --test`: tests 334 / pass 325 / fail 9 / skipped 0. 기존 실패 9건 동일(dbr-recent 5·compute 4). typecheck·build 통과. 웹 `test:auth` 729 / 726 pass / 3 fail, `test:v3` 4154 / 4153 pass / 1 fail(기존 실패 4건 동일).
- 표시 위치 변경 변이 검증(Claude, 모두 원복): INF `judge_16` 정규식을 옛 이중 백슬래시로 변경 시 fail 2, App의 PLAY LOG 렌더 분기 제거 시 fail 1. 웹 원격 본인 판정 무력화 시 fail 3(남의 CDN plays·남 탭·본인 조회 실패).
- `buildUploadPlays`는 기존 `PUT /api/me/plays` → R2 `plays/{id}.json` 전송에 선택 상세를 결합한다. v:1, 최대 100행·262144바이트 제한과 기존 DB·웹훅·dump·R2 키 계약은 유지한다. 상세는 원본 `timestamp`와 일치하는 선택 필드이며, 불확정 값·부재를 0으로 바꾸거나 품질 미확정을 정상 확정으로 표시하지 않는다. 웹은 상세 수신을 검증하고, Recent는 최근 기록과 세부 판정을 표시하며, `composeV3Profile`은 소유 계정이 일치하는 리모트 plays 최대 10개를 구성한다.
- 통합 검증 기록(Claude, 2026-11-02): INF 전체 `node --test` 329 tests / 320 pass / 9 fail / 0 skipped; 기존 실패 9건은 dbr-recent 5건(테스트 스텁의 `./diagLog` 누락), compute 4건(형제 레포 `ohSorryRating` 산출물 SHA-256 고정값 불일치)이다. 이번 작업으로 play-upload 기존 실패 1건(테스트 스텁 `./playDetail` 누락)은 해소됐다. typecheck·build 통과. 웹 `test:auth` 729 / 726 pass / 3 fail, `test:v3` 4145 / 4144 pass / 1 fail이며, 실패 4건은 기존 v2 blob parity, middleware v2 분기 SHA, v3 SP context title-only, P1 Stats i18n `未分類 1`이다. 지정 테스트 `node --test src/main/playDetail.test.mjs`는 9 pass / 0 fail / 0 skipped, `npm run typecheck`는 통과.
- 변이 검증 기록(Claude): INF 업로드 결합 제거 시 fail 1, JSONL 읽기 제거 시 fail 4, v3profile 10판 제한·CDN 상속 제거 시 fail 1; 웹 PUT 검증·코치 제한 무력화 시 fail 8, 리모트 오류 행 판정 무력화 시 fail 1. 모두 원복했다. 검수 중 `supabaseSync.ts`의 `PlayCsvRow` 캐스트, `[resource].js` 죽은 분기의 `detailLimit` 참조 제거, `Recent.tsx` 레인 표 셀 key 중복을 수정했고, Luna 재요청 A2·D1·G4 및 소유권 재생성 F1c도 반영됐다.
- 통합 커밋 기록: INF는 `55df8ab` 위에 `2b14967`, `17d6938`, `0c9e547`, `07a80e7`, `84b476b`, `77e1201`, `dc27232`, `2350203`, `d7c1914`, `fac1c13`; 웹은 `f71edc9` 위에 `f13e444`, `4ef74e9`, `a4ded5f`, `042a604`, `be2f39f`, `6b65aa3`, `834c201`, `f94fb8e`다. INF 플레이 상세는 2026-11-02 `v0.0.157`로 릴리스됐다.
- 남은 위험·확인: 배포 순서는 웹(PUT 수용·코치 옵션·리모트 표시) → INF 릴리스 → 코치 GPT Actions·MCP 스키마 갱신이며 순서를 어기면 새 INF PUT이 400이 된다. 실기에서 INF Recent 상세 표, 리모트 최근 10판, 코치 `getPlays detail_limit=1` 응답은 아직 확인하지 않았다. 레인 0–7의 실제 건반 대응은 미확정이라 번호로만 표시한다. 실제 `plays_detail.jsonl` 크기 분포는 미측정(구조상 판당 약 0.8–1.3KB). INF 소스 약 55개 파일의 소유자는 `CodexSandboxOffline`이며 관리자 `takeown` 필요 여부는 사용자 결정 대기다.

### 0.0.157 (기록기) — 플레이 상세(등급별 FAST/SLOW · 레인별 판정) 기록

- 플레이 중 4ms 간격으로 판정 카운터를 읽어, 판마다 `users/<ID>/plays_detail.jsonl` 에 등급별 FAST/SLOW(FAST GREAT·FAST GOOD·SLOW GREAT·SLOW GOOD)와 레인 8개별 판정·FAST/SLOW 를 한 줄 저장한다(`playDetail.ts`, `playLogger.ts`). `plays.csv` 의 열과 업로드는 바꾸지 않았고 상세 파일은 업로드하지 않는다.
- 게임 메모리에는 등급별 FAST/SLOW 칸이 없고(FAST/SLOW 는 GREAT·GOOD 합계만), 레인별 판정 카운터는 있다. 짝지을 수 없는 노트는 `fs_unresolved` 로 센다. 자세한 내용은 [docs/play-logger.md 12장](docs/play-logger.md#12-플레이-상세-등급별-fastslow--레인별-판정--plays_detailjsonl).
- 테스트: playDetail 9건 신규, playLogger 8건(상세 저장·상세 실패 시 기록 유지 2건 신규), playLog 포함 36/36, typecheck 통과. 실제 플레이 로그 재생으로 P1 193/195, P2 200/200 확정. 실제 앱 빌드에서의 샘플링 간격은 확인하지 않았다.

### 0.0.156 — 2026-10-28 곡 재생 속도(play_speed) 22열 · 속도 판 배치·DBR 제외

- 보완(사용자 결정 2026-10-28): 행 길이 19·21칸인 옛 기록은 등속으로 취급해 배치 이전 비교·DBR에 포함하고, 22칸의 빈 값·공백·잘못된 속도값은 계속 제외한다. plays에는 옛 행의 속도를 합성하지 않는다.
- 업로드 CSV에서 기존 19·21열을 유지하면서 22열 `play_speed`를 읽고 값을 보존한다.
- 자동 배치 저장과 DBR 자동 저장은 속도 1.00이 확인된 행만 사용하며, 최근 plays 업로드에는 속도 및 결측 행도 남긴다.
- 일반 점수 후보·전송은 앱에서 차단하지 않는다. 게임이 1.00 외 속도 판을 베스트에 저장하지 않는 동작에 맡긴다(사용자 결정 2026-10-28; 베스트 불변은 실기 확인 대기).

### 0.0.155 — 2026-10-27 원격모드(`?remote`) 화면이 동작하지 않던 문제

- 오소리웹 v3 루트 승격 뒤 index 가 본체 번들을 `./assets/app-*.js` 로 불러오는데, 로컬 서버가 `/assets/*` 를 INF 자체 화면(`out/renderer`) 전용으로 떼어 404 를 돌려줘 `http://ohsorry.local/?remote` 가 HTML 만 뜨고 아무 동작도 하지 않았다.
- `out/renderer` 에 없는 `/assets/*` 는 오소리웹(serveOsr)으로 넘긴다(`http-server.ts`). INF 자체 자산은 기존대로 로컬에서 서빙.
- typecheck 통과. 실기 확인은 하지 않았다.

### 0.0.154 — 2026-10-25 0.0.153 되돌림 · 점수 무변경 업로드 차단 · 최근 플레이 R2 직접 쓰기

- 0.0.153(3분 최소 간격 복원)을 되돌렸다(98f8f58). 0.0.152 의 「기록 변경마다 즉시 판정」은 의도된 동작이다. 0.0.153 에서는 기록이 서버에 반영되지 않았다.
- 고친 것은 「점수가 안 바뀌었는데도 업로드가 나가던 것」 하나: 프로필 저장을 점수 0행 판정 뒤로 옮기고, 계정별로 직전에 성공 전송한 점수를 기억해 R2 반영 전에 같은 점수를 다시 보내지 않는다(`supabaseSync.ts`). 점수가 바뀐 업로드는 그대로 즉시 나간다.
- 최근 100판은 프로필 RPC 의 `p_plays` 대신, 결과 화면을 감지할 때마다 `PUT https://iidx.in/api/me/plays` 로 R2 `plays/{id}.json` 에 바로 쓴다(DBR·배치와 같은 Bearer 인증, 게임 인식·계정 일치 재확인, 계정별 직렬, 재시도 큐 없음). 점수 변화 없는 판(FAIL·미갱신)도 바로 반영된다. Web 의 같은 날 변경(`/api/me/plays`·getPlays 새 키 우선)이 먼저 배포돼야 한다.
- 서버 쪽 원인(같은 날 Admin `sql/39`): fast_dump 테이블 RLS 정책이 없어 완료 통지 enqueue 가 항상 거부돼, 0.0.152 부터 INF 업로드 뒤 덤프가 예약되지 않았다.
- 테스트: supabase-buffer·scoreSync·uploadDue·initialAutoUpload·play-upload·play-upload-refresh 68/68, typecheck 통과. 변이(프로필 순서 원복·성공 이력 무시·p_plays 복원) 검출. 렌더러 전체 236 중 기존 실패 9건(dbr-recent·analysis-engine 등, 0.0.152 에서도 동일)은 무관. 실기 확인은 하지 않았다.

### 0.0.152 — 2026-10-25 업로드 완료 통지가 실제로 나가게 · 기록 변경마다 업로드

- **완료 통지·DBR 자동 저장이 막혀 있던 원인** — 렌더러 CSP `connect-src` 에 `https://iidx.in` 이 없어, 점수 업로드 뒤 `iidx.in/auth/*`·`/api/dump-trigger?upload_complete=1`·`/api/me/dbr-scores` 요청이 브라우저 단에서 차단됐다(서버 로그 0건, 실패는 콘솔에만). `src/renderer/index.html` 허용 목록에 추가.
- 완료 통지 인증(`/auth/issue`·`/auth/exchange`·`/auth/session`)과 완료 POST 를 응답 본문까지 요청당 5초, 완료 단계 전체 30초로 제한(abort). 저장된 원격 토큰이 401·로그아웃·계정 불일치면 지우고 1회 재발급. 결과를 진단 로그에 `[inf-dump] stage=complete result=… reason=… elapsed_ms=…` 한 줄로 남긴다(토큰·티켓 미기록).
- 프로필 저장을 `upsert_user_upload_profile`(Admin `sql/37`)로 바꿔, 점수 변화 없이 프로필만 저장될 때 dump-user 가 3분마다 돌던 것을 없앴다. 점수가 바뀐 업로드는 완료 통지로 덤프·빠른 게시가 이어진다.
- 자동 업로드 3분 최소 간격 제거 — 기록이 바뀔 때마다 올린다(업로드 중이면 겹치지 않고 다음 변경에서). 수동 업로드 5분 쿨다운은 그대로.
- 프로필 카드 밑 「잠정 · 덤프 후 반영」과 갱신 시각 옆 별값 「계산 중/실패」 문구를 진단 로그로 옮겼다(DP★·r★·SP★ 상태가 바뀔 때 한 줄, 완료는 값 포함). 실패하면 갱신 옆에 「다시 계산」 버튼만 남는다.
- 테스트: supabase-buffer·uploadDue·play-upload·buffer-presentation 58/58, typecheck 통과. 변이(인증 타임아웃 무력화·무효 토큰 삭제 제거·프로필 RPC 원복·업로드 간격 상수) 검출 확인.

### 0.0.151 — 2026-10-25 점수 업로드 완료 통지 켬

- `supabaseSync.ts`: `FAST_DUMP_ENQUEUE_INF = true`. 모든 점수 청크가 성공하면 `https://iidx.in/api/dump-trigger?upload_complete=1` 로 완료를 알려, 서버가 세대를 발급하고 빠른 경로(Edge)가 그리드·Recent 를 먼저 게시한다. 실패해도 업로드 결과는 그대로이고 기존 느린 덤프가 폴백이다.
- 테스트: supabase-buffer 12/12(기본 ON·OFF 치환 둘 다 검사)·typecheck 통과. 상수를 false 로 되돌리면 4건 실패로 검출.

### 0.0.150 — 2026-10-24 점수 업로드 완료 통지 (기본 OFF)

- `supabaseSync.ts` `uploadProfile`: `FAST_DUMP_ENQUEUE_INF`(false) 를 켜면 모든 점수 청크가 성공한 뒤 기존 원격 Bearer(`existingRemoteBearer`)로 `https://iidx.in/api/dump-trigger?upload_complete=1` 에 완료를 알린다(`credentials:'omit'`). 5초 timeout, fetch 예외·timeout·5xx·손상 응답은 같은 UUID 로 1회 재전송, 4xx·`accepted:false` 는 재시도 없음. 실패·Bearer 없음은 로그만이고 업로드 결과는 바뀌지 않는다. 버전 bump 없음 — 다음 릴리즈에 포함, 켜는 것은 별도 릴리즈.
- 테스트: supabase-buffer 12/12·typecheck 통과. 전체 src 의 기존 실패 3건(`compute/analysis-engine`·`compute/accepted-bundle` fixture)은 이번 변경과 무관.

### 0.0.150 — 2026-10-24 업로드 필터 날짜 파싱 메모

- `supabaseSync.ts` 동기화 블록(정본 `ohsorry-data/.github/scripts/score-history.mjs`)의 `scoreHistoryDay`·`scoreHistoryInstant` 가 성공한 파싱 결과만 `Map` 에 메모한다(각 상한 32,768개, 넘으면 비움). 실패 입력은 저장하지 않아 예외는 그대로다. 업로드 동작은 변경 없음. 버전 bump 없음 — 다음 릴리즈에 포함.

### 0.0.149 — 2026-10-23 Supabase scores 버퍼화 4단계: R2 hist 기준 업로드 필터

- INF 업로드에 정본 `score-history.mjs` `filterScoreHistoryRows` 의 동기 사본을 반영했다. NULL 보충·당일 교체·버전 비교·33 늦은 업로드 유지. 빈 hist·404·조회 실패 시 전체 전송하고 업로더 별칭 미적용, 0행이어도 프로필 등 후처리 유지. 릴리즈 게시와 구버전 전환 완료를 구분한다.
- 🔴 기존 3단계 배포 안내 대신 [data-serving.md](../docs/data-serving.md)의 「4단계 결과」를 따른다. 빈 별칭표 선게시 → data(누적 OFF) → gist → Web → Admin → INF → 구 업로더 비중 확인·SQL 03 → 01 → 누적 ON·운영 읽기 전용 대조 → 다음 daily snapshot 직후 89388691 시범 삭제 순이다. compact cron 중단으로 DB 가 증가한다. 운영 배포·삭제는 대기.
- 랭킹·1위 R2 집계(R01~R10)·전 유저 삭제 확대·필터 O(n²) 최적화(3천 행 1.9초)·삭제 후 재유입 행 수 측정은 후속이다. 버전 bump 없음.

### 0.0.149 — 2026-10-22 Supabase scores 버퍼화 3단계: 일반 Recent·grid R2 전환·업로드 직후 공식값 쓰기 제거

- `supabaseSync.ts`: 일반 Recent(날짜·차트·PREV)를 R2 `hist/{ID}.json`, grid 를 R2 `user/{ID}.json` 의 `dp` 로 계산(계정별 60초 캐시). `make_recent_dates`·`make_recent_data`·`make_grid_data` RPC 읽기 제거. users 업로드는 `p_star` null·r★/SP CPI/★ 생략(공식값은 덤프가 반영), ereter★·단위·plays·원본 레이더는 유지. scores 업로드·1000행 청크 그대로.
- `App.tsx`: 계산 카드의 로컬 ★ 들에 「잠정 · 덤프 후 반영」, 업로드 진단 문구 변경. 기록기 루프·업로드 경계 불변.
- `scoreSync.ts`: 정비 계획을 R2 hist 비교 후보로(Supabase scores 조회·DELETE SQL 생성 제거, 실행기 없음).
- 검증: 테스트 80/80, typecheck·build 통과, 변이 3종 검출. 실기 미검증.

### v0.0.148 — 2026-10-22 DBR Recent 를 R2 로 전환

- DBR 모드 Recent 의 날짜·차트를 Supabase RPC(`make_recent_dates`/`make_recent_data` DBR 모드) 대신 R2 `dbr/{ID}.json` 의 `history` 로 계산한다. 계산기 `src/renderer/src/dbr-history.ts` 는 웹 `shared/dbr-history.js` 이식(11열 계약·KST·bigint ID·직전 기록).
- 곡 정보 없는 행은 SQL INNER JOIN 처럼 제외. 이력 미완료·HTTP 실패는 빈 목록이 아니라 오류로 표시, 계정 전환 중 늦은 응답은 버린다. 일반 Recent 결과에서 -10 행 제외.
- 검증: dbr-history 6/6, dbr-recent·play-upload 41/41, `npm run typecheck` 통과. 실기 미검증.
- 🔴 Supabase DBR 행 삭제 전에 이 버전이 배포돼야 한다(구버전은 DBR Recent 를 잃는다).

### v0.0.147 — 2026-10-17 SP 대표★: 곡★(β)+onlyOSR 커널 연결

- SP 대표★를 새 공용 커널(곡★ `est*` + onlyOSR nativeV3)로 계산한다. CPI 가 없는 유저·곡도 ★ 가 나오며, CPI(`cpi`/`cpiInt`)와 ★ 는 독립 필드로 전달된다.
- SP 자원 로드 순서 normTitle→onlyOSR→cpiStar→spSkillCpi→cpi.json. offline fixture SHA(onlyOSR·spSkillCpi·cpi.json) 갱신.
- 검증: compute-kernels 신규 SP 테스트 통과(남은 실패는 기존 fixture SHA drift), `npm run typecheck`·`npm run release` 통과. 실게임 미검증.

### v0.0.146 — 2026-10-17 플레이 기록 진단: 오류 행·버전 열

- 운영에서 성적은 올라오는데 plays 가 빈 배열(`[]`)인 계정이 있었다. 유저 PC 자료 없이 원인을 보려고 기록기 탈락 이유를 plays 에 남긴다.
- CSV 21열: 기존 19열 뒤에 `app_version`(INF 버전)·`game_version`(게임 빌드 datecode, 못 읽으면 빈 값). 새 파일만 21열 헤더로 만들고 기존 19열 파일은 그대로 이어 쓴다. 업로드 파서는 19/21열 헤더와 19/21열 행을 둘 다 받는다.
- 오류 행: `timestamp` 는 실제 시각, 버전 2칸은 실제 값, 나머지 18칸은 같은 음수 코드. 기록기(CSV) -1 ID 못 읽음 · -2 저장할 판 없음 · -3 메모리 읽기 실패 · -4 CSV 쓰기 실패 · -5 붙은 뒤 30초 마커 미발견 · -6 offsets 읽기 실패 · -7 offsets 필수 키 누락. 업로드(payload 만) -8 CSV 없음 · -9 헤더 불일치 · -10 유효 행 0 · -11 읽기 실패. 같은 오류는 게임 프로세스당 1회. ID 를 모르면(-1·-4 포함) diag 로그에만 남긴다.
- 업로드: `[]` 대신 오류 행 1개를 보낸다. pending 재전송도 매번 CSV 를 다시 읽는다. 게임 미인식이면 기존처럼 plays 생략.
- 기록기 ID: 자체 메모리 읽기가 실패하면 renderer 가 정상 읽은 ID 를 같은 pid 일 때만 쓴다(사용자 스캔 offset 사용자 대응).
- 기록기: 붙어 있는 동안 `offsets.txt` 의 mtime·크기가 바뀌면 떼고 다시 붙는다. 기존 500ms tick·결과 전환·1.5초 대기·detach 조건은 그대로 — 실기 재검증 필요.
- DBR·배치 자동 저장은 오류 행을 건너뛴다. 서버(SQL·덤프) 무변경, 웹 getPlays·Knowledge 는 21열·오류 행 해석 반영(ohSorryWeb).
- 검증: 전체 테스트 230개 중 실패 3건(기존 fixture SHA 3건, 작업 전과 동일)·신규 실패 0, `npm run typecheck`·`npm run build` 통과. 실게임 미검증.

### v0.0.145 — 2026-10-16 DBR 자동 저장 곡 ID 수정

- DBR 자동 저장이 게임 곡 ID(CSV `song_id`, 예 80123)를 웹 `songs.song_id`(내부 identity) 자리에 그대로 보내던 버그 — 없는 곡이면 저장 실패, 번호가 겹치면 다른 곡에 저장될 수 있었다. 배치 자동 저장과 같은 제목 매칭(정규화 제목 + INF 비트, SPL 은 legen, 후보가 정확히 1곡일 때만)으로 내부 ID 를 찾아 보내고, 못 찾거나 애매하면 그 판만 건너뛴다. 서버 무변경. 이미 잘못 저장된 기존 행 정리는 별도.
- 검증: `playLog`·`play-upload` 테스트 36/36, tsc web/node 통과.

### v0.0.144 — 2026-10-15 INF DP 배치 자동 저장

- 플레이 기록기 append 알림을 받으면 App의 별도 `onPlayAppend` 구독에서 `readPlayCsv`로 CSV 전체 이력을 읽는다. 마지막 행을 이번 판으로 판정하고, 같은 곡·난이도의 이전 완주 일반 DP 기록과 램프·BP·EX를 비교한다. 확정 완주식은 `notes > 0 && (j[0]+j[1]+j[2]) + (j[5]+j[6]+j[7]) + j[10] + j[11] === notes`이며, `judge_16`이 정확히 16개의 유한 정수가 아니면 완주가 아니다. 양손의 PGREAT+GREAT+GOOD와 양쪽 콤보 브레이크를 합쳐 notes와 비교한다. 콤보 브레이크는 BAD+놓친 POOR라 공POOR는 완주 합계에서 제외하고, BP(`miss_count`)는 공POOR를 포함한 게임 BP 값을 그대로 쓴다.
- 완주한 일반 DP에서 램프 증가·BP 감소·EX 증가 중 2개 이상 개선되면 `/api/me/chart-arrange` PUT 자동 저장 후보가 된다. 첫 기록이나 동점은 개선으로 세지 않는다. 기본 정배는 -2이며, 자동 저장은 웹에서 손으로 입력한 배치도 덮어쓴다.
- 중복 키 Set과 계정별 단순 Promise 체인, 기존 DBR 수준 인증을 재사용한다. 기록기·main·preload는 바꾸지 않았다. 빠른 연속 판의 개별 저장은 보장하지 않는다. 웹 원격 토큰(Bearer, 쿠키 없음) 비밀번호 검사 예외는 ohSorryWeb `437725d`에서 구현됐다. 운영 반영에는 웹 배포와 ohSorryAdmin `sql/32_chart_arrange_regular.sql` 운영 적용이 필요하다.
- 검증: `node --test src/main/playLog.test.mjs src/renderer/src/play-upload.test.mjs` 34/34 통과, `npm run typecheck`의 node/web tsc 통과. 기존 `spSkillCpi` fixture SHA 3건은 별도 기존 항목이며, 이번 대상 테스트의 신규 실패는 0건이다. 실기·운영 배포는 미확인이다.

### v0.0.143 — 2026-10-15 플레이 기록기·최근 100판 업로드·DBR 자동 저장

- 플레이 기록기: 결과 화면마다 메모리 값을 CSV 한 줄(19열)로 저장한다. 배틀은 CurrentSong + 판정 블록 양쪽 합으로 곡·점수를 정하고 `source` 열(playdata/currentsong)로 구분한다. 정의는 `docs/play-logger.md`.
- 저장 위치는 실제 게임 계정 폴더 `userData/users/{IIDX ID}/plays.csv` — 계정을 못 읽으면 저장하지 않는다. 예전 공용 `play-log/plays.csv` 는 그대로 둔다(이관 없음).
- 저장 직후 기존 자동 업로드 예약을 깨워 최근 100판(원본 19열 문자열)을 `upsert_user` 의 `p_plays` 로 함께 올린다. 3분 최소 간격·2초 안정 대기는 그대로.
- 게임 인식 게이트는 새 plays 전송·DBR 전송에만 건다 — 기존 수동·밀린·종료 업로드는 게임 없이도 그대로 실행되고 plays 만 빠진다.
- DBR 자동 저장: 배틀 ON + 양쪽 RANDOM + AUTO SCRATCH 판만 기존 `/api/me/dbr-scores` 에 `improvements_only` 로 보낸다. 램프는 게이지 종류·끝 게이지(`gauge_p2_w78`, 화면 대조 대기)로 정한다 — EASY·ASSIST 80↑ EASY / 60↑ ASSIST, NORMAL 80↑, HARD·EX HARD 0 초과.
- 원격 모드: `/api/me` 에 `game_recognized` 필드 추가(웹이 신규 원격 로그인 발급 전에 확인).

### v0.0.142 — 2026-10-05 PlayData 「약점 계산 중」 깜빡임 제거

- 기록이 갱신될 때마다 PlayData 툴바 아래 「약점 계산 중 · 배치 계산 중」 줄이 나타났다 사라져 아래 칸이 위아래로 흔들리던 문제 — 진행 문구를 없애고(재계산 중엔 이전 결과를 그대로 보여 준다) 상태 줄 높이를 28px 로 고정했다. 실패·N/A 문구와 다시 계산 버튼은 유지.

### v0.0.141 — 2026-10-04 약점 결과 받을 때 화면 멈춤 제거 · 계산 중 표시 정리

- 「DP★ · r★ · SP★」 상태 줄이 계산이 끝나도 남던 문제 수정 — 이제 계산 중·실패인 항목만 「갱신 N분 전」 옆에 붙고, 전부 끝나면 사라진다. 실패 시 다시 계산 버튼은 그대로.
- PlayData 약점 계산은 Worker 가 전체 벡터를 안에 보관하고 화면에는 상태(`{ entriesCount }`)만 보낸다 — 화면이 쓰지 않던 약 4MB 전송·복원이 사라짐(배치 라벨은 Worker 안의 벡터를 그대로 재사용).
- 계산 결과를 받을 때 화면 스레드가 같은 객체를 여러 번 훑던 것 정리: 캐시 크기는 Worker 가 잰 값을 쓰고(직렬화 제거), decode 뒤 전체 복제를 없앴다. Analysis 스냅샷은 로드한 JSON 원문으로 바로 Blob 을 만든다(rating·zasa 는 원문이 없어 기존대로).
- 진단: 결과 수신·채택 구간을 단계별로 기록(`compute-result-stage`·`compute-adopt-stage`, 결과 크기·전송 시각 포함).
- 포장 exe 스모크(합성 400곡, 3회 모두 PASS): 약점 결과 수신 정지 0.22~0.28초 ×2 → 화면 정지(renderer-stall) 0회. PlayData 약점 수신 0ms(21바이트), Analysis 약점 수신은 0.12초 long task 로 남음(역직렬화·검증·decode).

### v0.0.140 — 2026-10-04 Analysis 계산도 백그라운드(Worker)로 · 멈춤 구간 진단 보강

- Analysis 탭의 약점 vec(calcUserWeakness)·pattern-score vec(computePatternScoreVec) 계산을 Worker 로. renderer 가 성공 로드한 normTitle·calcWeakness 원문과 patterns·rate-ref·feature-scores·rating·zasa 의 같은 snapshot 을 Worker 에 넘겨 두 realm 이 다른 자료를 쓰지 않게 했다. 두 작업은 서로 기다리지 않고 독립 실행. DOM 출력(analysisRender)은 화면 스레드에 그대로.
- feature score 업로드는 renderer 가 계속 하되, 결과 채택 시·발송 직전·응답 후에 계정/epoch·입력 revision·모델/자료 stamp 를 다시 검증하고 대상 ID 를 고정한다. 중복 판정은 NOTES 소수 2자리 대신 pattern-score 전체 digest + 자료 stamp + 갱신 주기 intent 기준, 실패는 재시도 가능. 원격 브라우저 모드는 계속 업로드하지 않는다.
- 게임이 꺼져 있어도(저장된 계정만 볼 때) Analysis 계산이 돈다 — 계산 조건에 게임 프로필을 넣지 않는다(업로드는 기존처럼 소유자 일치 시에만).
- 진단: 화면 정지(renderer-stall) 때 직전 1초의 PERF 와 겹친 long task 를 `renderer-stall-context` 로 함께 기록. 100ms 이상 long task 는 초당 1줄로 제한해 따로 기록. Analysis 진입·로드·snapshot·DOM·percentile 구간 PERF 추가.
- 패리티: 고정 fixture 로 기존 동기 경로와 약점 `__entries`·모든 축, pattern-score 모든 축 exact equality(Worker 1~4개). 포장 exe 스모크(합성 400곡, ANALYSIS 탭 실제 클릭·업로드 RPC stub): 두 계산 Worker status=ok(약점 0.57초·pattern-score 0.03초). 남은 화면 정지 0.23초는 약점 결과를 받아 채택하는 구간(결과 메시지 역직렬화 추정)으로 좁혀짐 — 다음 단계.

### v0.0.139 — 2026-10-04 추천 계산도 백그라운드(Worker)로

- 추천 context(createRecCtx)·EC/HC/EXH·약점·연습·사다리·성장 추천과 카드 태그/해시태그 계산을 Worker 로. context 는 계정/epoch 별 affinity Worker 하나에서 직렬 실행(setLayoutMode 명시), 리롤 토큰별 결과·후보 풀 캐시, 자료 polling 은 리롤을 올리지 않는다(drop+refill 유지). 원격 bridge(meta/clear/practice/ladder/growth/targets)는 비동기 facade 로 같은 payload 계약.
- 같은 내용의 자료가 다시 도착하면(URL/객체만 다름) 내용 digest 로 기존 context 를 재사용. 실제 패턴·필터가 바뀌면 새로 만든다.
- 패리티: 고정 RNG 로 기존 동기 경로와 picked/pool·tags·손배치·bridge payload deep-equal. 포장 exe 스모크(합성 400곡): recCtx 0.55~0.59초·추천 쿼리 0.03~0.28초 모두 Worker status=ok, 시작 직후 화면 정지 6회 → 1회(0.25초).

### v0.0.138 — 2026-10-04 무거운 계산을 백그라운드(Worker)로 · 멈춤 진단 기록

- **별값 DP★·r★·SP★ 와 PlayData 약점 벡터·배치 라벨 계산을 module Web Worker 풀로**(코어 수 −1, 최대 4). 계산 중에도 화면이 멈추지 않고, 같은 계정이면 이전 값을 「계산 중」 표시와 함께 유지, 계정이 바뀌면 즉시 제거. 같은 입력은 결과 캐시로 재계산하지 않는다. Worker 결과는 요청 ID·계정/epoch·입력 revision 이 모두 현재일 때만 채택(오래된 응답은 화면·하한·업로드에 영향 없음).
- 업로드는 같은 입력 기준으로 확정된 별값 묶음만 올린다. 첫 자동 업로드 지연·3분 간격·수동/종료/재전송 경로는 그대로.
- 진단: main 이벤트 루프 지연·세션 폴링 소요·화면 정지 구간·GPU 가속 상태/GPU 프로세스 종료·PID/Reflux 단계 변화를 diag 에 기록(임계 초과·상태 변화 때만).
- 실행 직후 멈춤의 진짜 원인은 런타임으로 받는 calcWeakness·recommend 모듈의 곡명 전수 스캔(10-03 게시)이었다 — 2026-10-04 R2/gist 핫픽스로 해소(앱 버전 무관). 관리자 권한 문제로 보였던 감지 실패도 이 멈춤이었다(관리자 권한 검사는 넣었다가 되돌림).
- 포장 exe 스모크: 격리 userData·합성 400곡에서 DP·r·SP·약점 Worker 계산 status=ok(각 1초 미만). 추천 context·Analysis 는 아직 화면 스레드 — 다음 단계.

### v0.0.137 — 2026-10-03 항상 관리자 권한으로 실행 (🔴 철회 — 실행되지 않아 릴리스 내림, 다음 버전에서 되돌림)

- Windows 실행 파일 매니페스트에 `requestedExecutionLevel: requireAdministrator`(electron-builder `build.win`). 게임(bm2dx.exe)이 관리자 권한으로 뜨는 환경에서 일반 권한 앱이 프로세스를 감지·읽지 못하던 문제 — 사용자 INF PC 에서 관리자 실행으로만 감지되는 것을 확인. 켤 때마다 UAC 창이 뜬다.

### v0.0.136 — 2026-10-03 게임을 켜면 앱이 멈추던 문제(v0.0.133~135)

- **원인(v0.0.133 회귀)** — 계정 소유권 수정(`089e472`) 뒤로, 게임을 켜면 같은 계정이어도 epoch 가 올라가 DP 별값 하한이 지워지고 OSR 입력이 새 배열이 되어, 같은 기록으로 DP★ 추론(`inferEreter`)을 2~3번 다시 돌렸다. 계산은 화면 스레드에서 동기로 돌아 그동안 앱이 멈췄다.
- 같은 계정·같은 rows 면 하한을 새 epoch 로 이관하고, 누적 OSR 내용이 같으면 이전 입력을 재사용하며, DP★·r★ 결과는 다시 계산하지 않고 소유 scope 만 새 epoch 로 재태깅한다(`scopedCalculation.ts`). 계정이 바뀌거나 소유권이 어긋나면 이전처럼 초기화 — v0.0.133 계정 혼합 방지는 그대로.
- v0.0.134 에서 실행 직후 첫 스냅샷에 바로 돌던 첫 자동 업로드를, 이번 기동의 별값(DP·r·SP) 계산이 현재 기록 기준으로 끝난 뒤 2초 안정 대기 후로 미뤘다. 대기 중 계정·세션·기록이 바뀌면 다시 판정. 그 뒤로는 기존대로 마지막 성공 후 3분 간격. 수동·종료·재전송 업로드는 그대로.
- 계측: DP★·r★·SP★·분석 약점·추천 context 계산의 시작·끝·소요 시간과 rows commit·scope 무효화·하한 갱신을 diag 로그에 `PERF` 줄로 남긴다(계정 ID 는 별칭). 계산 횟수는 바꾸지 않는다.
- 무거운 계산 자체(약점·패턴 벡터 등)는 아직 화면 스레드에서 돈다 — Worker·캐시·멀티코어 이전은 다음 단계.

### v0.0.135 — 2026-10-03 분석 피처 점수 업로드에 HANDS 전송

- `Analysis.tsx` `upsertFeatureScore` 에 `p_os_hands` 추가 — HANDS(DP 11번째 대표 피처)가 업로드로 갱신되지 않던 문제.

### 2026-10-03 — 문서를 현행 코드에 맞춤 (앱 변경 없음, 버전 무관)

- README·docs(README·architecture·data-flow·memory-reading·sp·ipc-reference) 갱신 — Reflux 는 OhSorry-DP fork 설치·갱신, 계정 스냅샷 TSV 흐름, 자동 업로드는 타이머 없이 계정별 마지막 성공 시각 비교(3분), 업로드 청크, SP 1~12, 빌드 매칭 offset, v3 원격 경로, IPC 채널·반환형.

### v0.0.134 — 2026-10-03 자동 업로드가 계속 안 되던 문제 · 타이머 제거(기록 변경마다 3분 간격)

- **자동 업로드가 오래 멈춰 있던 원인** — 첫 업로드 타이머(3분 뒤 1회 + 10분 주기)를 거는 effect 가 「스냅샷 획득」을 ref 로만 봐서, 스냅샷이 들어와도 effect 가 다시 돌지 않았다. 앱을 먼저 켜고 게임을 켜는 흔한 순서에서는 rows 길이가 그대로라 끝내 타이머가 안 걸렸고, TSV 변경 업로드도 「첫 업로드 전에는 건너뜀」이라 수동 업로드 전까지 하나도 안 올라갔다.
- 타이머를 없앴다. 업로드에 성공하면 계정별로 시스템 시각을 저장(`localStorage` `infohsorry.lastUploadAt.<IIDX ID>`)하고, TSV 스냅샷을 얻을 때마다(= 기록이 바뀔 때마다) 「지금 − 마지막 업로드 ≥ 3분」이면 올린다 — 10분 주기를 기다리지 않는다(v0.0.125 변경 업로드와 같은 간격). 기록이 없으면 바로 올리고, 시스템 시계가 뒤로 가 있어도 막히지 않는다(`src/renderer/src/uploadDue.ts`).
- 별값 계산 데이터(onlyOSR·rating·ereter)가 로드되기 전이면 자동 업로드를 보류한다 — 시각을 찍지 않으므로 다음 스냅샷에서 다시 판정한다. 게임/앱 종료 시 마지막 업로드와 수동 업로드는 그대로.

### v0.0.133 — 2026-10-03 계정 전환 시 프로필·별값 혼합 수정 · 원격 Recent 실시간 · 곡명 정규화 v0.0.7

- `src/shared/normTitle.js` 를 마스터 v0.0.7 로 — 34 신곡 표기 별칭 3건(NOMAD (feat. らっぷびと) · Shogun's Last Dawn ft. · 月下散刄) 추가. 빠져 있으면 그 곡들이 기존 곡과 매칭되지 않아 중복 곡이 생길 수 있다.
- **계정 A·B 를 오가면 DJ NAME·레이더·단위·별값이 다른 계정 것과 섞이던 문제** — 계정별 프로필 세트를 TSV 스냅샷과 함께 저장하고, 업로드·표시는 그 세트에서 꺼낸다.
  - 계정 폴더 `meta.json` 에 단위(spRank/dpRank)·레이더(sp/dp)·`profileCapturedAt` 을 더한다. 스냅샷 시 메모리 ID 가 그 계정과 일치할 때만 갱신하고 아니면 이전 값을 유지한다. 별값은 저장하지 않고 그 계정 TSV 에서 다시 계산한다.
  - 업로드 프로필은 모든 경로(주기·수동·게임 종료 후 수동·계정 전환·종료)에서 대상 계정 meta 세트로 정한다. 종전엔 게임을 끈 수동 업로드가 djName 만 meta 에서, 레이더·단위는 현재 메모리 값에서 가져왔다.
  - DP★ 래칫 하한(`starFloor`)이 계정 전환 때 초기화되지 않아 **A 의 높은 ★ 이 B 계산·업로드에 하한으로 들어가던 버그**를 고쳤다. rows·★/r★ 하한·공개 별값 시드·OSR 누적을 계정/epoch 단위로 소유하고, 늦게 도착한 다른 계정 응답은 버린다.
  - 프로필 카드는 선택한 계정의 세트를 보여준다(같은 계정이 게임 중이면 메모리 값 우선). 레이더 출처에 「계정 TSV 스냅샷」 추가.
- **원격 모드 Recent 실시간화(INF 쪽)** — `/api/me/v3profile` 응답에 `remote_recent` 를 더한다: CDN 프로필 대비 로컬이 더 좋은(lamp 또는 EX) 채보를 오늘(KST) 날짜 hist 행 `[song_id,diff,lamp,ex,0,date,date_kst,play_style,bp,note_count]` 으로 합성하고, CDN 덤프 시각 `_v` 를 `cdn_revision` 으로 싣는다(`src/main/remoteRecent.ts`). 웹 v3 가 이걸 Recent 에 붙이고 `_v` 변경 시 hist 를 다시 받는다 — 웹 배포가 같이 필요하다.
  - CDN user 프로필 캐시를 10분 → 60초로 줄였다(성공·404·실패 backoff 동일, 엣지 캐시 URL 그대로). 통신 실패 때는 마지막 성공값으로 버티되 상태는 `error` 로 보고한다. CDN 주인이 요청 ID 와 다르면 합성행을 비운다.

### v0.0.132 — 2026-09-29 기록이 많은 유저의 점수 업로드 실패 · 원격 화면 DP 10 이하 갱신

- 점수 업로드를 1,000행씩 나눠 보낸다(크롤러와 같은 크기). 전부를 한 번에 보내던 탓에 기록이 많은 유저(v0.0.131 부터 SP 1~9 가 더해져 행이 늘었다)는 DB 시간 제한에 걸려 **점수가 통째로 안 들어갔다** — 유저 정보만 갱신되고 기록·Recent 는 그대로였다. 실패하면 몇 번째 묶음인지 오류에 남긴다.
- 원격 화면(`?remote` v1·v3)에 보내는 DP 기록에 레벨 10 이하를 싣는다 — 종전엔 레벨 11·12 만 실어서 원격에서 DP 10 이하가 옛 값에 머물렀다. 10 이하 점수가 바뀌어도 원격으로 다시 보낸다.

### v0.0.131 — 2026-09-28 SP 성적 업로드를 레벨 1~12 전부로

- Supabase 업로드에서 SP 를 레벨 10~12 만 남기던 필터를 1~12 로 넓혔다(BEGINNER 는 제외). 원격용 JSON 은 원래 전 레벨이었다.

### v0.0.130 — 2026-09-26 v3 접속 이름을 `ohsorry-v3.local` 로 (한 단계 이름)

- `http://v3.ohsorry.local` 이 Windows 등에서 안 열리던 문제 — 두 단계 `.local` 이름은 OS 리졸버가 mDNS 로 묻지 않는다. 서버는 정상이었다.
- 이제 **`http://ohsorry-v3.local`** 로 접속한다(`ohsorry.local` 이 되는 기기면 똑같이 된다). mDNS 가 이 이름에도 같은 LAN IP 로 응답한다.
- 기존 `v3.ohsorry.local` 도 계속 응답·서빙한다 — 되던 기기는 그대로.

### v0.0.129 — 2026-09-26 원격 v3 셸용 본인 프로필 API `GET /api/me/v3profile`

- 오소리웹 v3 셸이 원격모드에서 본인 프로필을 실시간으로 받을 수 있게, `/api/me` 스냅샷을 CDN `user/{id}.json` 과 **같은 모양**으로 합성해 준다(`src/main/v3Profile.ts`).
- CDN 프로필(서버 계산값 radars·persona·osPattern·reachNps·Recent 등)은 그대로 두고, `user` 별값 필드와 INF 행(`played_version` 0)의 lamp·EX·BP 만 로컬 값으로 덮는다. AC·DBR 행은 건드리지 않는다.
- 곡 ID 는 CDN `songs.json` + 공용 `norm`(normTitle 마스터 사본) + 업로드 경로와 같은 `pickSongId` 규칙(동명이면 INF 판)으로 찾는다.
  실데이터 왕복(INF 유저 1명, DP 1773행 · SP 584행)에서 전부 같은 song_id 로 교체됨을 확인했다.
- CDN 프로필은 10분, songs 는 1시간 캐시. 실패는 캐시하지 않고 직전 성공본으로 버틴다. 미존재 유저는 빈 골격에 INF 행만 채운다.

### v0.0.128 — 2026-09-26 원격 서버에 `v3.ohsorry.local` 추가 (오소리웹 v3 셸)

- `http://v3.ohsorry.local` 로 접속하면 오소리웹 v3 셸(`https://v3.iidx.in`)을 서빙한다. `ohsorry.local`·IP 접속은 기존 v1 그대로.
- Host 헤더가 `v3.` 로 시작하는지로 가른다. 오프라인 캐시는 `osr-cache/v3` 로 분리해 v1 파일과 섞이지 않는다.
- mDNS 가 `v3.ohsorry.local` 질의에도 같은 LAN IP 로 응답한다.
- 🔴 **v3 는 원격모드를 아직 지원하지 않는다** — 본인 카드가 `/api/me` 실시간이 아니라 CDN 데이터이고,
  로그인·`/api/me/*` POST 는 프록시가 정적 GET 만 받아오므로 동작하지 않는다.
- ⚠️ 점이 두 개인 `.local` 이름은 일부 안드로이드에서 풀리지 않을 수 있다.

### v0.0.127 — 2026-09-25 점수 정리 콘솔 명령어 `syncScores()`

계정 전환 버그로 다른 계정 기록이 섞여 올라간 서버 행을 찾아 **삭제용 SQL 을 만들어 주는** 개발자 콘솔 명령어.
계정 폴더의 `tracker.tsv` 를 정본으로 삼고, 서버 `scores` 는 **읽기만** 한다. 삭제는 사람이 SQL 을 Supabase SQL Editor 에서 실행한다.

- 사용법: DevTools 콘솔에서 `await syncScores()`(선택 계정) 또는 `await syncScores('C…')`. SQL 은 클립보드에 복사를 시도한다.
- 삭제 대상 셋: `ac-on-inf`(INF 계정에 `played_version > 0`) · `noplay-but-db`(tsv 는 NO PLAY 인데 서버 행 존재) ·
  `exceeds-tsv`(서버 행의 점수 **또는** 램프가 tsv 초과 — 그 `score_id` 만).
- 🔴 **tsv 에 행 자체가 없는 차트는 지우지 않는다** — 미해금/읽기 실패와 구별할 수 없다.
- 🔴 **`played_version = -10`(DBR 배틀)은 비교·삭제에서 제외한다** — INF 계정에 정상적으로 존재하는 기록이다.
- `exceeds-tsv` 근거: tsv 의 점수와 램프는 게임이 기억하는 **역대 최고값**이라, 과거 날짜 행이 이를 넘을 수 없다.
  ⇒ 날짜로 따로 가를 필요 없이 초과 행만 지우면 정상 과거 이력은 남는다.
- 왜 삭제가 필요한가: `upsert_scores` 가 best-only 라 정상 기록을 다시 올려도 잘못 올라간 높은 값이 내려가지 않는다.
- 안전장치: 서버 조회가 한 페이지라도 실패하면 중단 · tsv 가 비었거나 플레이 기록 0 이면 중단 ·
  tsv 판정 삭제분이 INF 행의 30%(`MAX_DELETE_RATIO`)를 넘으면 SQL 을 만들지 않고 경고(`{ force: true }` 로 우회) ·
  SQL 에 `iidx_id` 조건을 같이 걸어 잘못 붙여넣어도 다른 계정 행은 지워지지 않는다.
- 🔴 **섞인 tsv 를 정본으로 돌리면 섞인 기록이 정상으로 판정된다.** 섞인 계정 폴더를 지우고 게임으로 tsv 를 새로 만든 뒤 실행할 것.
- 삭제 후에는 게임을 끈 상태에서 수동 업로드로 정상 기록을 다시 올린다. 별값(★)은 단조 래칫이라 이 정리로 내려가지 않는다.
- anon key 에는 DELETE 권한이 없고, 삭제 RPC 를 anon 에 열면 공개된 키로 누구나 남의 기록을 지울 수 있어 SQL 생성까지만 한다.

### v0.0.126 — 2026-09-23 계정 전환 시 기록이 섞이던 버그 수정 (ID 축 가드 복원)

A 계정으로 플레이하다 게임을 끄고 **바로** B 계정으로 켜면 A 기록과 B 기록이 한 파일로 섞여
앱과 웹 양쪽에 잘못 표시되던 문제를 고쳤다.

🔴 **근본 원인은 `0.0.71`(`fa36c73`)에서 이미 고쳤던 버그의 회귀다.** `0.0.116`(`68303f7`) 계정격리
통합에서 `doReset` / `lastValidIidxIdRef` / `prevIidxIdRef` 가 제거되고 `clearLiveSessionState()` 로
대체되면서 **트리거 축이 「IIDX ID 전환」에서 「session pid/generation」으로 바뀌었고**, 그 과정에서
`setRows([])` 와 Reflux `tracker.tsv` 정리가 통째로 빠졌다.

**섞이는 경로**: A→B 고속 전환 → `clearLiveSessionState` 는 돌지만 rows·tracker.tsv 는 무방비 →
`onSessionEnd` 가 `requestFinalUpload()`(최대 30초)를 먼저 기다리느라 `hardStop()` 이 밀림 →
그동안 Reflux 가 살아서 새 프로세스에 재부착(2초 폴링으로 `bm2dx` 재탐색) →
`File.WriteAllText` 전체 덮어쓰기라 내부 스코어맵의 A 가 남은 채 B 를 읽어 **A+B 혼합본**이 쓰임 →
B 신원으로 스냅샷 요청 시 generation·pid 검증이 **전부 통과**해 `users/{B}/tracker.tsv` 에 혼합본 저장.

- **ID 축 전환 감지 복원** — `lastValidIidxIdRef` 앵커. 게임 재시작 시 시퀀스가 `A→null→B` 가 되므로
  직전 tick 이 아니라 **마지막 유효 ID** 와 비교해야 `A→B` 를 놓치지 않는다.
  🔴 **읽기 실패(null)는 전환 트리거로 쓰지 않는다** — 조회 실패를 「값 없음」으로 만드는 fail-open 금지.
- **전환 시 정리 순서** — ① 이전 계정 스냅샷 **선업로드**(뒤로 미루면 A 의 마지막 기록이 유실된다)
  ② `rows`·`tsvMtime`·`lastLoadedMtime` 리셋 ③ `clearLiveSessionState()` ④ **Reflux 재시작**.
  🔴 계정 폴더 `users/{IIDX_ID}/` 는 **건드리지 않는다**.
- **`reflux:restart` IPC 신설** — `sessionOpChain` 에 태워 `onSessionStart` 와 경합하지 않게 직렬화.
  🔴 `clearTsv` 로 파일만 비우는 것은 무의미하다 — Reflux 가 2초 뒤 폴링에서 A+B 를 다시 쓴다.
  프로세스를 죽이고 `tracker.db`/`sessions` 까지 지우는 `hardStop` + `startAll` 이라야 내부 상태가 초기화된다.
- **final upload abort** — 새 세션 `start` 감지 시 진행 중인 `requestFinalUpload()` 를 즉시 끊는다.
  없으면 위 재시작이 최대 30초 뒤로 밀린다. `onSessionEnd` 의 문장 순서 자체는 그대로 둔다.
- **계정 전환 후 20초 스냅샷 차단**(`ID_SWITCH_SNAPSHOT_BLOCK_MS`) — Reflux 재기동 직후 `tracker.tsv` 는
  부분적으로만 쓰여 있고, `snapshotTsv` 는 크기 0 만 거부하므로 그대로 통과해 계정 폴더의 **기존 전체
  기록을 부분 데이터로 덮어쓴다**. 🔴 차단 시각은 재기동이 **끝난 시점부터** 다시 센다 —
  `hardStop`+`startAll` 자체가 차단 시간에 육박하면 미리 건 차단이 이미 만료된다.
  🔴 `stage === 'ready'` 게이트는 쓸 수 없다 — `setState({stage:'ready'})` 와 `emit('tsvChanged')` 가
  **같은 tick 에 동시 발생**한다.
- **스냅샷 행 수 sanity 가드**(`MIN_ROW_RATIO = 0.5`) — 새 스냅샷이 기존 계정 파일의 절반 미만이면 거부.
  🔴 고정 행수 assert 는 신곡에 죽은 전례가 있어 **비율 기준**으로 잡았다. 기존 파일이 없으면(첫 플레이)
  건너뛰고, 검사 자체가 실패하면 통과시킨다.
- **`loadViewerAccount` 실패 시 rows 비우기** — `readTsv` 가 실패하면 이전 계정 rows 가 화면에 그대로
  남아 있었다(B 계정 첫 플레이라 폴더가 아직 없는 경우).

⚠️ 실기 검증은 이번에도 하지 못했다(typecheck 만 통과). 이 프로젝트의 상시 리스크다.

### AAA 목표곡 밴드 재유도 (2026-09-23)

웹 정본(`ohSorryWeb`)의 AAA 목표 밴드 변경을 `emodeTargets.ts` 에 1:1 반영했다.
`lo` 를 열고(`null`) `hi` 를 `AAA_TARGET_HI`(0.25)로 낮췄으며, AAA 만 「적정 난이도 근접순」으로 정렬한다.

- 🔴 **`lo: null` 과 `sortTarget` 은 세트다** — 정렬을 종전(`targetStar` 오름차순)으로 되돌리면
  목록이 「안 친 쉬운 곡」으로 덮인다. 둘 중 하나만 옮기지 말 것.
- ⚠️ 두 상수는 **현행 자에서 직접 잰 값이라 `×S` 를 곱하지 않는다**(`maxm` 예외와 같은 취급).
- 미플레이(`rate == null`)는 **종전대로 제외**한다 — 2026-08-29 사용자 확정.
- `a`·`aa`·`maxm` 은 무변경. 파일 상단 주의문대로 **웹 정본과 상수를 1:1 로 유지**해야 한다.

### 코치 브리지에 `nps`·`peakNps` 노출 (2026-09-21)

추천 행 슬림(`useRecommendBridge.ts` `slimRow`)에 곡 밀도 두 값을 실었다.
`nps` = 곡 전체 평균 초당 노트 수(스크래치 제외), `peakNps` = 2초 창 최대 밀도.

- 엔진이 최종 행에 붙이는 `r._nps` 에서 읽고 **없으면 필드를 생략**한다.
- 값 공급은 이미 끝나 있다 — `data.iidx.in` 의 `lib/recommend.js`(엔진)와
  `data/patterns-dp-*.json`(차트별 `nps`) 양쪽이 배포됐다. **INF 는 재시작하면 새 엔진을 받는다.**
- ⚠️ INF 쪽 코치 지침은 웹 커스텀 GPT 와 **별도 파일**이다(`tools/openwebui/system-prompt.md`).
  NPS 해석 규칙을 쓰려면 그 파일도 따로 갱신해야 한다 — 이번에는 건드리지 않았다.

### v0.0.125 — 2026-09-18 TSV 변경 디바운스 업로드

곡을 클리어해도 Supabase 업로드는 10분 고정 틱뿐이라, 남이 웹에서 그 유저를 볼 때 최대 11~12분 늦게 반영됐다. 본인 화면은 원격모드 SSE 직결이라 이 지연을 겪지 않아 드러나지 않던 문제다. 조사 결과 dump-user Actions(20~26초)·data.iidx.in 엣지 캐시(60초)·ETag 조건부 요청은 모두 정상 동작이었고, 전체 지연의 약 90%가 이 업로드 틱이었다.

- `tracker.tsv` 가 바뀐 뒤 45초 동안 추가 변경이 없으면 Supabase 업로드를 트리거합니다. 최악 지연이 약 11분에서 약 4.5분으로 줄어듭니다.
- 마지막으로 **성공한** 업로드에서 3분이 지나지 않았으면 그 시점까지 미뤘다가 올립니다 — 연속 플레이 중 업로드가 촘촘히 쏘아지는 것을 막는 쿨다운입니다.
- 첫 업로드 전에는 이 경로가 동작하지 않습니다. 초기 업로드는 종전대로 감지 후 3분 스케줄(`INITIAL_UPLOAD_DELAY_MS`)이 담당하고, 디바운스는 그 뒤부터 동작합니다.
- 기존 10분 주기(`STAR_REFRESH_INTERVAL_MS`)는 TSV 변경 이벤트를 놓치는 경우의 fail-safe 로 유지합니다. 종료 시 마지막 1회 업로드·수동 업로드 버튼(5분 쿨다운)·원격모드 SSE 실시간 푸시는 변경하지 않았습니다.
- 스냅샷 캡처용 400ms 디바운스(`tsvChangedDebounceRef`)와는 별개 타이머라, 화면 반영과 원격 카드 갱신은 종전처럼 플레이 즉시입니다.
- 문서 동기화 — `docs/data-flow.md` · `docs/architecture.md` · `docs/README.md` · `docs/sp.md` 의 업로드 타이밍 표기 갱신.

### v0.0.124 — 2026-09-17 진단 로그 파일 저장

`스냅샷 보류` 같은 진단 로그가 화면 로그 패널의 30줄 링버퍼에만 남아 앱을 끄면 사라졌다. 같은 증상으로 v0.0.120~123 을 네 번 릴리즈하는 동안 실패 사유를 한 번도 확보하지 못한 원인이 이것이다. 동작을 바꾸는 수정은 하지 않았고, 진단 근거를 남기는 것만 추가했다.

- 진단 로그를 `%APPDATA%/ohSorryScoreINF/logs/diag.log` 에 시각과 함께 기록합니다. 2MB 를 넘으면 `diag.prev.log` 로 1회 회전합니다.
- Reflux 로그 패널 하단에 로그 파일 경로를 표시합니다.
- 파일 기록 실패는 앱 동작에 영향을 주지 않습니다.

### v0.0.123 — 2026-09-13 스냅샷 보류 사유 표시 및 세션별 재시도

- `스냅샷 보류` 진단 로그에 게임 프로세스·메모리 읽기 오류·IIDX ID 상태와 세션 정보를 표시하고, 같은 문구의 반복 로그를 억제합니다.
- 옛 세션의 스냅샷이 남아 있어도 현재 세션 generation이 다르면 스냅샷 확보 재시도를 수행합니다. 업로드 신원 검증 조건은 변경하지 않았습니다.

### v0.0.122 — 2026-09-12 스냅샷 provenance 재시도 안전망

"스냅샷 보류" 로그가 뜨면서 자동 업로드만 안 된다(화면에는 DJ NAME/IIDX ID 가 LIVE 로 정상 표시, 게임 OFF 수동 업로드는 성공)는 제보 조사 중 발견 — **일시적인 메모리 읽기 실패가 세션 전체의 자동 업로드를 잠그는 구조**였다. `tsvChanged` 핸들러가 `readIidxIdFresh()` 실패 시 `return` 해 `lastSnapshotRef` 가 null 로 남고, 그러면 `uploadIdentityOk()` 는 `no-snapshot-provenance` 로 전부 막고 스케줄 무장 effect 자체도 `return` 한다. 계정 스냅샷 도입(v0.0.116) 전에는 이 승격이 없어 실패한 1회만 건너뛰고 다음 주기가 메웠다. 이번 변경은 **업로드 조건을 푸는 게 아니라 실패했을 때 다시 시도하게** 하는 것이다 — `uploadIdentityOk()` 는 변경하지 않았다.

- TSV 변경 시점의 메모리 IIDX ID 재확인이 일시 실패해도, 게임 실행 중이고 표시 기록이 있을 때 15초 간격으로 스냅샷 확보를 재시도합니다. 매 시도는 폴링 상태가 아닌 새 메모리 읽기로 신원을 다시 검증합니다.
- 4회 연속 실패 시 원인을 Reflux 로그에 한 번 표시하고, 재시도로 확보되면 완료 로그를 남깁니다.

### v0.0.121 — 2026-09-12 업로드 주기 15분 → 10분 + 수동 업로드 버튼

- `STAR_REFRESH_INTERVAL_MS` 를 15분 → 10분으로 단축 ([src/renderer/src/App.tsx](src/renderer/src/App.tsx)). 첫 업로드 지연(`INITIAL_UPLOAD_DELAY_MS` 3분)과 종료 시 마지막 1회 업로드는 변경 없음.
- 문서 동기화 — `docs/data-flow.md` · `docs/architecture.md` · `docs/README.md` · `docs/sp.md` 의 주기 표기 갱신.
- 탭 바에 5분 쿨다운의 수동 업로드 버튼을 추가. 성공한 업로드 뒤에만 다시 잠기며, 업로드 중에는 진행 상태를 표시.
- 게임 OFF 상태에서도 선택한 계정의 저장 TSV와 계정 메타(DJ NAME)를 같은 IIDX ID로 수동 업로드할 수 있게 했다. 선택 계정·메타·표시 기록이 모두 있을 때만 허용한다.

### v0.0.120 — 2026-09-12 주기 업로드 skip/실패를 Reflux 로그 패널에 표시

15분 주기 자동 업로드가 "에러 없이 조용히 안 됨" 제보 조사 중 발견 — `tryUpload()` 의 identity 게이트(`uploadIdentityOk`)가 실패해도 콘솔/화면 어디에도 로그를 남기지 않아, 매 주기 조용히 skip 되고 있어도 사용자가 알 방법이 없었다.

- `tryUpload` 게이트 실패(`no-snapshot-provenance`/`generation-advanced`/`game-off`/`live-id-mismatch`/`fresh-id-mismatch`/`snapshot-guard`)와 실제 서버 전송 실패(`http-failure`/`pending-clear-failed`) 를 Reflux 로그 패널에 `업로드 건너뜀: ...` / `업로드 실패: ...` 로 노출
- 콘솔에도 `[upload] skip trigger=... reason=...` 로 남도록 보강
- 🔴 실기 검증 없이 릴리즈. typecheck 만 통과.

### v0.0.119 — 2026-09-12 스냅샷 거부 로그 오탐 정리 (기능은 v0.0.118 부터 정상 동작)

v0.0.118 로 정수/float mtime 불일치는 고쳤지만, "스냅샷은 성공해 tsv 는 정상 로드되는데 거부 로그만 간헐적으로 계속 쌓인다"는 제보가 이어졌다. Reflux(D:\work\Reflux, 별도 리포)가 곡선택 화면에 머무는 동안 내용 변화가 없어도 2초 폴링마다 `tracker.tsv` 를 통째로 재작성하는데(`Program.cs` 메인루프 → `Tracker.cs SaveTrackerData` → `File.WriteAllText`), `account.snapshot()` 승인 로직이 renderer 가 수백ms~1초 전에 관측한 `expect.mtime/size` 와 main 이 지금 막 stat 한 값을 정확히 일치시켜야 통과시키는 하드 게이트였던 게 원인 — 정상적인 재작성마저 "변경됨"으로 오탐 거부했다.

- `AccountSnapshotRequest.expect` 에서 `mtime`/`size` 를 제거. identity 검증(`generation`/`pid`, 폴링 캐시 + 라이브 `findProcessId` 이중 확인)은 그대로 유지.
- 진짜 half-write(복사 도중 파일이 바뀌는 경우) 가드는 `snapshotTsv()` 내부에서 **복사 시작 직전 stat**과 **복사 직후 stat**을 서로 비교하는 방식으로 대체 — renderer 의 과거 관측값과 비교하지 않는다.
- 🔴 실기 검증 없이 릴리즈. typecheck/build 만 통과.

### v0.0.118 — 2026-09-12 🔴 계정 스냅샷이 전원에게 항상 실패하던 치명적 버그 수정

v0.0.116(계정별 TSV 격리) 배포 이후 v0.0.117 에서 추가한 진단 로그로 사용자 제보를 확인한 결과, **계정 스냅샷이 간헐적이 아니라 매번 100% `source-changed` 로 거부**되고 있었다 — 즉 이 기능이 배포 시점부터 사실상 전원에게 작동 불가능한 상태였다.

- **원인**: `src/main/reflux.ts` 의 `watchTsv()` 가 tracker.tsv 변경 시각을 `st.mtime.getTime()`(정수 밀리초)으로 캡처해 `tsvChanged` 이벤트에 실어 보냈는데, `src/main/accountTsvStore.ts` 의 `snapshotTsv()` 는 승인 직전 새로 뜬 `fsp.stat().mtimeMs`(NTFS 100ns 단위라 소수점 있는 float)와 이를 직접 비교했다. 정수와 소수를 비교하니 파일이 전혀 안 바뀌어도 항상 다르게 나와 매번 거부됐다.
- **수정**: `watchTsv()` 도 `st.mtimeMs` 를 그대로 사용하도록 통일. 다른 소비처(`account:readTsv`, 화면 표시용 `tsvMtime`)는 이미 전부 `mtimeMs` 를 쓰고 있어 이 한 곳만 어긋나 있었다.
- v0.0.117 에서 추가한 "스냅샷 거부: tracker.tsv 가 쓰는 도중이라 건너뜀" 진단 로그가 이 버그를 정확히 가리켜 원인 확정에 결정적이었다.
- 🔴 실기 검증 없이 릴리즈. 이번에도 typecheck/build 만 통과.

### v0.0.117 — 2026-09-12 TSV 인식 실패 진단 로그

v0.0.116(계정별 TSV 격리) 배포 후 일부 사용자가 "기록을 못 읽는다"고 제보했는데, 파이프라인 어느 단계에서 막혔는지 알 방법이 없었다. 4개 실패 지점을 화면의 기존 "Reflux 로그" 패널에서 바로 확인할 수 있게 진단 로그를 추가했다.

- **DJ NAME / IIDX ID 메모리 read 실패** — 게임은 켜져 있는데 이 필드만 못 읽으면 진단 로그(같은 오류 반복 억제, 5초 폴링 스팸 방지).
- **Reflux 가 tracker.tsv 를 못 만드는 경우** — Reflux spawn 후 45초 안에 tracker.tsv 가 감지되지 않으면 "INFINITAS 후킹 확인 필요" 경고.
- **tracker.tsv 는 생기는데 계정 폴더로 스냅샷이 안 되는 경우** — `account:snapshot` 거부 사유(`generation-changed`/`pid-mismatch`/`source-changed`/`source-empty`/`write-failed`/`id-format`/`no-live-session`)를 한국어로 매핑해 표시.
- **`users/{IIDXID}/tracker.tsv` 는 있는데 뷰어가 못 읽는 경우** — 계정 ID·에러 메시지 포함해 표시.
- 진단 로그가 하나라도 있으면 rows 유무·게임 실행 여부와 무관하게 "Reflux 로그" 패널이 노출된다(기존엔 rows 가 비어있고 게임 ON 일 때만 보였음).
- 🔴 실기(INFINITAS 실행) 검증 없이 릴리즈. 45초 타이머·실제 TSV 감지 동작은 확인되지 않았다.

### v0.0.116 — 2026-09-09 계정별 TSV 격리 + INFINITAS 세션 lifecycle + 다계정 오프라인 뷰어

A 계정으로 플레이 후 INFOhSorry 를 켜둔 채 B 계정으로 게임을 재실행하면, B 의 IIDX ID 가 감지되는데 Reflux `tracker.tsv` 에는 A 데이터가 남아 **B ID 로 A 계정 기록이 업로드되던** 사고를 구조적으로 차단했다. 사후 태깅(`rowsSourceIidxIdRef`) 대신 TSV 소유권 자체를 IIDX ID 별 디스크 저장소로 분리한다.

- **세션 = INFINITAS 프로세스.** `src/main/infinitasSession.ts` 신설 — `bm2dx.exe` PID 를 1초 폴링해 세션 시작/종료/전환(PID 교체)을 감지하고 generation 카운터로 세대를 추적한다. `PID 1234 → 5678` 처럼 폴링 사이 공백을 놓쳐도 새 세션으로 인식한다. 기존 30초 `tasklist` boolean 감시는 제거.
- **Reflux 는 게임이 켜져 있을 때만.** 세션 시작 시 `RefluxManager.hardStop()`(kill + `tracker.tsv` 삭제) 후 재기동, 세션 종료 시 마지막 업로드 1회 → hardStop. health check 는 유효 PID 가 있을 때만 재시작한다. `tracker.tsv` 는 세션 시작마다 비우고 종료 시 삭제하는 임시 입력 버퍼로 격하.
- **정본 = `%APPDATA%/infohsorry/users/{IIDX_ID}/tracker.tsv` (+ `meta.json`).** `src/main/accountTsvStore.ts` 신설 — Reflux TSV 변경 시 renderer 가 `readIidxIdFresh()` 로 그 순간 IIDX ID 를 재확인하고, main 이 복사 전·후로 generation·PID(폴링 캐시 + 라이브 `findProcessId` 이중)·source mtime/size 를 재검증해 하나라도 어긋나면 fail-closed(`.tmp` 폐기, 기존 저장본 보존). 계정 폴더는 어떤 경로로도 삭제하지 않는다.
- **live identity 와 viewer identity 분리.** `liveIidxId`(실행 중인 게임 메모리 — 업로드 전용) ↔ `selectedViewerId`(화면에 보여줄 저장 계정 — 뷰어 전용)를 완전히 분리. 게임이 꺼져도 `rows` 를 비우지 않고 마지막 저장본을 계속 보여준다. 앱을 게임 없이 재실행해도 마지막 선택 계정(`viewer-state.json`)을 복원한다.
- **다계정 selector** (`src/renderer/src/AccountSelector.tsx` 신설) — 게임 OFF 에서 저장 계정을 전환, 게임 ON 에서는 live 계정으로 고정(LIVE 표시).
- **업로드 게이트 재설계.** `uploadIdentityOk()` — 게임 실행 중(`session.pid != null`) + live IIDX ID + 현재 generation 이 마지막 스냅샷 provenance 와 일치할 때만 허용. 게임 OFF = 전면 금지(세션 종료 순간의 final 1회만 예외). `selectedViewerId` 는 업로드 판단에 절대 참조하지 않는다. 3분/15분 업로드 cadence 는 유지.
- PC2 브라우저 원격 브리지(`api.ts`)에 `session`/`account` API 를 추가(원격 payload 결손 방지).
- 🔴 **실기 검증 없이 정리한 상태.** `npm run typecheck` / `npm run build` 만 통과. INFINITAS 환경에서 세션 종료·계정 전환·PC2 동작·고속 A→B 전환은 확인하지 않았다.

### v0.0.115 — 2026-09-07 기록 갱신 누락 수정 (업로드 스냅샷·durable pending·종료 lifecycle)

"가끔 기록 갱신이 안 된다"는 제보의 원인은 종료 시 타임아웃이 아니라 **identity 가드가 마지막 업로드보다 먼저 돌아 업로드에 필요한 상태를 스스로 파괴한 것**이었다. 게임 종료 5초 뒤 `useProfile` 이 DJ NAME / IIDX ID 를 null 로 발행하고, 다시 5초 뒤 `doReset` 이 rows 를 비우고 `tracker.tsv` 를 truncate 하는데, 종료 감지 폴링은 30초 주기라 마지막 업로드 요청이 언제나 그 뒤에 도착했다. 유저가 게임을 먼저 끄고 앱을 끄는 흔한 순서에서는 마지막 주기분이 통째로 유실됐고, 계정 전환 시에도 직전 계정의 마지막 기록이 버려지고 있었다.

- 게임 종료와 IIDX ID 전환에서 `tracker.tsv`/메모리 상태를 비우기 전에 현재 업로드 입력을 `UploadSnapshot`으로 동기 캡처한다. 유저별 pending 파일은 fsync 뒤 rename하는 write-ahead 방식으로 저장하며, 실패한 업로드는 다음 앱 시작 때 현재 로그인 계정과 무관하게 순차 재전송한다.
- 정기·수동·종료 업로드도 모두 같은 snapshot write-ahead 경로를 사용한다. ID와 TSV 출처 ID가 일치할 때만 캡처해 계정과 점수가 섞이지 않는다.
- 닫기 요청은 창을 즉시 숨긴 뒤 최대 30초 동안 renderer 업로드를 완료시키고, ack/timeout/실패를 구분해 로그로 남긴 후 Reflux와 창을 종료한다.
- 업로드 스냅샷의 `tsvMtime`을 ref로 읽어 stale closure를 제거하고, 브라우저 원격에서는 pending API를 호출하지 않도록 차단했다. pending 삭제 실패는 HTTP 실패와 구분해 다음 실행 재전송 대상으로 보존하며, 저장 실패와 잔여 `.tmp` 파일은 best-effort로 정리한다.
- 🔴 **실기 검증 없이 릴리즈했다.** `npm run typecheck` / `npm run build` 만 통과한 상태이고, 게임 종료·계정 전환·pending 재전송의 실제 동작은 INFINITAS 환경에서 확인하지 않았다. 종료 경로(창 숨김 → 최대 30초 대기 → 종료)를 재배치했으므로, 이상이 보이면 devtools 콘솔에서 `[guard]` → `[upload] capture` → `[upload] success` 순서와 `userData/upload-pending/` 이 성공 후 비는지부터 확인할 것.
- 남은 문제: `app.requestSingleInstanceLock()` 이 없어 창을 숨긴 뒤 최대 30초 종료 대기 중 앱을 재실행하면 두 인스턴스가 될 수 있다(이번 범위 밖).

### v0.0.114 — 2026-09-06 SP☆12 서열표 데이터 소스를 ohSorryRating 발행 JSON으로 교체

`spTier.ts`가 구글시트 "☆12参考表"를 직접 fetch+파싱하고 있었는데, 태그 경계를 무시한 `<br>` split 때문에 연속된 개인차 곡이 묶여 나올 때 caution 표시가 엉뚱한 곡으로 쏠리는 버그가 있었다(하드 개인차 130곡 중 28곡만 검출 등, 원인 분석·수정은 ohSorryRating 쪽 CHANGELOG 참고). 오소리웹도 같은 데이터를 별도 경로로 쓰고 있어 파서가 두 곳에 중복돼 있던 것도 같이 정리.

- [src/main/spTier.ts](src/main/spTier.ts) — 구글시트 직접 파싱(`node-html-parser` DOM 순회 로직)을 전부 제거하고, `ohSorryRating/scripts/derive/sp/fetch-sp-tier-12.js`가 seed:full마다 재생성해 발행하는 `data.iidx.in/data/sp-tier-12.json`을 `rating.ts`/`ereter.ts`와 같은 패턴(단순 fetch + 24h 캐시 + stale fallback)으로 받아오도록 교체. 오소리웹(`SP_TIER12_URL`)과 동일 파일을 봐서 두 소비처가 항상 같은 서열표를 표시한다.
- `getSpTierData`/`getCacheStatus` 시그니처는 그대로라 호출부(`main/index.ts`) 무변경.

### (미배포) — 2026-09-02 추천 API `ladder` 에 growth landscape (`mode=lamp|score`)

오소리 추천곡 v3/v4 재설계 Phase 1 을 로컬 추천 API 에 반영. **엔진(`data.iidx.in/lib/recommend.js`)이 R2 에 배포된 뒤에야 실제 동작**한다(그 전엔 `buildGrowthLandscape 없음` throw — 안전). 버전 bump·설치본은 R2 배포와 함께.

- **[useRecommendBridge.ts](src/renderer/src/useRecommendBridge.ts)** — `kind=ladder` 에 `mode`(별칭 `axis`) 파라미터 **additive**. `mode` 없으면 레거시 `buildEstLadder` 3섹션 경로 **무변경**. `mode=lamp`|`score` 면 `recCtx.buildGrowthLandscape(base, { axis })` → `solid`/`aspiration` 2섹션 + row `growth`(엔진 `_growthExplain` 관측값: `currentStage→nextStage` 전이·`growthReason`·`discreteResidual/Stratum`·physical gate·cluster·validated·fallback).
  - 축별 base 분리 — `lamp`=별값(`baseStar`) / `score`=유저 r★(`userRStar`). **r★ 결손이면 `{ error:'no_r_star', sections:[] }` 로 안전 반환**(throw 아님).
  - `score` row 에서 클리어 축 값(`targetStar`·`margin`) 제거 — 축 혼동 방지. r★ 절대값 비노출.
  - `growthSlim()` 헬퍼 신설(코치 API `growthExplainOf` 와 동형).
- 타입체크(`typecheck:web`) 통과. 렌더러 `App.tsx` 는 이미 `userRStar` 를 브릿지 deps 로 전달 중 — 배선 추가 없음.

### v0.0.113 — 2026-08-29 추천 API (`/api/recommend`) — OpenWebUI DP 코치 챗봇용

집에서 혼자 쓰는 IIDX DP 코치 챗봇(OpenWebUI)이 오소리 추천 로직을 그대로 쓸 수 있도록 로컬 HTTP 엔드포인트를 열었다. 추천 계산은 **renderer 가 이미 만들어 둔 `recCtx`(코어 `recommend.js`)를 재사용**한다 — main 에 patterns 등 ~3MB 를 다시 올리지 않고, main↔renderer 요청/응답 채널로 넘긴다(웹 iidx.in 과 동일 알고리즘). INF 창이 열려 있고 추천 lib 로딩이 끝났을 때만 동작(아니면 503).

- **[http-server.ts](src/main/http-server.ts)** — `POST /api/recommend` 신설. body `{ kind, params }`, kind = `meta` / `clear` / `practice` / `ladder` / `targets`. `recommendQuery` 가 throw(창 없음 / timeout / recCtx 미준비)하면 503.
- **[recommendBridge.ts](src/main/recommendBridge.ts)** (신규) — reqId 로 요청/응답 매칭. `webContents.send('recommend:request')` → 12초 timeout. `upload:final-*` 채널과 같은 패턴.
- **[index.ts](src/main/index.ts)** — 브릿지 생성 + `ipcMain.on('recommend:response')` + `startHttpServer` 에 `recommendBridge.query` 전달.
- **[preload](src/preload/index.ts)** `infohsorry.recommend` — `onRequest` / `respond`. 브라우저 원격(PC2)은 no-op([api.ts](src/renderer/src/api.ts)) — recCtx 는 PC 본체 renderer 만 들고 있다.
- **[useRecommendBridge.ts](src/renderer/src/useRecommendBridge.ts)** (신규) — `recommend:request` 를 받아 `recCtx.buildRecs` / `buildWeaknessRecs` / `buildEstLadder` 호출, rec row 를 챗봇용 슬림 형태로 응답. App.tsx 가 `recCtx` / `ratingData` / `userRStar` / `ohsorryRecBase` / `dpAllCharts` 를 주입.
- **[emodeTargets.ts](src/renderer/src/emodeTargets.ts)** (신규) — 오소리웹 `playdata.js` 의 E모드 등급 목표 폴더(A/AA/AAA/MAX−) 로직을 HTML 없이 이식. 상수(GRADE_TH / BASELINE_UNIT / lo·hi 밴드)는 웹 정본과 1:1.
- **[tools/openwebui/](tools/openwebui/)** (신규) — `ohsorry_coach.py`(OpenWebUI Tools 모듈: `get_profile` / `list_practice_features` / `recommend_clear_songs` / `recommend_practice_songs` / `recommend_ladder` / `recommend_grade_target`) + 시스템 프롬프트 + 설치 README. LLM 은 파라미터 선택 + 언어화만.
- 오소리웹 수정 없음. 웹 배포는 나중에 Cloudflare AI 워커로 별도 재구축 예정(이 구조와 무관).
- 검증: `npm run typecheck`, `npm run build`.

### v0.0.112 — 2026-08-29 원격모드 카드에 r★ 전달 (E모드 목표 폴더 복구)

원격모드(LAN 로컬보드) 본인 카드에서 오소리웹 **E모드의 등급 목표 폴더(A / AA / AAA / MAX−)가 통째로 안 나오던 문제**를 잡았다. 원인은 `/api/me` 로 내보내는 user 객체에 `r_star` 필드가 아예 없었던 것이다 — v0.0.111 이 r★ 를 계산해 Supabase 에는 올리면서 원격 payload 에는 안 실었다. 오소리웹 `playdata.js` 의 목표 폴더는 `userData.r_star` 를 요구하므로(곡 쪽 r★ 데이터는 CDN 이라 원격에서도 정상) 이 한 필드만 비어 폴더 4개가 생성되지 않았다. 헤더 r★ 배지(`profileRenderer.js`)도 같은 원인이었다.

- [remoteUser.ts](src/renderer/src/remoteUser.ts) `buildRemoteUser` — 인자에 `rStar` 추가, user 객체에 `r_star` 를 싣는다. 표본 부족·미산출이면 `null`(그 두 표시만 생략되고 나머지는 정상).
- [App.tsx](src/renderer/src/App.tsx) — 이미 계산해 두던 `userRStar` 를 `buildRemoteUser` 에 전달한다. **push sig 에도 포함** — `ratingData`/lib 로드가 첫 push 보다 늦어 처음엔 `null` 로 나가는데, sig 에 없으면 다음 점수 변동 때까지 원격 카드의 목표 폴더가 계속 비어 있다(레이더/단위를 sig 에 넣은 것과 같은 이유).
- 오소리웹 수정 없음 — 원격 분기가 `/api/me` 응답을 그대로 쓰고, 메인 프로세스도 필드를 거르지 않는다.
- 검증: `npm run typecheck`, `npm run build`.

### v0.0.111 — 2026-08-27 사용자 r★ 계산 및 Supabase 업로드

- 크롤러와 동일한 공용 `userRateStar.js`의 `inferUserRStar()` 커널로 INF DP EX SCORE와 노트수에서 사용자 r★를 계산합니다.
- `ohSorryRating.json`의 `rateStar.scale`과 곡별 `rStarA`/`rStarAa`/`rStarAaa`/`rStarMaxm`을 그대로 사용합니다.
- Supabase의 기존 `users.r_star`를 단조 래칫 하한으로 사용하고, 산출 성공 시 `upsert_user.p_r_star`로 저장합니다. 표본 부족·로드 실패·계산 실패 시에는 `null`을 보내 기존 값을 보존합니다.
- 검증: `npm run typecheck`, `npm run build`.

### v0.0.110 — 2026-08-22 별값이 내려가지 않도록 (계수 재fit + 단조 래칫)

"많이 깼는데 ★가 4.77 → 4.76 으로 줄었다" 는 문제를 잡았다. 원인은 별값 모델 계수 5개의 부호가 뒤집혀 있어서, 클리어를 추가하면 값이 내려가는 경로가 실재했던 것이다.

- **별값 계수 교체** — gist 의 `onlyOSRtoEreter` v0.0.4 를 그대로 받는다(앱 재빌드와 무관하게 런타임 로드). ereter 원시 3,375명으로 재fit + 비음수 제약. 정확도도 같이 올라 CV MAE 0.342 → 0.287. 자세한 내용은 [ohSorryRating CHANGELOG](https://github.com/OhSorry-DP/ohSorryRating/blob/main/CHANGELOG.md).
- **표시 별값 단조 래칫** — supabase 저장값과 이번 세션 계산 최고값을 하한으로 잡아, 플레이 중 ★가 내려가지 않는다. 미플레이 곡을 새로 클리어하는 경우는 모델로 못 막아서(클리어율 분모가 "친 곡 수") 표시단에서 덮는다.
- `fetchUserPublic` 이 `users.star` 를 같이 받아온다 — 다른 세션이나 본체 크롤로 올라간 값도 하한에 반영된다.
- native(추천 baseStar)는 래칫 대상이 아니다 — 고착되면 추천 난이도가 같이 굳는다.
- 검증: `npm run typecheck`, `npm run build`.

### v0.0.109 — 2026-08-22 게임 재기동 뒤 프로필 미인식 및 업로드 안전성 보완

- **프로필 폴링 stale closure 수정** — 게임 재기동 시 같은 DJ NAME/IIDX ID가 다시 읽혀도 `null` 상태에 고착되지 않도록 원시 프로필 state를 매 tick 반영하고, IPC 일부 실패는 해당 필드의 직전 값을 유지합니다.
- **업로드 직전 IIDX ID 재검증** — 메모리 값과 캐시 프로필이 다르면 업로드를 막습니다. 단, 게임 종료 후 실행되는 `final` 업로드는 메모리 재읽기 실패 시 캐시값으로 마지막 결과를 보존합니다.
- **메모리 IPC 견고성** — 프로세스 미존재를 기계 판독 가능한 플래그로 전달하고, 프로세스 핸들 획득 중 예외를 정상 IPC 실패 응답으로 처리합니다.
- ⚠️ **재검증 자체가 예외를 흘리지 않도록 차단** — `readIidxIdFresh()` 가 reject 되면 `tryUpload` 가 통째로 실패해 `final` 트리거에서 `upload.finalDone()` 까지 도달하지 못하고(메인이 6초 타임아웃까지 대기) **마지막 플레이 업로드가 유실**됩니다. 내부에서 잡아 `ok:false` 로만 표현해 설계대로 fail-open 되게 했습니다.
- 메모리 스캔 핸들러 3곳의 지역변수 `process` → `proc` (Node 전역 `process` 섀도잉 제거 — 지금은 무해하지만 그 블록에 `process.env` 한 줄만 들어가도 조용히 깨집니다).
- 검증: `npm run typecheck`, `npm run build`.

### v0.0.108 — 2026-08-15 노트레이더(SP/DP) + 단위(SP/DP) 를 게임 메모리에서 직접 읽기 · Supabase 업로드 확장

프로필 카드가 **SP·DP 노트레이더 6지표와 SP·DP 단위를 INFINITAS 메모리에서 실시간으로** 읽습니다. 종전엔 DJ NAME / IIDX ID 만 읽었고, 레이더는 supabase 의 DP 스냅샷(eagate djdata 배치), 단위는 사실상 못 읽는 상태였습니다.

- **노트레이더 12개 값** ([shared/profileOffsets.ts](src/shared/profileOffsets.ts) `PROFILE_NUMERIC_OFFSETS.radar`) — `bm2dx+0x699790` 부터 int32 12개. 축마다 **[SP, DP] 쌍이 연속** (`NOTES → PEAK → SCRATCH → SOF-LAN → CHARGE → CHORD`), 값은 100 배 정수(`9234` = `92.34`). **합계 레이더 스코어는 메모리에 없어 6개 합**으로 계산합니다(게임 표기와 일치 확인: SP 559.58 / DP 747.07).
- **단위** (`PROFILE_NUMERIC_OFFSETS.dan`) — `bm2dx+0x697d1c` 의 int32 `[SP, DP]`. 값은 이름 index(0=七級 … 16=十段, 17=中伝, 18=皆伝), **미취득은 -1**. `danIndexToRankInt()` 로 supabase `sp_rank/dp_rank` 스케일(`idx-6`) 변환.
- 🔎 **옛 단위 offset 은 애초에 플레이어 값이 아니었습니다** — `0x58d9f8`/`0x58d9f0` 은 **게임의 단위 이름 테이블**(`bm2dx+0x592970`, 七級…皆伝 19개 × 8byte)의 두 칸이었습니다. 모듈 전체에서 `"十段"`(utf16le)은 그 테이블에 **딱 한 번** 나옵니다 → 문자열 스캔으로는 원래 찾을 수 없는 값이었고, 이게 "단위 리딩이 자주 실패" 의 정체였습니다. 기본값에서 제거하고 정수 index 경로로 교체(사용자가 MemoryScanner 로 저장한 슬롯은 계속 존중).
- **gist `offsets.json` 원격 갱신 지원** — `profile` 맵에 숫자 항목 `radar`/`dan` (`{offset, count, scale?}`) 을 문자열 항목과 **같은 맵에 섞어** 넣을 수 있습니다. 구분은 키 이름이 아니라 모양(`encoding` vs `count`)이고, 타입/런타임 가드는 [shared/profileOffsets.ts](src/shared/profileOffsets.ts) 의 `RemoteProfileMap` · `isRemoteNumericOffset` · `isRemoteStringOffset` 로 통일했습니다(main·preload·renderer 가 같은 타입 사용). 모양이 깨진 항목은 무시하고 코드 상수로 fallback, `null` 이면 읽기 skip — 그대로입니다. 정수용을 별도 키로 둔 이유: 구버전 앱은 `spRank`/`dpRank` 를 무조건 문자열 offset 으로 해석하므로 거기에 정수 주소를 넣으면 쓰레기 문자열을 표시합니다.
- **[memory:read-ints](src/main/index.ts) IPC 신설** — module-base 상대 offset 에서 int32 배열 읽기(`count` 1~64 clamp). preload `memory.readInts`, 브라우저 원격(PC2)용 [api.ts](src/renderer/src/api.ts) 프록시도 함께.
- **[useProfile](src/renderer/src/useProfile.ts)** — 5초 polling 에 정수 블록 2번 read 추가. `parseRadarBlock`/`parseDanBlock` 이 **범위 검증 후 이상하면 버립니다**(레이더 0~600.00 밖 / 전부 0 = 로그인 전 / 단위 -1~18 밖). 한쪽 스타일 6개가 전부 0 이면 그 스타일만 숨김 — SP 만/DP 만 하는 유저 대응.
- **[ProfileCard](src/renderer/src/ProfileCard.tsx)** — 레이더를 SP/DP 두 개 표시(라벨 + 호버 시 6지표 + 합계). 출처는 메모리 우선, 없으면 종전 supabase 값 그대로 fallback(게임 미실행·로그인 전·패치로 offset 깨짐 대비). 단위도 메모리 → supabase 순.
- 🐛 **게임 datecode 를 첫 매치에서 잡던 버그** ([main/gameBuild.ts](src/main/gameBuild.ts)) — 모듈 앞쪽에 옛 빌드 문자열이 상수로 박혀 있어(`2016090700` / `2026031200` / `2022031600` / `2016051600`) 실행 중인 빌드(`2026080500`) 대신 그걸 반환했습니다. 그 결과 v0.0.104 의 빌드별 offset 분기가 **항상 미매칭(`latest`)** 으로 떨어지고 있었습니다. 이제 전부 훑어 **가장 큰 datecode** 를 고릅니다.
- **djName / iidxId 상수 갱신** — 2026-08-05 패치로 프로필 struct 가 `+0x6fc0` 이동(`0x690d3e→0x697cfe`, `0x690d30→0x697cf0`). 코드 상수는 최종 fallback 이라 gist 가 살아 있으면 영향 없지만, 오프라인/ gist 다운 시 동작이 달라집니다.
- 검증 — 실행 중인 INFINITAS(빌드 2026080500) 메모리에서 12지표 + 단위 전부 게임 화면 표기와 일치 확인. gist 에 실제로 올린 `radar`/`dan` 항목만으로(코드 상수 배제) 다시 읽어 같은 값 재현, build 매칭 `confidence=matched` 확인. `typecheck` / `build` 통과.

**Supabase 업로드 확장** — 메모리에서 읽게 된 값 + TSV 에 있었지만 안 보내던 값:

- **단위** — `upsert_user` 의 `p_sp_rank`/`p_dp_rank` 에 실제 값 전송(종전 하드코딩 `null`). 못 읽음/미취득이면 `null` 이라 RPC COALESCE 가 기존값을 보존합니다 — ohSorryAdmin 배치가 넣어둔 값을 지우지 않습니다.
- **노트레이더 SP/DP** — `user_radars` 에 스타일별(0=SP, 1=DP) upsert(`uploadRadars`). ohSorryAdmin 이 쓰던 **기존 RPC `upsert_user_radar` 를 그대로** 호출합니다(anon 은 테이블 직접 쓰기 권한이 없어 SECURITY DEFINER RPC 경유). 레이더 업로드 실패는 warn 만 남기고 scores 업로드를 막지 않습니다(점수 유실이 더 치명적).
- **BP / 노트수** — `upsert_scores` row 에 `bp`(TSV missCount) / `note_count`(TSV noteCount) 추가. DP·SP·DP전레벨 세 경로 모두. 음수/비유한수는 `null`(미상) 처리하되, `bp` 는 0 이 유효값(FC)이라 `>= 0`, `note_count` 는 0 이 미상이라 `> 0` 기준으로 다르게 봅니다.
- ⚠️ **기존 행은 자동으로 안 채워집니다** — `upsert_scores` 는 historical best 미달이면 INSERT 자체를 skip 하므로, 이미 best 가 저장된 채보는 재업로드해도 bp/note_count 가 NULL 로 남습니다(앞으로 기록을 깬 채보만 채워짐). 기존 라이브러리까지 메우려면 **`16_scores_bp_notecount_backfill.sql`**(빈 칸만 채우는 패스 추가, 값 덮어쓰기 아님) 을 적용하세요. `note_count` 는 채보 고정값이라 비면 항상 채우고, `bp` 는 판정 회차 종속이라 저장된 `ex_score` 와 일치할 때만 채웁니다.
- ⚠️ **`upsert_user_radar` 는 이미 DB 에 있던 함수를 씁니다** — ohSorryAdmin 이 쓰던 `(text, integer, numeric×6)` 버전. 같은 이름으로 함수를 하나 더 만들면 파라미터 이름이 겹쳐 PostgREST 가 후보를 못 고르고(PGRST203) 레이더 업로드가 **HTTP 300 으로 전부 실패**합니다. 실제로 한 번 겪었고 `17_drop_dup_upsert_user_radar.sql` 로 되돌렸습니다. PostgREST 는 인자를 **이름**으로 넘기므로 선언 순서가 달라도 그대로 호출됩니다.
- **원격모드(`/api/me`)** — `notes_radar`(SP/DP, 오소리웹 형식인 대문자 키 + `total` 합계) 와 `sp_rank`/`dp_rank`(표시 문자열 `十段` / 미취득 `-`) 를 채웁니다. 종전엔 셋 다 `null` 이라 LAN 원격 카드에 레이더·단위가 안 떴습니다. BP/노트수는 `charts_json`/`sp_charts_json` 의 `missCount`/`noteCount` 로 **이미 나가고 있었고**(웹 `shelf.js` 가 그 키를 읽음) 그대로입니다. push 변경감지 sig 에 레이더/단위를 포함 — 안 그러면 메모리 read 가 첫 push 보다 늦게 잡혔을 때 다음 점수 변동까지 카드가 빈 채로 남습니다.
- 📌 **웹의 supabase 경로에서 BP 를 보려면 DB RPC 도 손봐야 합니다(미적용)** — `make_grid_data` / `make_recent_data` 반환 컬럼에 `bp`/`note_count` 가 없어서(실측 확인) 오소리웹 `viewRowToChart` 는 여전히 `missCount: null` 입니다. 원격모드는 영향 없습니다.
  - `make_recent_data` 는 `scores` 행 1:1 이라 `s.bp, s.note_count` 두 줄만 추가하면 끝입니다.
  - ⚠️ `make_grid_data` 는 그렇게 단순하지 않습니다 — 03_scores.sql 본문을 보면 **`lamp` 은 lamp_best 행, `ex_score` 는 ex_best 행**에서 오고 `score_id` 는 둘 중 date 가 더 최근인 쪽입니다. 즉 한 행이 여러 회차의 합성이라 "이 차트의 BP" 가 하나로 정해지지 않고, `score_id` 로 `scores` 를 조인하는 래퍼로는 표시 중인 `ex_score` 와 짝이 안 맞는 BP 가 붙을 수 있습니다. 붙인다면 **ex_best 행의 bp** 여야 하고 본문 수정이 필요합니다. `note_count` 는 채보 고정값이라 어느 쪽이든 안전합니다.

**기타 정리**

- 🐛 **dev 모드 렌더러 백지** ([electron.vite.config.ts](electron.vite.config.ts)) — `commonjsOptions` 는 Rollup 빌드 전용이라 renderer 의 Vite dev 서버는 타지 않습니다. 그래서 dev 에서만 UMD 인 `normTitle.js` 가 변환 없이 ESM 으로 서빙되어 `match.ts` 의 default import 가 *"does not provide an export named 'default'"* 로 실패, 화면이 통째로 비었습니다. `apply: 'serve'` 플러그인으로 CJS 껍데기를 씌워 UMD wrapper 의 Node 분기를 태우고 그 값을 default 로 재노출 — 빌드 결과와 같은 형태를 dev 에서 재현합니다.
- **`useProfile.ts` 가 git 에서 바이너리로 잡히던 문제** — utf16le 분기의 NUL trim 정규식에 **리터럴 NUL 바이트**가 들어 있었습니다. `\x00` 이스케이프로 바꿔 동작은 그대로 두고 텍스트 파일로 되돌렸습니다(그 전엔 이 파일 diff 가 `Bin ... -> ...` 로만 표시돼 리뷰가 불가능했습니다).

### v0.0.107 — 2026-08-09 코어 JS·데이터 소스를 gist → Cloudflare R2 로 (CF 통합 §3)

앱이 받는 코어 JS 모듈·데이터 JSON 21종의 소스를 gist raw 에서 **`data.iidx.in`(Cloudflare R2 + Worker)** 로 옮겼다. gist raw 는 `Cache-Control: max-age=300` 고정이라 캐시 정책을 우리가 쥘 수 없었는데, R2 는 Worker 가 쥔다(현재 `max-age=60`) → 데이터 갱신 반영이 빨라진다.

- **[src/shared/dataSource.ts](src/shared/dataSource.ts) 신설** — `LIB_BASE`(JS·CSS) / `DATA_BASE`(JSON) / `OPS_GIST_RAW`(운영 메타). 종전엔 같은 gist URL 이 **8개 파일에 하드코딩**돼 있어 소스를 옮길 때마다 전수 수정 + 릴리즈가 필요했다. 이제 여기만 고치면 된다.
- 전환 파일 — `main/{ereter,rating,zasa}.ts`, `renderer/src/{Analysis,PlayData,WeaknessRecommend}.tsx`, `renderer/src/{recommendCore,supabaseSync}.ts`, `renderer/src/App.tsx`(`recommendCore` 가 export 하던 `GIST_RAW` 를 쓰고 있었다).
- ⚠️ **[index.html](src/renderer/index.html) CSP `connect-src` 에 `https://data.iidx.in` 추가** — 이게 없으면 위 fetch 가 **코드가 멀쩡해도 브라우저 레벨에서 전부 차단**된다. URL 을 옮길 때 반드시 짝으로 가야 하는 변경.
- **운영 메타는 gist 그대로** — `service-status.json`(kill-switch)·`offsets.json`(메모리 오프셋)·`series-name.json`. 코드 배포 없이 웹에서 바로 고쳐 켜고 끄는 스위치라 gist 편집이 낫다. CSP 에서 gist 도 유지한다.
- 검증 — 앱이 받는 R2 URL **21개 전부 200**(content-type `application/javascript`/`application/json` 정확, URL 인코딩된 `OSR13.5%2B.js` 포함), `typecheck` 통과, 빌드 산출물에 **코어 gist 잔존 0**.
- 📌 이중 배포 기간 — gist 쪽도 같은 내용으로 계속 갱신되므로(오소리 배포 퍼블리셔 + 미러) **업데이트하지 않은 구버전도 그대로 동작**한다.

### v0.0.106 — 2026-08-08 중복 코드 정리 (동작 변경 없음)

오소리 전체 레포 중복 검사(jscpd)에서 나온 INFOhSorry 몫을 정리. **순수 리팩터링으로 동작 변경 없음.**

- **캐시 상태 헬퍼 4벌 → 1벌** ([src/main/cacheStatus.ts](src/main/cacheStatus.ts) 신설) —
  `ereter.ts` / `zasa.ts` / `spTier.ts` 는 `getCacheStatus()` 가 **행 번호까지 206 으로 같았고**,
  `rating.ts` 는 이름만 `getRatingCacheStatus` 로 다를 뿐 본문이 동일했다. 넷 다
  "userData 에 JSON 캐시 + TTL 24h" 구조라 `readCacheStatus(path, ttlMs)` 하나로 통합.
  - 각 모듈의 공개 타입(`EreterCacheStatus` 등)과 함수 시그니처는 **그대로 유지** — preload / renderer 계약 무변경.
  - 미사용이 된 `statSync` import 4곳 정리.
- **렌더러 gist 헬퍼 통합** ([src/renderer/src/gistLib.ts](src/renderer/src/gistLib.ts) 신설) —
  `loadGistModule`(4벌) · `loadJson`(4벌) · `SLOT_TO_DIFF_KEY`(3벌) · `rowsToWeaknessCharts`(2벌).
  - `loadGistModule` 은 Analysis 에만 있던 `force` 파라미터 버전을 채택(기본 `false` 라 기존 호출 동작 동일).
  - `App.tsx` 가 `recommendCore` 에서 import 하고 있어 그쪽은 re-export 로 유지.
  - `LAMP_TO_NUM`(3벌)은 이미 있던 [shared/match.ts](src/shared/match.ts) 것을 쓰도록,
    `LAMP_NUM_TO_ABBR`(2벌)은 [lampStyle.ts](src/renderer/src/lampStyle.ts) 로 이동.
- ⚠️ 추출 리팩터링은 모듈레벨 상수를 안 딸려 보내면 정적 검사를 다 통과하고도 런타임
  `ReferenceError` 가 나는 전례(`LAMP_TO_PD_KEY`)가 있어, `noUnusedLocals` 가 꺼져 있는 점을 감안해
  타입체크만이 아니라 **빌드까지** 돌려 확인했다.
- 남은 중복: `PlayData.tsx` ↔ `WeaknessRecommend.tsx` 의 `calcUserWeakness` 호출 19줄.
  `useMemo` 훅에 묶여 있어(각자 다른 deps / libsRef 초기화 경로) 커스텀 훅으로 빼야 해 이번엔 보류.
- 검증: `npm run typecheck` · `npm run build` 통과.

### v0.0.105 — 2026-08-05 게임 빌드별 offset 분기 (게임이 알려주는 datecode 로 매칭)
- **배경**: 지금까지 gist `offsets.json` 의 `version` 은 자기 신고 라벨일 뿐이라, 앱이 **실행 중인 게임이 어느 빌드인지 물어본 적이 없었음**. 그래서 gist 에 최신 offset 을 올리면 아직 구버전 클라이언트를 쓰는 유저도 그 값을 받아갔고, 되돌릴 수단도 없었음.
- **방식 — 게임에게 직접 묻는다** ([src/main/gameBuild.ts](src/main/gameBuild.ts) 신설): 게임이 자기 버전 문자열(`P2D:J:B:A:YYYYMMDDxx`)을 메모리에 들고 있으므로 그대로 읽음. bm2dx.exe 주 모듈 범위를 4MB 청크로 훑어 `"P2D:J:B:A:"` 를 찾고 즉시 중단(Reflux `Program.cs` 와 같은 방법). **offset 하드코딩이 없어 패치에 안 깨지는 것**이 핵심. 게임 미실행 대비로 마지막 값을 캐시(offsets.txt 는 게임 기동 전 `startAll` 에서 준비되므로 필요).
  - PE 타임스탬프/파일크기 지문 방식도 검토했으나 폐기 — 빌드를 간접 추론하는 것이라 빌드마다 지문을 미리 수집해 둬야 함. datecode 는 수집이 불필요.
- **gist 스키마 v2** — `builds[]` 배열 추가(`builds[0]` = 최신). 매칭 키는 `version` 끝 10자리. **최상위 `version`/`reflux`/`profile` 은 구버전 앱 호환 미러로 유지** — 최상위를 배열로 바꾸면 `typeof j.version === 'string'` 검사에 걸려 배포된 구버전 앱의 원격 갱신이 전부 죽음.
- **선택 로직** ([offsetsRemote.ts](src/main/offsetsRemote.ts) `resolveBuild`): 일치 → `matched` / 불일치 → `builds[0]` + 경고(`latest`) / datecode 못 읽음 → `builds[0]`(`blind`) / v1 gist → 최상위(`legacy`).
- **⚠ reflux 비교 축 전환** ([reflux.ts](src/main/reflux.ts) `ensureOffsetsFile`): 기존 `bestVer > diskVer`("최신이면 덮어씀") 로는 **구버전으로 되돌릴 수 없어** 빌드 매칭이 무력화됨. `matched` 일 때는 `diskVer ≠ buildVer` 면 덮어쓰고(다운그레이드 허용), olji master 는 후보에서 제외(어느 빌드용인지 알 수 없는 정보를 max 로 섞으면 매칭이 무의미).
- **profile `null` 정책** — gist 의 profile 필드가 `null` 이면 "이 빌드에서 주소 미상" 으로 보고 **읽기를 건너뜀**. 키 자체가 없는 것(정보 없음 → 코드 상수 fallback)과 구분. 옛 빌드 주소로 엉뚱한 메모리를 읽어 쓰레기를 표시하는 것 방지. (현재 `spRank`/`dpRank` 가 이 상태 — 2026-08-05 빌드에서 아직 못 찾음)
- 미구현: 사용자 저장 스캔 슬롯(localStorage)의 빌드 검증. IPC 가 `buildVersion` 을 이미 넘기므로 저장 슬롯에 기록·비교만 추가하면 됨(docs §5-A.5).
- 검증: `npm run typecheck` 통과.

### v0.0.104 — 2026-08-05 Reflux 를 자체 fork 로 전환 (2026-08-05 INFINITAS 패치로 곡 데이터 전멸 복구)
- **증상**: 2026-08-05 패치 후 곡/점수가 통째로 안 들어옴. 콘솔에 `skip: 출처ID 미확정/불일치 (rows=null …)` 반복, `[dp12Match] 풀=0곡 … tsv 미반영=1604, tsv-only=0`. DJ NAME/IIDX ID 는 정상이라 원인이 헷갈렸는데, **프로필은 자체 메모리 리딩, 곡/점수는 Reflux** 로 경로가 갈려서 한쪽만 죽은 것.
- **원인**: offset 이 아니라 **곡 엔트리 구조 변경**. Reflux 는 `Applying new offsets…` 에서 멈춘 게 아니라 `Utils.DataLoaded()`(마지막 곡 `totalNotes[3] >= 10` 판정) 가 영영 false 라 5초 루프를 돌고 있었음. 게임 쪽 변경:
  - 엔트리 크기 `0x630` → `0x730`
  - title/genre/artist 인코딩 **Shift-JIS → UTF-16LE**, title·artist 버퍼는 256 bytes 로 확대(genre 는 128 유지), `idPosition` 1200 → 1456
  - LED ticker(title2) 만 64 bytes Shift-JIS 그대로
- **songList 주소 함정**: Reflux `OffsetSearcher` 는 `"5.1.1."` 의 **ASCII** 바이트로 찾는데, title1 이 UTF-16LE 가 되면서 그 패턴이 title2 에 걸림 → 보고값이 실제 엔트리 시작보다 **`0x100` 뒤**. 올바른 값은 `0x1431D4870`(보고값 `0x1431D4970` − `0x100`).
- **대응 — upstream 을 못 기다림**: olji/Reflux 는 1.16.6(2026-05-04) 이 마지막이고 master `offsets.txt` 는 아직 `2026042200`. 자체 fork([OhSorry-DP/Reflux](https://github.com/OhSorry-DP/Reflux)) 1.17.0 을 만들어 `Utils.cs` 파싱을 고침. 검증: 곡 1879개 파싱, 일본어 제목 385개 포함 디코딩 오류 0.
- **앱 연결** ([src/main/reflux.ts](src/main/reflux.ts)):
  - `RELEASES_API` 를 fork 로 전환. asset 이름은 upstream 과 동일한 `Reflux.exe` 유지(`install()` 이 이름으로 찾음). 지원 파일(customtypes/encodingfixes) 은 계속 upstream master(`RAW_BASE`) 에서 받음.
  - **`ensureInstalled()` 신설** — 기존엔 `existsSync(exePath())` 만 봐서, 이미 olji 판을 받아둔 사용자에게 fork 가 **영원히 전달되지 않았음**. `.reflux-release` 에 release tag 를 기록하고 비교 → 다르면(또는 tag 파일이 없는 옛 설치본이면) 재설치. 재설치 전 `killAllRefluxProcesses()` 로 exe 잠금 해제. release 조회 실패(오프라인/rate limit) 시엔 기존 exe 로 기동.
  - `BUNDLED_OFFSETS` `2026060300` → `2026080500`(보정된 songList 포함). gist 없이도 새 offset 이 적용됨.
- 검증: `npm run typecheck:node` 통과.

### 2026-07-17 — docs 최신화 (계정 전환 가드 서술 + 버전 참조)
- `docs/data-flow.md` §4 IIDX ID 전환 가드 — v0.0.102 수정 반영. "prev/now 둘 다 유효 13자인데 다르면" (직전 tick 기준) 서술을 **마지막 유효 ID(`lastValidIidxIdRef`) 대비**로 갱신(`A→null→B` 로 null 이 껴도 A→B 전환을 놓치지 않음). 섹션 내 App.tsx 라인 참조도 현행(936-1008/982-988/999-1007/948-975/425/1162-1163)으로 정정.
- `docs/README.md` 빠른 참조 버전 `0.0.75` → `0.0.103`(라인 번호 기준 캐비앗 포함).
- `README.md` ohSorry 모델 버전 참조 정정: 추천/별값 모델 `v3.3.5`·크레딧 `v3.2.10`(폐기된 옛 코어 스킴·현행 부재) → **`v3.3.6`(core v0.0.409)** 로 통일. INF 추천 로직은 고정 스냅샷이 아니라 본체 `recommend.js` 를 100% 추종하므로 "호환" 표기를 "본체 추종"으로 조정.
- 코드 변경 없음(문서만).
- 변종(AC≠INF 동일 title+diff 다중채보) 곡에서 유저 본인의 AC/INF 두 플레이가 recommend.js `userChartByKey`(title+diff 단독 키) 한 슬롯에서 서로 덮어쓰던 문제를 이 앱에서도 활성화. INFOhSorry 는 TSV(Reflux) 기반이라 textage_song_id 가 없어, ohSorryWeb(textage_song_id Set)과 다른 방식 사용 — [src/renderer/src/recommendCore.ts](src/renderer/src/recommendCore.ts): `ratingData.ratings` 의 AC 기준 gameLevel 과 TSV 실측 gameLevel 을 비교(`dp12Match` 와 동일 원칙)해서 다르면(=INF 채보) sentinel 표식 부착 → recommend.js 의 `variantInfIds` dep 에 연결.
- 같은 레벨 변종 3곡(VJ ARMY/madrugada/New Castle Legions)은 gameLevel 비교로 구분 불가 — `dp12Match` 의 기존 한계와 동일(의도된 완화, 신규 회귀 아님).
- 검증: `npm run typecheck` 통과.

### v0.0.102 — 2026-07-01 계정 전환 감지 버그 수정 (게임 재시작 시 별값이 옛 계정/0 으로 남던 문제)
- **버그**: INF오소리를 켜둔 채 게임(INFINITAS)에서 계정을 바꿔 재실행하면 별값이 이전 계정 값 그대로거나 0/빈값으로 남았음. 별값은 전적으로 `rows`(tracker.tsv 파싱 점수)로 계산되는데, 계정 전환 감지 → tsv 비우기 가드([App.tsx](src/renderer/src/App.tsx) `doReset`)가 안 돌던 게 원인.
- **원인**: 전환 감지가 **직전 tick(`prev`)** 기준이라, 게임 재시작 중 useProfile 이 iidxId 를 잠깐 null 로 리셋([useProfile.ts:156](src/renderer/src/useProfile.ts)) → 시퀀스가 `A→null→B` 가 되면 B 도착 시 `prev=null` 이라 `A→B` 전환을 놓침. null 이 5초 미만이면 옛 계정 rows 잔존(옛 별값), 5초 이상이면 null-타이머가 rows 를 비워 0/빈값 — "0인지 옛값인지" 갈리던 이유.
- **수정**: 전환 감지를 `prev` 가 아닌 **마지막 유효 ID(`lastValidIidxIdRef`)** 대비로 변경 → null 공백을 건너뛰고 `직전 유효 ID ≠ 새 유효 ID` 로 판정. 계정을 바꿔 재실행하면 새 계정 ID 감지 즉시 tsv 비우기 + rows/별값 누적 리셋 후 새 덤프로 재계산. ([App.tsx](src/renderer/src/App.tsx) 가드 (1) 분기)

### v0.0.101 — 2026-06-30 LAN 연결 편의 (ohsorry.local + 앱 내 QR)
- **포트 80 + mDNS** — http-server 가 `:3000` 외 best-effort `:80` 도 listen + `ohsorry.local` 을 LAN IP 로 mDNS 광고. 같은 네트워크에서 `http://ohsorry.local`(포트 없이) 접속 가능(80 사용 중이면 `:3000` fallback). ([src/main/http-server.ts](src/main/http-server.ts) `multicast-dns`, `ConnectInfo`)
- **앱 내 QR** — 헤더 `📱` 버튼(호스트) → 폰/다른 PC 연결 QR + 주소(`http://<LAN-IP>` / `ohsorry.local`) 모달. QR 은 main(node)에서 생성해 렌더러로 전달(렌더러가 qrcode 를 import 하면 @types/qrcode 가 web 컴파일에 node 타입을 끌어와 타이머 타입 깨짐 → 회피). ([src/renderer/src/QrConnect.tsx](src/renderer/src/QrConnect.tsx), `server:info` IPC)
- deps: `multicast-dns`, `qrcode`(둘 다 main 전용).

### v0.0.100 — 2026-06-30 Supabase 업로드 주기 변경 (3분→15분 + 종료 시 업로드)
- 업로드 주기 재구성 — egress/DB 부하 절감: **즉시 초기업로드 → 3분 지연 후 첫 업로드**, 이후 **3분→15분** 주기. ([src/renderer/src/App.tsx](src/renderer/src/App.tsx) `INITIAL_UPLOAD_DELAY_MS`(3분) + `STAR_REFRESH_INTERVAL_MS`(15분), profile+TSV rows 준비 시 1회 무장, 유저 전환 시 3분 딜레이로 재무장.)
- **종료 시 마지막 업로드** 추가:
  - **앱 종료** — 창 close(렌더러 생존 시점) + before-quit 양쪽에서 마지막 업로드 후 종료. ([src/main/index.ts](src/main/index.ts) `requestFinalUpload` IPC 왕복+timeout, 창 `close` 핸들러, before-quit 보강.)
  - **INFINITAS(bm2dx.exe) 종료 감지** — main tasklist 30초 폴링, 떠있다 사라지면 즉시 마지막 업로드(앱은 유지).
  - IPC: [src/preload](src/preload/index.ts) `upload.onFinalRequest`/`finalDone` 추가, PC2(브라우저 원격) 브리지는 no-op.
- **리모트 실시간 푸시/폴링 불변** — `me:update` SSE·TSV reload·프로필 메모리 폴링은 업로드 타이머와 무관(별도 effect) → 주기 변경 영향 없음.

### 2026-06-27 — src/shared/variants.ts 생성 산출물 전환 (정본=ohSorryRating)
- `src/shared/variants.ts`: 변종(AC≠INF 다중 채보) 상수를 ohSorryRating 의 단일 정본(`variant-map.json`)에서 생성하는 산출물로 전환. export(`VARIANT_NORM_TITLES`/`isVariantTitle`)·`./match` import·런타임 값 불변(검증 완료) — 변경은 주석 배너 + `VARIANT_TITLES` 따옴표 스타일(한 줄당 1개)뿐. 향후 갱신은 ohSorryRating `npm run build:variants` 로만, 직접 수정 금지.

### v0.0.99 — 2026-06-27 원격모드 라이벌 비교 머지 키 textage_song_id 통일
- 증상: 리모트모드에서 DP·SP 라이벌 비교의 스코어/램프 승패가 일부 곡에서 비거나 안 뜸(카드 진입 순서·`_remoteSelfId` 타이밍에 따라 비결정적).
- 원인: 본인(리모트 `/api/me`) charts 는 `__songId`·`__textageSongId`가 **null** → 머지 키가 `title` 기반인데, 라이벌(supabase)은 `song_id` 기반 → 키 공간 불일치로 `chartKeyOf` 매칭 0 → 승패 silent skip.
- 수정(`remoteUser.ts`): `toChartJson`/`spChartToJson`이 `getTextageByTitle`(title→textage_song_id) 매핑으로 **`__textageSongId`를 채움**. 라이벌도 `textage_song_id` 보유(DB 100% 커버) → 양쪽 textage 키로 매칭. `__songId`는 null 유지, 기존 필드 불변.
- `App.tsx`: textage 매핑 1회 로드 후 sig 변경으로 `/api/me` 재push(머지 키 반영). `supabaseSync.getTextageByTitle` export.
- 짝 변경(오소리웹): `merge.js`/`rival.js` `chartKeyOf` = textage_song_id→song_id→title 우선. 동명이곡(AC≠INF) 12쌍 전부 textage 상이 → variant 정확 구분(오매칭 없음).

### v0.0.98 — 2026-06-27 SP★ 게이지 보정 (computeSpStarGuarded)
- `App.tsx` `spStarResult`: `computeUserSpCpi(unified)` → ohSorryRating **`computeSpStarGuarded`** 로 교체. `sp_star = max(unified85★, guardedGaugeAvg50)` — EXH/FC 약한 게이지 편향 유저의 unified85 저평가를 보정. `sp_cpi`(CPI 표기)는 **unified85 원좌표 그대로**.
- 구 gist(guarded 미배포) 환경은 `computeUserSpCpi(unified)` fallback. `SpSkillLib`/`SpSkillResult` 타입에 `computeSpStarGuarded?`·`uniStar`/`applied` 등 옵셔널 필드 추가. SP★ 로그에 `unified85 ★X.X, gauge보정` 표기.
- ProfileCard·supabase 업로드(sp_cpi/sp_star) 경로 불변 — 산출값(sp_star)만 보정. 카드 표시는 보정된 sp_star 자동 반영.

### v0.0.97 — 2026-06-27 프로필 카드 SP/DP ★ 표기 정리
- SP/DP 를 2컬럼으로 분리(사이 `/` 제거). `SP`/`DP` 라벨은 작게·non-bold(★ 숫자만 굵게).
- **SP 밑 = CPI**(sp_cpi 정수), **DP 밑 = native**(기존 유지). 각 컬럼 클릭 시 재계산.

### v0.0.96 — 2026-06-27 SP 대표 실력값(sp_cpi/sp_star) supabase 업로드
- 3분 주기 users 업로드(`uploadProfile` → `upsert_user`)에 `p_sp_cpi`/`p_sp_star` 추가. 값 = `spStarResult`(sp12×cpi 실력선, v0.0.95). INF 유저의 SP 별값이 DB에도 적재됨.
- **안전 정책**: SP★ 산출 실패/표본 부족 → `spStarResult=null` → `p_sp_cpi`/`p_sp_star`=null 전송 → RPC COALESCE 가 **기존 DB값 보존**(절대 0/덮어쓰기 안 함). `isFinite` 가드 + `sp_cpi` 정수 반올림 / `sp_star` 소수1자리.
- **로그**: 업로드 전(`users upsert 시도 … SP sp_cpi=… sp_star=…`)·후(`users upsert OK … SP …`) + App `업로드 시작 … SP sp_cpi=… sp_star=…`(표본부족이면 `null(보존)`)으로 SP 값 가시화.

### v0.0.95 — 2026-06-27 프로필 카드 SP/DP ★ 병행 표시 (SP 発狂★相当)
- ProfileCard 별값 영역을 **SP ★ / DP ★ 병행** 표시로 확장. DP=기존 ereter ★(그대로 유지), SP=신규 **発狂★相当**(cpi 실력선 환산). 스케일이 달라 `SP ★8.22 / DP ★5.56` 처럼 라벨로 구분.
- SP★ 산출: `sp12Charts`(본인 SP12 클리어) × `cpi.json`(채보별 램프 CPI) → ohSorryRating `spSkillCpi.computeUserSpCpi(mode:'unified')` 실력선(클리어율 85% 교차, 게이지 통합) → `cpiToHakkyoStar`. 커널은 gist `cpiStar.js`/`spSkillCpi.js` fetch+eval(window 등록), cpi.json 도 gist. norm 은 `OhsorryNorm.norm`(웹/ohSorry 와 동일 매칭).
- **실시간**: rows(TSV) 변하면 `spStarResult` useMemo 자동 재계산 → 카드 즉시 갱신(DP★ 와 동일 흐름). 표본부족(SP12 매칭 0)이면 SP★ 미표시.
- 범위: **INF 카드 표시만**. supabase 업로드(sp_cpi/sp_star)·웹 카드 표시는 이번 변경 제외.
- **증상**: 같은 실력인데 별값이 5.49~5.6 으로 계속 흔들림(예 C200074777849). 원인 = Reflux 메모리 덤프가 일부 채보 unlock/lamp 를 순간 0 으로 읽어, 별값 입력(`osrChartsInput`)의 클리어 집합이 덤프마다 줄었다 늘었다 → onlyOSR 전체곡 50% native 가 출렁임. (lib·DB 산식은 정상 — supabase `make_grid_data` 재계산은 5.6 고정.)
- **수정**: [App.tsx](src/renderer/src/App.tsx) `osrChartsInput` 을 **세션 누적 맵(monotonic max lampNum)** 으로 변경. key=title|diff, 값=세션 최대 lamp. 순간 누락은 무시(아래로 안 흔들림), 새 클리어/상위 lamp 만 즉시 반영(실시간 유지) → 별값 **5.6 수렴·고정**.
- DB `make_grid_data` 도 lamp_best(채보별 최대 lamp)라 산식 일치 → 업로드 완료 시 DB 별값과 동일.
- **유저 전환/끊김(doReset) 시 누적 clear** — 이전 유저 클리어 섞임 방지(v0.0.93 TSV 오염 차단과 같은 지점). typecheck 통과.

### v0.0.93 — 2026-06-27 재실행 시 이전 유저 TSV 업로드 오염 차단 + 변종 9→10 (빌드/배포 별도)
- **[App.tsx](src/renderer/src/App.tsx) 재실행 오염 방지** — 앱을 끈 상태에서 다른 계정으로 전환 후 재실행하면, 디스크에 남은 **이전 유저 `tracker.tsv`** 가 spawn 시 읽혀 새 유저 ID 로 잘못 업로드되던 사고 차단.
  - **근본**: 업로드 가드가 `if (src && src !== id)` — `src`(rows 출처 ID)가 null 이면 `&&` 단락으로 **우회**됐음. 재실행 직후 메모리 ID 확정 전 읽힌 rows 는 src=null → 가드 통과 → 옛 데이터가 새 ID 로 업로드.
  - **수정 1 (가드 강화)**: tryUpload(3분/초기/수동) + `/api/me` 원격 push 양쪽 — `src` 가 유효형식(`^[A-Z]\d{12}$`) **AND** 현재 `profile.iidxId` 와 일치할 때만 업로드. null·garbage·불일치 전부 차단.
  - **수정 2 (spawn read = 표시 전용, HOLE 2 차단)**: Reflux spawn 직후 최초 TSV read 는 디스크 잔존 옛 TSV 일 수 있어 **업로드 출처로 인정하지 않음**(src=null). 그 mtime 을 세션 baseline 으로 기록 → **baseline 초과(=이번 세션 새 덤프) reload + 유효 ID** 일 때만 업로드 출처로 승격. 즉 cross-restart stale 은 profile 이 이미 잡혀 있어도 업로드 불가.
  - 기존 세션 중 가드(A→B 전환·null 5초 끊김 doReset)는 유지 + baseline 도 같이 리셋. typecheck 통과.
  - ⚠️ 상호작용: SP 전용·DP 저레벨 *즉시 초기 업로드*(v0.0.92)도 이제 "이번 세션 새 덤프(유효 ID 태깅)" 가 들어와야 진행 → 앱 실행 후 한 번 칠 때까지 대기(데이터 손실 없음, 안전쪽). SP 저장 로직 자체는 무변경.
- **[src/shared/variants.ts](src/shared/variants.ts) 변종 9→10** — variant-map 정본(ohSorryAdmin/ohSorryRating) 동기화: `L'amour et la liberté` 추가(AC `lamour31`/INF `lamour`, AC만 ANOTHER ★10). `VARIANT_TITLES` 최상단 배치.

### v0.0.92 — 2026-06-26 SP 전용·DP 저레벨 유저 즉시 업로드 (TSV 인식 시)
- v0.0.91 의 SP/DP 저장이 **초기 즉시 업로드 effect 의 dp12(★/DP12 매칭) 게이트**에 막혀, SP 만·DP 저레벨만 친 유저는 3분 auto timer 첫 트리거 전까지 저장이 안 되던 문제 수정.
- [App.tsx](src/renderer/src/App.tsx) 초기 업로드 게이트를 dp12 → `rows.length`(TSV 인식)로 교체. **TSV 인식 즉시** `users` 등록 + 그 시점 가진 scores(SP10~12 / DP 전레벨) 1회 적재(빈 업로드 방지). dp12(★)는 안 기다림(늦게 준비돼도 3분 timer 가 보강). typecheck 통과.

### v0.0.91 — 2026-06-26 SP 전용·DP 저레벨 전용 유저도 저장 + DP 전 레벨 scores 적재 (미배포)
- 기존엔 `src/renderer/src/App.tsx` 의 3분 주기 supabase 업로드가 `dp12StarResult`(★) 또는 `dp12Match`(DP12 매칭)가 없으면 **전체 skip** → SP 만 하거나 DP 를 11/12 미만 레벨만 치는 유저는 `users` row 조차 등록되지 않았음.
- **업로드 게이트 완화**: `iidxId` + `djName`(+ ID 형식) 만 있으면 업로드하도록 `!s`/`!m` 두 게이트 제거. `s`(★)/`m`(dp12Match)가 null 이어도 진행 — `charts: m?.charts ?? []`, `starResult: s`(null 허용).
- `src/renderer/src/supabaseSync.ts`: `UploadInput.starResult` 를 `StarResult | null` 로, `p_star` 를 `starResult ? … : null` 로. SP 전용 유저는 `users.star = null` 로 저장(DP 별값 없음). RPC(`upsert_user`) 는 미변경 — 클라에서만 처리.
- **DP scores 를 전 레벨로 확장** — 기존엔 DP 가 `dp12Match`(lv11/12)만 적재됐음. `App.tsx` 에 `dpAllCharts` memo 신설(`extractCharts(rows, { slots: DP_SLOTS })` 의 플레이한 채보, notInInf 제외) → `uploadProfile` 입력 + `uploadStateRef` 연결. `supabaseSync.ts` 에 DP 전레벨 루프 추가(play_style:1, 레벨 무관). lv11/12 는 기존 `charts` 루프와 겹치나 동일 PK dedup 으로 best ex/lamp 만 남음(중복 없음). songs 미등록 신곡은 `allTsvCharts` 등록 패스가 선행 ensure_song 하므로 정상 매칭.
- SP scores 는 종전대로 lv10~12 만(이번 변경 대상 아님).
- ⚠️ `users.star = EXCLUDED.star`(무조건 덮어쓰기)라, DP star 있던 유저가 DP12 기록 없는 tsv 로 업로드되면 star 가 null 로 지워질 수 있음(tsv 누적이라 실제론 드묾). typecheck(web) 통과. **미배포**(빌드/배포 별도).

### v0.0.90 — 2026-06-26 추천 deps 공용화 + INF usernorm 적용 (구조개편 Phase 3-3/4, 미배포)
- [recommendCore.ts](src/renderer/src/recommendCore.ts) `createRecCtx`: 자체 helper 6개(`buildRatingMap`/`buildEreterMap`/`buildZasaMap`/`buildZasaAvgByGameLv`/`buildPatternsTitleMap`/`buildTextageSeriesByNorm`)를 **삭제**하고 gist `recommend.js` 의 공용 `buildRecommendDeps`(웹 canonical) 호출로 교체. deps 산식이 웹과 통일(ratingMap estEc/estHc 필터, zasaAvgByGameLv = ratings+zasa 합산).
- **weaknessPopMean 신규 로드·주입** — `loadRecLibs` 에 `weakness-popmean.json`(웹과 동일 gist) fetch 추가, `RecCoreLibs` 타입 + `createRecCtx` 가 `createContext` 에 주입. 그동안 INF 만 누락돼 raw vec 으로 돌던 ③④ 추천에 **usernorm 정규화(`normalizeWeaknessVec`) 적용** → 웹과 동일 산식.
- **⚠️ INF 추천 결과 변동(의도)** — population/density 편향 제거 + usernorm shape 반영. 대표 측정: 고수 HC 곡집합 9/10·순위 재배열, 저별 EC/연습 큰 변동. 옛 raw vec → 웹과 동일한 usernorm 으로의 **의도된 개선**.
- typecheck(node+web) 통과. ⚠️ gist `recommend.js`(`buildRecommendDeps`) 배포 선행 필수. **미배포**(빌드/배포 별도).

### v0.0.89 — 2026-06-25 원격모드 실시간 push 트리거 수정 (미플레이→플레이 누락)
- **증상**: 원격모드(오소리웹 ?remote)에서 곡을 쳐도 카드 값이 안 바뀜. 특히 **미플레이곡을 플레이**(exScore 0→11 등)해도 갱신 안 됨. SSE 캡처 결과 `me:update` 0건(= INF 가 push 자체를 안 함) 확인.
- **원인**: `src/renderer/src/App.tsx` 의 원격 setUser push 트리거(sig)가 `unclassifiedCharts`(rated 미등재 DP 차트)를 **개수만** 추적하고 exScore/lamp 변동은 안 봄. 미플레이→플레이는 개수 불변(이미 NP 행 존재)이라 sig 동일 → push 생략.
- **수정**: sig 를 **"tsv 값 변동 감지"** 로 변경 — rated DP + unclassified DP + SP **모든 차트의 exScore 합 + lamp 합**을 추적. 한 곳이라도 바뀌면 push(미플레이→플레이/fail/클리어/기록갱신 전부). 동일 내용의 idle 재기록(Reflux ~2초 주기)은 sig 동일 → skip(2.6MB `/api/me` 폭주 방지).
- 웹 측 동반 수정(별도 배포): 원격 실시간 값 **in-place 갱신(리렌더 제거, 추천 폴더 보존)** + **DBR 추천 원격 작동**(`os_pattern_score` supabase 보강).

### v0.0.88 — 2026-06-25 곡명 norm 을 normTitle 마스터에서 직접 import (손복제 제거)
- `src/shared/match.ts` 가 들고 있던 `TITLE_ALIASES`/`NORM_OVERRIDES`/`basicNorm`/`norm`/`denorm` **손복제를 제거**하고, normTitle 마스터(ohSorryRating/modules/normTitle.js)의 동기 사본을 import 해 재노출.
  - 신규 `src/shared/normTitle.js` — 마스터 바이트 동일 사본(4번째 동기 대상). 타입은 옆 `src/shared/normTitle.d.ts`(UMD → default export 선언, tsc 가 .js 본체 미컴파일).
  - `electron.vite.config.ts`: UMD(`module.exports`) 를 Rollup 이 CJS→ESM 변환하도록 `commonjsOptions.include` 에 `normTitle.js` 추가(main·renderer).
  - `ohSorryAdmin/scripts/syncNormTitle.js` TARGETS 에 INFOhSorry 사본 추가 → 이제 `node scripts/syncNormTitle.js` 한 번이면 4곳(레이팅·본체·어드민·INF)이 동일 norm.
- **효과**: 그동안 match.ts 손복제에 별칭이 누락돼 곡이 중복 생성되던 문제 근절. 예: `Lagrangian Point ?`(인코딩 깨짐)·`Lagrangian Point 0`(숫자) → `Lagrangian Point Ø` 별칭이 이제 INF앱에도 적용돼 정본(textage `lagrang0`)으로 매칭. (이미 생성된 DB 중복행은 ohSorryAdmin `mergeLagrangianDup.js` 로 별도 병합.)
- norm 결과값 자체는 마스터와 동일 — 동작 회귀 없음. typecheck(node+web) + build 통과.

### v0.0.87 — 2026-06-25 TSV 전곡 songs 마스터 등록 + INF 비트 보정 (미플레이 신곡 노출)
- 기존엔 곡을 **플레이해야만**(exScore>0) `ensure_song` 으로 supabase `songs` 마스터에 등록·INF 비트 갱신됐음 → 미플레이 신곡, 그리고 "기존 AC 곡이 INF 에 새로 수록된 경우"가 플레이 전까지 누락. 이제 TSV 에 보이는 곡은 플레이 무관하게 등록되고 INF 비트도 켜짐.
- `src/renderer/src/App.tsx`: `allTsvCharts` memo 추가 — `extractCharts(rows, { slots: [...DP_SLOTS, ...SP_SLOTS] })` 에서 INFINITAS 미수록(`notInInf`) 채보만 제외한 TSV 전곡. `uploadProfile` 입력 + `uploadStateRef` 에 연결.
- `src/renderer/src/supabaseSync.ts`: `UploadInput.allTsvCharts` 추가. `uploadProfile` 에 **곡 등록 패스** 신설 — 곡 단위로 일반채보(`p_ac=2`)/LEG채보(`p_legen=2`) 비트 집계.
  - 판정 기준 = "있나?" 가 아니라 **"필요한 INF 비트가 켜져 있나?"**. 후보 중 누구도 `ac&2`(또는 `legen&2`)가 없으면 `ensure_song` 호출 → 비트 OR. 동명이곡은 INF 행이 이미 `ac&2` 라 AC 행을 건드리지 않음.
  - 비트 OR 은 `ensure_song` 이 `textage_song_id` 기준 `ON CONFLICT`(또는 NULL-textage 행 title 매칭)으로 처리 → 기존 행 갱신, 신규 행 안 만듦(중복 안전). 반환 `song_id` 로 `songMap` 갱신해 scores 루프 중복 RPC 방지. `callEnsureSong` 헬퍼로 RPC 호출 일원화.
- **점수(scores) 업로드는 불변** — 여전히 `exScore>0` 인 플레이한 곡만 적재. 이번 변경은 "곡 존재" 등록 + INF 비트 보정만 확대.
- 평상시(모든 INF 비트 이미 셋) 네트워크 호출 0건, 신곡/INF 신규수록 곡 들어온 직후 주기에만 등록 발생. 건수는 콘솔 `[supabaseSync] songs 마스터 곡 등록 (TSV 전곡) — 신규 N건 / INF비트 보정 M건` 로그로 확인.

### v0.0.86 — 2026-06-24 변종 채보(AC≠INF) INF 별값 차용 차단
- 같은 곡명+diff 인데 AC 재수록 ≠ INF/구 로 채보가 2개인 변종 9곡에서, INFINITAS 가 쓰는 INF/구 채보(★7~9)에 ohSorryRating 의 AC 채보(★11/12) rating/zasa 가 잘못 붙던 문제 수정. 예: ミッドナイト堕天使 ANOTHER 가 INFINITAS ★9 인데 AC ★12 별값을 물던 것.
- 신규 `src/shared/variants.ts` — 변종 9곡 `isVariantTitle`(정본 ohSorryAdmin/variant-map.json).
- `src/renderer/src/App.tsx` `dp12Match`: ratingData↔TSV 의 `norm(title)|diff` 조인에서 변종이고 유저 TSV 채보의 in-game level 이 AC rating 의 gameLevel 과 다르면(=INF 채보) AC rating/zasa 부착을 건너뜀 → 미분류(unclassified)로 처리. 미분류 경로의 zasa★ 도 gameLevel 불일치 시 차단. DP11/DP12 격자는 in-game level 추출이라 INF 변종(★7~9)이 원래부터 제외됨.
- `src/shared/types.ts`: `ZasaChart.gameLevel?` 추가(변종 가드용).
- 비변종 곡·레벨 일치(AC) 채보는 동작 변화 없음. 별값 파이프라인(ohSorryRating) 은 3단계에서 AC 채보 데이터 정화 완료(INF 변종 점수 분리).

### v0.0.85 — 2026-06-23 패턴 피처 28→36 업로드 (겹계단/계마/양손계단)
- `src/renderer/src/Analysis.tsx`: `upsertFeatureScore` 를 supabase `upsert_user_feature_score` **37-arg(text + 36 numeric)** 로 확장. 기존 28 인자 뒤에 신규 8 append — `p_os_double_stair_l/r`, `p_os_keima_l/r`, `p_os_hstair_onehand/sync/sameshape/diffshape`. 분석탭 진입 시 `user_ohsorry_radars` 의 신규 8 컬럼(겹계단/계마/한손·쌍계단)까지 채움.
- 신규값은 gist `calcWeakness.js`(36 UPSERT_FEATS) + `feature-scores-slim.json`(36키) 로 산출 — 둘 다 배포 완료. payload 직전 `window.__OHSORRY_DEBUG_FEAT` 켜면 신규 8값 콘솔 로그.
- 기존 28 인자 순서/계산 불변. supabase 측은 37-arg RPC(신규 8 = DEFAULT NULL) 적용 완료라 구버전 호출도 호환.

### v0.0.84 — 2026-06-22 원격모드 오소리웹 루트 마운트 (패스 라우터 호환)
- `http-server.ts`: 오소리웹을 `/osr/` 하위가 아닌 **서버 루트에 마운트**. 오소리웹이 해시 라우터→패스 라우터로 전환되면서 `<base href="/">` + 루트 기준 절대경로(`/user/*`, `/readme-page.js` 등)를 쓰게 돼, `/osr/` prefix 하위에선 진입 스크립트/자산이 루트로 빠져 **앱이 아예 안 뜨던 문제** 수정.
- 새 라우팅 우선순위: ① `/api/ipc`·`/api/events`·`/api/me`(INF API 최우선) → ② `/index.html`(exact)·`/assets/*`(INF 자체 원격제어 화면, 로컬 `out/renderer`) → ③ `/osr`·`/osr/*`(레거시 → 같은 경로의 루트 등가물로 302, 쿼리 보존) → ④ 그 외 전부(`/`, `/user/*`, `/grid/*`, `/docs`, 정적 JS/CSS)는 오소리웹 `serveOsr`.
- `GET /`: `remote` 쿼리 없으면 `/?remote` 로 302(IP:3000 만 쳐도 원격 본인카드 + `REMOTE_MODE` 보장), 이미 `?remote` 면 리다이렉트 안 함(루프 방지).
- `serveOsr`: 루트 마운트에 맞춰 선행 슬래시만 제거. 확장자 없는 SPA 라우트(`/user/*` 등, vercel rewrites 가 index.html 반환)는 `content-type` 을 `text/html` 로 명시 — octet-stream 기본값으로 덮여 브라우저가 다운로드하던 회귀 방지.
- 충돌 없음 확인: 오소리웹은 `/api/`(→`services/`)·`/assets/` 를 안 쓰고, INF renderer 는 클라이언트 라우팅(react-router/pushState) 미사용. 오소리웹(`<base href="/">`) 변경 없음.

### v0.0.83 — 2026-06-20 원격모드 setUser 진단 빌드 (임시 로그)
- `App.tsx`: 게임 껐다 켜면 `/api/me` 가 `no remote user yet`(setUser 0회)으로 막히는 원인 추적용 **임시 진단 로그** 추가. setUser effect 의 각 단계(browser-remote / profile 없음 / iidx 형식 / 출처ID 불일치 / dp12 미준비 / sig 중복 / PUSH)에서 어디서 멈추는지 devtools 콘솔에 `[setUser진단]` 1줄 출력(같은 사유 연속은 1회만).
- **동작 변화 없음(로그만).** 정적 분석으로 4개 가드가 모두 모순이라 런타임 값이 필요 → 이 빌드로 게임 재시작 재현 후 콘솔 메시지로 원인 확정, 다음 버전에서 정밀 수정 + 로그 제거 예정.
- 확인법: 게임 껐다 켠 뒤 INF devtools 콘솔에서 `[setUser진단]` 메시지 1줄 확인.

### v0.0.82 — 2026-06-14 원격모드 루트 자동 진입 (IP:3000 → /osr/?remote)
- `http-server.ts`: 루트(`GET /`) 접속을 `/osr/?remote` 로 302 리다이렉트. 폰/PC2 에서 `http://PC-IP:3000` 만 쳐도 바로 오소리웹 원격 카드(본인 실시간, `/api/me`)가 뜬다. (이전엔 `/osr/?remote` 전체 경로를 직접 입력해야 함 — v0.0.77.) INF 자체 renderer 원격제어 화면이 필요하면 `/index.html` 로 직접 접근.

### v0.0.81 — 2026-06-14 SP10~12 기록 supabase 적재 (play_style:0)
- `supabaseSync.ts`: `uploadProfile` 에 `spCharts` 입력 추가 → SP 채보 중 **gameLevel 10·11·12** 만 추려 `upsert_scores` 에 **`play_style:0`** 으로 함께 전송(played_version=0 INF, song_id 는 곡 단위라 DP 와 공유, songs 미등록 곡은 skip). dedup 키에 play_style 포함(SP/DP 클라단 충돌 방지). `ScoreRow` 에 play_style 필드, DP 행은 play_style:1 명시.
- `App.tsx`: 3분 주기 업로드 `uploadStateRef` 에 `spAllCharts` 추가 → 최신 SP 기록으로 업로드. (오소리웹 DP 화면은 RPC 의 play_style=1 필터로 SP 안 섞임 — ohSorryAdmin sql/04·05.)

### v0.0.80 — 2026-06-14 원격모드 setUser push dedup (카드 무한 재렌더 수정)
- `App.tsx`: 원격모드 실시간 setUser effect 가 `profile`(useProfile, 매 렌더 새 객체) 의존으로 **매 렌더 fire → setUser 폭주 → SSE me:update 폭주 → 오소리웹 카드가 계속 재렌더**되던 문제. 내용 시그니처(iidx·star·charts 길이/exScore합·SP 길이·tier)로 dedup — 실제로 바뀔 때만 push.

### v0.0.79 — 2026-06-14 /osr 프록시 네트워크 우선(stale 웹 수정)
- `http-server.ts` `serveOsr`: **캐시 우선 → 네트워크 우선**으로 변경. 매 요청마다 cache-bust 쿼리(`?t=`)로 오소리웹을 받아 항상 최신 서빙, 네트워크 실패 시에만 디스크 캐시 fallback. (이전엔 캐시가 있으면 영원히 stale, 또는 CDN edge 가 옛 파일을 캐시해 새 배포(SP 토글·본인행 핀 등)가 폰에 안 뜨던 문제.) `OSR_ORIGIN` 을 정본 도메인 `ohsorry.iidx.in`(vercel.app 은 여기로 308)로 직접 지정해 리다이렉트 라운드트립 제거.

### v0.0.78 — 2026-06-14 원격모드 ⑤본인 카드 진입 + ⑥SSE 실시간 갱신 + SP 데이터 토대
- **SP 데이터 노출(원격모드)** — `remoteUser.ts`: `spChartToJson` + `buildRemoteUser(…, spCharts, spTier12)` 로 `/api/me` 에 `sp_charts_json`(친 모든 SP 채보, DP charts_json 과 동일 형식 + playStyle:'SP') + `sp_tier12`(SP12 서열표) 추가. `App.tsx`: `spAllCharts`(전 레벨/시리즈 SP 플레이 채보) + setUser 에 spTierData 전달. 소스 비종속 설계 — 추후 오소리본체가 supabase 에 SP 백필(play_style 컬럼) 시 같은 필드 재사용. (오소리웹 SP 모드 UI 는 ohSorryWeb CHANGELOG.)
- **⑥ SSE 실시간 갱신** — `http-server.ts`: `setupSseBroadcast` 에 `notifyMeUpdate()`(SSE `me:update` 이벤트) 추가, `startHttpServer` 가 이를 반환. `index.ts`: `remote:setUser` IPC 가 호출될 때마다 `me:update` broadcast → PC2(오소리웹 `?remote`)가 보고 있는 본인 카드를 새로고침 없이 조용히 다시 그림.
- **⑥ 실시간 push 분리** — `App.tsx`: 원격모드 본인 카드(`setUser`)를 3분 supabase 업로드 타이머에서 떼어내 **dp12(별값/매칭) 재계산 즉시** push 하는 별도 effect 로 이동. 플레이 직후 곧장 반영(이전엔 최대 3분 지연), supabase 업로드는 그대로 3분 주기.
- (⑤ 본인 카드 자동 진입 / 유저 목록 최상단 핀 / 조용한 제자리 갱신 UI 는 오소리웹쪽 변경 — ohSorryWeb CHANGELOG 참고.)

### v0.0.77 — 2026-06-14 원격모드(LAN 로컬보드) 오소리웹 카드 — 본인 실시간 표시
- LAN 원격모드(`http://PC-IP:3000`)에서 INF 자체 UI 대신 **오소리웹 카드**를 띄우고 본인 플레이데이터·별값을 **실시간** 표시 (매번 오소리웹→INF 포팅을 없애고 UI 를 오소리웹 단일 소스로).
- `http-server.ts`: `GET /api/me`(renderer 가 계산한 별값 + charts_json 을 로컬 실시간 노출) + `/osr/*` 오소리웹 서빙(vercel 캐시/프록시 — 오프라인 캐시 A + 최신화 B). `remote:setUser` IPC 로 renderer→main user push.
- `remoteUser.ts`: INF 로컬값(별값 `StarResult` + `RecInputChart[]`) → 오소리웹 `user` 객체 어댑터(charts_json rename). `App.tsx` 가 supabase 업로드 시점에 함께 push.
- 사용: 폰 등 원격 클라이언트 → `http://PC-IP:3000/osr/?remote` → 오소리웹 + 본인 카드. (오소리웹은 `?remote` 일 때만 `/api/me` 분기 — 일반 사용자 무영향.)

### v0.0.76 — 2026-06-13 tracker.tsv 실시간 reload + 문서 구조 개편
- `tracker.tsv` 변경 시 **실시간 reload**(debounce 400ms) 부활 — UI 곡 표/별값을 즉시 갱신. Supabase 업로드는 3분 주기로 분리(이전엔 3분 timer 가 읽기+업로드를 함께 처리). 옛 ID 오업로드는 `rowsSourceIidxIdRef` 태깅 + 업로드 가드가 그대로 방어.
- 문서: README 를 앱 사용법 중심으로 정리, 개발 상세는 `docs/`(architecture / memory-reading / data-flow / ipc-reference) 로 분리, 변경 이력은 `CHANGELOG.md` 로 분리.
- 이번 릴리즈에 직전 미릴리즈 항목 포함 — patterns 레벨 구간 3분할 lazy 로드, offsets gist 연동(아래 항목).

### (미릴리즈) patterns 레벨 구간 분할 lazy 로드 (평소 11·12 만 fetch)
- gist patterns 를 레벨 구간 3분할(1112/0810/rest)한 것에 맞춰, 평소엔 `patterns-dp-1112`(1.8MB)만 fetch (기존 `patterns-all-slim` 7MB).
- `recommendCore`: 1112 기본 + `ensurePatternsLevel(libs, band)` 로 0810/rest 를 `libs.patterns` 에 in-place lazy 병합 (ohSorry / ohSorryWeb 과 동일 구조).
- `App`: 추천 baseStar<6 또는 약점 zasaMin<11 일 때만 하위 구간 lazy 로드 후 recCtx 재생성. 평소(11·12)엔 미발생.
- `Analysis` / `PlayData`: 약점 분석은 고렙 기준이라 1112 로 충분 (lazy 불필요).

### (미릴리즈) offsets gist 연동 — Reflux + 프로필 메모리 offset 원격 관리
- gist `offsets.json` 한 파일로 **Reflux offsets + 프로필(djName/iidxId/단위) 메모리 offset** 통합 관리. INFINITAS 패치 시 gist 만 갱신하면 양쪽 자동 반영(재빌드 불필요).
- `main/offsetsRemote.ts` 추가 — gist `offsets.json` fetch+캐시 (`{ version, reflux, profile }`).
- `reflux.ts` `ensureOffsetsFile` 버전비교 후보에 gist 추가 → `max(디스크, olji master, gist, 번들)`.
- `useProfile` 이 gist profile offset 을 기본값으로 사용 (사용자 저장 > gist > `profileOffsets.ts` 상수 fallback).
- gist: `OhSorry-DP/30c3ba6…/offsets.json`. (MemoryScanner 수동 스캔 보조 UI 는 코드 상수 유지)

### 0.0.75 — Reflux offsets 자동 갱신 (게임 패치 시 앱만 켜면 복구)
- 게임 패치로 메모리 offset 이 이동하면 olji/Reflux master 가 따라잡기 전까지 라이브 트래킹(곡/점수)이 깨지던 문제 해소.
- 최신 offsets 를 앱에 **번들**하고, 앱 시작(startAll)마다 **디스크 / olji master / 번들 버전을 비교**해 디스크가 구버전이면 자동으로 최신 덮어쓰기. olji 가 더 최신이면 olji 우선(버전비교 우선).
- offsets 가 실제로 갱신되면 Reflux 를 **재시작**해 새 offset 을 다시 읽도록 처리.
- 현재 번들: `P2D:J:B:A:2026060300`(6/3 INFINITAS 패치). 이후 패치 시 reflux.ts 의 `BUNDLED_OFFSETS` 갱신.

### 0.0.74 — 별값(★) 파이프라인 v3.4.0 교체 + RECENT DP/DBR 토글
- **별값 파이프라인 v3.4.0(onlyOSR + toEreter) 전면 교체**
  - 별값 계산을 본체 v3.4.0(core 0.0.368) 방식으로 통일 — gist `onlyOSR.js` + `onlyOSRtoEreter.js` 2개 lib 의 `inferEreter` 단일 호출로 표시 별값(ereterStar)과 추천 base 를 산출.
  - 옛 다단계 파이프라인 **완전 제거**: osr / OSR13.5+ / oldOSR / adopt 4-lib + `estimateStar` / `calc-osrating` / `star-estimator` / `adopt`. gist lib 가 UMD(`require`) 참조로 eval 되며 `require is not defined` 로 별값이 N/A 되던 문제 해소. (의존 lib 로딩은 recommendCore 의 `loadGistModule` 로 일원화)
  - 추천곡 base = 표시 별값(ereterStar) 사용. dp12Match / 추천 / 업로드 경로는 그대로 유지.
  - (보류) supabase `native_star` 업로드 정렬 — RPC `upsert_user` 시그니처 확인 후 후속.
- **RECENT 탭 DP/DBR 토글 추가** (오소리웹 동일)
  - 헤더 우측 `DBR` 버튼 — OFF: DP(일반)만, ON: DBR(배틀, `played_version=-10`)만. 그동안 DP 탭에 DBR 기록이 섞여 보이던 문제 해소.
  - DBR 모드는 DBR 난이도(dbr-inf-recommend.json) 표시 + 그 기준 정렬, EX 2채보 합산 보정(djLevel/등급차를 노트수×2 기준 재계산), prev 는 같은 시즌(-10)만 비교.
- Reflux offsets `P2D:J:B:A:2026060300`(6/3 INFINITAS 패치) 반영 + `profileOffsets.refluxVersion` 갱신 (djName/iidxId 메모리 offset 은 변동 없어 유지).

### 0.0.73 — 서열표 곡 클릭 시 플레이데이터에서 자동 검색·선택(점프)
- 0.0.72 에서 서열표 곡 클릭 시 검색창에 곡명 **입력**까지만 됐는데, 이제 **드롭다운 결과를 자동 선택해 해당 곡으로 점프**(폴더 열림 + 스크롤 + 하이라이트)까지 수행.
- 곡 마스터 / 검색 인덱스 로딩 전 클릭이면 대기했다가 준비되는 즉시 실행. `norm()` 매칭으로 곡을 찾고 기존 검색 선택 동작(`onPickSearch`)을 그대로 재사용.

### 0.0.72 — 서열표 곡 클릭 → 플레이데이터 점프 + 검색 정규화
- **GRID 서열표(DP/SP 전부) 곡명 클릭 → PLAYDATA 탭으로 이동** — 기존 DP 차트뷰어 점프 대신 플레이데이터로 통일. 클릭한 곡의 slot 접두사(DP/SP)로 **플레이데이터 토글(SP/DP) 자동 전환 + diff 필터 자동 맞춤 + 검색창에 곡명 입력**(드롭다운 표시 → 항목 클릭 시 해당 곡으로 점프).
- **플레이데이터 검색 `norm()` 정규화 매칭** — 공백/특수문자/전각 차이를 무시해, 서열표에서 넘어온 곡명도 마스터 곡명과 정확히 매칭. raw 부분일치도 fallback 으로 유지.

### 0.0.71 — 계정 전환 시 옛 점수 잘못 업로드 버그 수정
- **A→B 계정 전환 감지 추가** — INF오소리를 켜둔 채 게임만 다른 IIDX 계정으로 다시 켰을 때, 기존엔 `iidxId` 가 5초 이상 null 로 지속될 때만 정리해서 A→B 직접 전환은 누락 → 옛 ID 의 TSV 점수가 새 ID 로 잘못 업로드되던 문제. 이제 prev/now 가 둘 다 유효 13자 ID 인데 서로 다르면 **즉시** rows/tsv 비우기 + 재업로드 활성화.
- **rows 출처 ID 태깅 + 업로드 게이트 (이중 안전장치)** — TSV read 시점의 live ID 를 기록(`rowsSourceIidxIdRef`)하고, 업로드 직전 *출처 ID ≠ 현재 ID* 면 업로드를 건너뜀(새 Reflux 덤프 대기). 비동기 업로드 도중 ID 가 바뀌는 경쟁 상황까지 차단.

### 0.0.70 — RECENT 탭 렉 개선 + 추천 탭 UI 정리
- **RECENT "오늘(라이브)" 박스 렉 해소** — 기존엔 supabase latest(DB) 도착 전에 플레이한 모든 차트를 먼저 렌더했다가, DB 도착 후 변동 곡만 필터링해 재렌더 → 큰 목록을 그렸다 지우며 렉.
  - `latestLoaded` 플래그 추가 → **DB 로드 완료 후에만** 변동 곡을 계산해 단일 렌더. 로드 전엔 "불러오는 중..." 표시.
  - `latestIdx === null` 의 "로딩 중" vs "오프라인 실패" 를 구분 — fetch 실패 시엔 기존처럼 TSV-only 전체 목록 fallback 유지.
- **연습곡 카드 헤더 정렬 수정** — 리롤(↻) 버튼을 `(N곡)` 카운트 바로 뒤로 옮기고, ☆ 별값 범위 입력을 헤더 오른쪽 끝으로 정렬(`margin-left:auto`).
- **연습곡 해시태그 줄 좌우 배치** — 곡 클릭 시 펼쳐지는 줄에서 해시태그는 왼쪽, 목표 EX스코어는 오른쪽 끝에 정렬.
- **연습곡 목표 rate 라벨** — 목록의 목표값을 `66.7%` → `목표 66.7%` 로 표기.
- **배치 추천 ON/OFF 토글 추가** — 추천곡 영역 헤더의 `복습곡 포함/제외` 토글 왼쪽에 동일 스타일로 `배치 ON / 배치 OFF` 토글 신설. 코어 `setLayoutMode` 연동(ON=8 배치 중 최적 배치 기준, OFF=정규 배치). 기본 ON.

### 0.0.69 — GRID 탭에 SP ☆12 서열표 추가 (외부 ☆12参考表 하드/노마게 tier)
- **GRID 탭에 `SP12` 탭 신설** — 외부 구글 시트 "☆12参考表" 의 간이표(簡易) 를 런타임에 published HTML 로 fetch → 파싱 → `userData/sp-tier-12.json` 캐시(TTL 24h, fetch 실패 시 stale 캐시 fallback).
  - 표 안 **하드 / 노마게 토글** — 하드(ハード) 기본, 누르면 노마게(ノマゲ) 클리어 난이도 tier 로 전환.
  - tier 그룹 = `S＋ ~ F` 문자 등급(어려운 → 쉬운). DP 서열표의 그룹/스택드 바/정렬/캡처 UI 재사용.
  - 난이도는 슬롯 색으로 구분(NORMAL 하늘 / HYPER 금색 / ANOTHER 기본 / LEGGENDARIA 마젠타), LEGGENDARIA 는 곡명 앞 `†` 표시. 시트에서 곡명이 빨강인 곡은 **개인차/주의곡** 으로 각 tier 그룹 맨 아래에 모아 `개인차` 라벨로 구분 표시.
  - 매칭 범위: INFINITAS 수록 SP ☆12 차트만 (아케이드 전용곡 제외) — 기존 DP 서열표와 동일하게 플레이 데이터 기반.
- `main/spTier.ts`(fetch+파싱+캐시) 신규 + `sptier:get/status` IPC + preload `spTier` 노출.

### 0.0.68 — 추천곡 리롤 변동성(코어 풀+계층 랜덤) + 클리어 시 자동 채움 복구 + 클리어/연습곡 INF 미수록 필터
- **추천 산출을 코어 recommend.js(v0.0.9) 로 완전 일원화** — `recsFromCore`(결정적) 를 `buildRecsWithPool` 기반 picked/pool state 로 재배선.
  - **리롤** = 코어 풀(클리어 30곡 / 연습곡 60곡)에서 계층 랜덤(상위 4 / 중간 3 / 하위 3) 재추출 → 누를 때마다 곡 변동. 연습곡 카드에도 리롤 버튼 추가.
  - **클리어 시 자동 채움 복구** — picked 에서 클리어된 곡 제거 + pool 에서 refill (`refreshRecs`). 그동안 코어 결정적 결과라 안 되던 동작 복구.
- **INF 미수록 차트 필터** — 연습곡(`isInfChartInSeries`) + 클리어 추천(`allCharts` 선필터) 모두 `service-status.json` 의 `notInINF` + supabase `songs.ac/legen` 기준으로 제외. Reflux 에 데이터만 있고 실제 INFINITAS 미노출인 차트 / INF 미수록 LEGGENDARIA 제거.
- `shared/recommend.ts` 의 옛 로컬 추천 알고리즘 제거 (타입 + refresh 보조 함수만 유지) — 추천 알고리즘은 코어 recommend.js 한 곳에서만 관리.

### 0.0.67 — 탭 재편 (RECENT / PLAYDATA / RECOMMEND / GRID / ANALYSIS) + 연습곡 추천 카드 + 본체 추천 알고리즘 100% 통합
- **탭 재편** — 기존 단일 DP 탭 + dp12 → 5개 탭으로 분리:
  - `RECENT` ([Recent.tsx](src/renderer/src/Recent.tsx)) — 신규. 세션별 최근 플레이 기록 + 램프/DJ 레벨 변동 시각화. ohSorry 본체 게스트 페이지와 동일 표 형식.
  - `PLAYDATA` ([PlayData.tsx](src/renderer/src/PlayData.tsx)) — 신규. 시리즈 폴더 아코디언 (HTML exclusive accordion) + 검색 네비게이터 + 곡 단위 표 + SP/DP 토글 (지금은 hidden, 로직만 보존) + 배치 추천 토글 (gist `calcWeakness` 의 `chartStrengthMatch8Way`).
  - `RECOMMEND` — 기존 DP 탭의 추천곡 영역만 분리. 4번째 카드 추가 (아래).
  - `GRID` — 기존 dp12 서열표를 별도 탭으로. 제목 + zasa / ereter 출처 안내.
  - `ANALYSIS` — 기존과 동일.
  - default tab = `playdata`.
- **연습곡 추천 카드 (RecCard 4번째)** ([App.tsx](src/renderer/src/App.tsx)) — gist `recommend.js` 의 `buildWeaknessRecs` 결과를 기존 RecCard 디자인 그대로 표시:
  - 헤더 우측 인라인: `☆ [min] ~ [max]` zasa★ 범위 number input (5.9~12.7 clamp, placeholder 가 본체 `practiceZasaDefault` = 최대 클리어 zasa-1 ~ 최대 클리어 zasa).
  - 토글 줄: 패턴 (건반/CHARGE/SCRATCH/SOF-LAN) / N곡 / 손 (양/좌/우) / 강도 (가볍게/중간/강하게) — 너비 통일 + 우측 정렬.
  - 행: ★ 대신 **목표% (rate)** + 클릭 시 해시태그 줄에 `현재 EX → 목표 EX (목표 DJ Level)` + #해시태그.
- **본체 추천 알고리즘 100% 통합** ([recommendCore.ts](src/renderer/src/recommendCore.ts)) — 신규 helper. gist 의 `recommend.js` / `calcWeakness.js` / `normTitle.js` / `patterns-all-slim.json` / `rate-reference-slim.json` / `feature-scores-slim.json` / `textage-meta.json` / `series-name.json` 병렬 fetch + `createRecCtx({rows, ratingData, zasaData, ereterData})` → `recommend.js` 의 `createContext(deps)` 호출. EC/HC/EXH/weakness 모두 본체와 동일 결과.
  - 기존 INFOhSorry 자체 알고리즘 ([shared/recommend.ts](src/shared/recommend.ts)) 의 `buildRecs / buildExhRecs` 는 fallback 으로 유지하지만 1차 결과는 gist `recommend.js` 사용. EXH 추천이 본체와 다르게 안 뜨던 회귀 해소.
- **TSV safety guard** ([reflux.ts](src/main/reflux.ts) / [api.ts](src/renderer/src/api.ts)) — Reflux 의 tracker.tsv 가 옛 IIDX ID 의 데이터를 남긴 채 새 ID 로 로그인 시 supabase 에 옛 ID 데이터가 잘못 업로드되던 버그. memory scan 이 IIDX ID 변경 감지 → `truncate` (unlink 아닌, Reflux 의 watch handle 보존) 로 tracker 초기화.
- **로딩 스피너** — gist `calcOhsorryCore` 의 `compute()` 와 ohSorryWeb `renderProfileInto` 에 fixed top-right 회전 spinner 추가 (eagate 호환 — light host 는 transparent 배경).
- **해시태그 토스트 테마 분기** — gist `ohsorryRender.js` — `eagate.573.jp` 는 transparent 배경, 그 외 dark `#2a2a2a`.
- **곡명 클릭 DP 점프 비활성화 (RECENT)** ([Recent.tsx](src/renderer/src/Recent.tsx)) — RECENT 행 클릭 시 DP 탭 점프하던 동작 제거. role/tabIndex/onClick 모두 빠짐.
- **카드 그리드 wrap** — `repeat(3, minmax(0, 1fr))` → `repeat(auto-fit, minmax(360px, 1fr))`. 너비 < 360px 면 다음 줄로.

### 0.0.66 — supabase upsert_user_feature_score 28 dim 시그니처 매칭 (silent fail 해소)
- 배경: 2026-05-27 [migration_mirror_features.sql](../ohSorryAdmin/sql/migration_mirror_features.sql) 로 `user_ohsorry_radars` 에 18 dim (mirror 영향 STAIR_UP/DN_L/R + K1~K7 손별) 추가 + `upsert_user_feature_score` RPC 시그니처 11 → 29 인자 확장. 클라이언트 (INFOhSorry / ohSorry dbConn) 가 옛 11 인자만 보내서 PostgREST 가 함수 매칭 실패 (PGRST202) → silent catch 로 묻혀 user_ohsorry_radars 가 빈 채로 남던 버그.
- fix [Analysis.tsx](src/renderer/src/Analysis.tsx) `upsertFeatureScore` — 인자 11 → 29 확장. 새 18 dim (`p_os_stair_up_l/r`, `p_os_stair_dn_l/r`, `p_os_k1_l/r ~ p_os_k7_l/r`) 추가. vec 자체는 gist `calcWeakness.js` 의 `computePatternScoreVec` 가 새 `UPSERT_FEATS` (28 dim) 로 반환 — INFOhSorry 는 lib 갱신만으로 vec 28 dim 자동 (별도 변경 X).
- 짝 변경 (gist): `dbConn.js v0.0.410` (FEATS 28 + 29 인자 + `make_grid_data` 페이지네이션), `calcWeakness.js` (`UPSERT_FEATS` 28 dim).

### 0.0.65 — supabaseSync 가 ensure_song 호출 시 textage-meta lookup 으로 p_textage_song_id 전달
- 배경: songs cache stale 또는 norm 미세 차이로 옛 row 매칭 실패 → ensure_song 이 `series_no=99` 새 row 생성. 시간 지나면 누적되어 동명이곡이 series_no=99 로 분산.
- fix [supabaseSync.ts](src/renderer/src/supabaseSync.ts):
  - `TEXTAGE_META_URL` 상수 추가 — gist `c3da608.../textage-meta.json`.
  - `getTextageByTitle()` — textage-meta gist 한 번 fetch + cache. `norm(title)` → `textage_song_id` Map 빌드. 실패 시 빈 Map (= 기존 동작 fallback).
  - `ensure_song` 호출 직전 lookup → 매칭되면 `p_textage_song_id` 전달. RPC 의 `ON CONFLICT (textage_song_id)` 분기로 옛 row 와 자동 통합 → `series_no=99` 새 row 생성 안 됨.
- norm 동기화 [match.ts](src/shared/match.ts): `TITLE_ALIASES` 에 ohSorry normTitle v0.0.6 의 alias 추가 — `CROSSROAD ～Left Story～` (full-width tilde 변종), `Space Battleship S4TO ↔ S4TØ`, `メテオラ-meteor- ↔ メテオラ -meteor-` (공백 표기).
- 사전 조건: ohSorryAdmin `setup_song_master.sql` 의 `ensure_song(text, text, int, int)` 시그니처 (이미 적용됨).

### 0.0.64 — Analysis 탭 기여곡 표 곡 점수 = quantile score + 피처별 랭킹보기 토글 노출
- **기여곡 표 곡 점수 = quantile score** ([Analysis.tsx](src/renderer/src/Analysis.tsx)) — `FEATURE_SCORES_URL` 상수 추가, `useEffect` lib 로딩에 `feature-scores-slim.json` 같이 fetch (graceful) → `libsRef.current.featureScores` 저장 → `attachClickHandlers` opts 에 `featureScores` 전달.
  - 효과: Analysis 탭 기여곡 표의 곡 점수가 dbConn v0.0.407 백필과 같은 quantile score (0~100) 로 표시.
  - gist `analysisRender.js` v0.0.12 (`opts.featureScores` 지원) 와 짝.
  - fetch 실패 시 fallback (`c.pt`).
- **피처별 랭킹보기 토글 노출** ([Analysis.tsx](src/renderer/src/Analysis.tsx)) — ohSorryWeb 분석탭에 이미 있던 기능 (`analysisRender` v0.0.39+ 의 "랭킹보기" ↔ "스킬곡 보기" 인라인 토글) 이 INFOhSorry 에서는 `allUserScores` 미전달로 숨겨져 있던 회귀 해소.
  - `fetchAllUsersFeatureScores` 의 쿼리를 `user_ohsorry_radars` 직접 → `users` 테이블 + `user_ohsorry_radars` nested select 로 교체. `dj_name` 동시 fetch (랭킹 표 표시용).
  - `AllUserScoreRow` 타입에 `dj_name` 추가. state `allUserScores` 신설, percentile useEffect 에서 fetch 후 같이 `setAllUserScores`.
  - `attachClickHandlers` opts 에 `allUserScores` + `myIidxId` (하이픈 제거 — supabase 형식 일치) 추가 → "랭킹보기" 토글 자동 노출, 본인 row 강조.

### 0.0.63 — 분석탭 percentile 표시 (전체 유저 랭킹) + supabase upsert 형식 fix
- **percentile 계산 도입** ([Analysis.tsx](src/renderer/src/Analysis.tsx)) — `fetchAllUsersFeatureScores` (모든 user_ohsorry_radars 페이지네이션 fetch + 10분 cache) + `computeOsPercentilesFromList` (본인 myScore + allUsers → feature 별 `{ rank, total, percentile }`) 추가. 처음 1회 fetch + 10분 interval 자동 refetch. `opts.percentiles` 로 analysisRender 에 전달 → 분석탭 헤더 "X위 / Y명 · 상위 N%" 행 + 막대그래프 percentile 평균 대비 ± 표시.
  - 목록 UI 는 의도적으로 없음 (`allUserScores` 미전달) — analysisRender 의 "랭킹보기" 토글 버튼 자동 숨김. 순위 수치만 표시.
- **supabase upsert vec 형식 fix** ([Analysis.tsx](src/renderer/src/Analysis.tsx)) — 이전엔 `calcWeakness.calcUserWeakness` 의 잔차값 (-1~1) 을 그대로 `upsertFeatureScore` 에 넘김 → `user_ohsorry_radars` 컬럼이 다른 source (`backfill-pattern-score.js` / `ohSorry dbConn`) 의 chart_score 가중합 (0~1500) 과 형식 불일치 → INF user 의 헤더 score / percentile 부정확. 수정: `weaknessLib.computePatternScoreVec` (gist `calcWeakness.js` 신규 export) 호출 → backfill 과 동일 가중합 형식으로 upsert.
- gist `calcWeakness.js` 신규 함수들과 짝 — `computePatternScoreVec` (위) + `chartStrengthMatchByHand` / `chartWeaknessMatchByHand` (FLIP 배치 비교, 손 분리 vec `__vecL`/`__vecR` 활용 — 아직 호출처 0, 향후 사용).

### 0.0.62 — DP/SP 뷰어 페이징 추가 (렉 해소)
- [ChartTable.tsx](src/renderer/src/ChartTable.tsx) 가 전 row 한 번에 렌더하던 구조 → DOM 폭발로 렉.
- 페이징 도입: 페이지당 30/50/100곡 선택 (default 50), 표 하단에 페이저 UI (`«‹ N/M ›»`).
- 검색은 페이징 전 단계에 적용 → 검색어 입력 시 전체 row 에서 검색되고 그 결과만 페이징됨 (페이지 무관).
- 검색/필터/정렬/페이지사이즈 변경 시 자동으로 page=1 리셋.

### 0.0.61 — 분석탭 INF 필터 TSV 기반으로 전환 + supabaseSync 신곡 자동 등록
- **INF 필터 TSV 기반** ([Analysis.tsx](src/renderer/src/Analysis.tsx)) — 0.0.60 의 supabase `songs.ac/legen` 기반 필터는 데이터 정확도에 의존 (legen 값이 잘못 채워진 곡이 있어 LEGGENDARIA 미수록곡이 추천에 노출되던 회귀). TSV (INFINITAS 메모리 dump) 에 noteCount 있는 차트 = INF 수록이라는 정의로 전환 — `noteCountMap.has(title + '|' + diff)` 만으로 추천 필터. supabase 의존 제거, 정확도 100%.
- **supabaseSync 신곡 자동 등록** ([supabaseSync.ts](src/renderer/src/supabaseSync.ts)) — songs 마스터에 없는 INF 곡을 만나면 `ensure_song` RPC 자동 호출 → songId 받아서 cache + score row 작성. RPC 실패 시 graceful (기존처럼 unmatched skip). `autoEnsured` 카운트 로깅.
- 사전 조건: ohSorryAdmin/sql/setup_song_master.sql 의 ensure_song RPC 적용 (이미 적용됨).
- **norm 룰**: `shared/match.ts` 의 `TITLE_ALIASES` 에 `'CROSSROAD ~Left Story~' → 'CROSSROAD'` 추가 (INF 메모리 dump 가 부제목 포함하는 케이스).

### 0.0.60 — INF 수록 필터 LEGGENDARIA 차트 단위로 정확화 (`songs.legen` 활용)
- 0.0.59 의 `songs.ac & 2` 필터는 곡 단위만 판단 → "본곡은 INF 수록이지만 LEGGENDARIA 만 AC 전용" 케이스 (예: 鏡像都市 — `ac=3 legen=0`) 는 추천에 떠서 noteCount lookup 실패.
- fix: [supabaseSync.ts](src/renderer/src/supabaseSync.ts) songs cache 에 `legen` 컬럼 같이 fetch. `getInfChartChecker()` 시그니처를 `(title, chartName?)` 로 확장 — chartName === 'DP_LEG' 면 `legen & 2`, 그 외는 `ac & 2` 확인.
- [Analysis.tsx](src/renderer/src/Analysis.tsx) 의 `extraRecFilter` 도 `(c) => isInfChart(c.title, c.chartName)` 로 갱신.

### 0.0.59 — 분석탭 추천 INF 수록곡 필터 + 전 레벨 supabase scores 업로드
- **추천 INF 수록곡 필터** ([Analysis.tsx](src/renderer/src/Analysis.tsx)) — INF 유저 (iidx_id 첫 글자 알파벳) 면 supabase songs cache 의 `ac` flag (INF 비트 = 2) 활용해서 AC 전용 (INF 미수록) 곡을 추천에서 제외. 기존: AC 전용 곡이 추천에 떠도 INFOhSorry 의 TSV 에 없어서 noteCount lookup 실패 → "현재 → 목표 EXSCORE" 자리에 "목표 69%" 만 표시되던 회귀.
- **전 레벨 supabase 업로드** ([App.tsx](src/renderer/src/App.tsx)) — `tsvIdx` 빌드 시 `c.level !== 11 && c.level !== 12` 필터 제거 → lv1~10 / 13+ 차트도 supabase `scores` 테이블 업로드. m.charts (★ 추정 / 추천 풀) 는 `ratingData.ratings` 의 gameLevel===11||12 필터 별도 → 영향 없음.
- 의존: [supabaseSync.ts](src/renderer/src/supabaseSync.ts) 에 `getInfChartChecker()` export 추가 (songs cache 활용).
- 사전 조건: gist `analysisRender.js` 가 `extraRecFilter` 옵션 지원 (이미 push).

### 0.0.58 — Analysis 탭 HTML 빌더 gist 모듈화 (ohSorryWeb 과 공유)
- [Analysis.tsx](src/renderer/src/Analysis.tsx) 의 막대그래프 / 헤더 / 기여곡 / 추천곡 JSX 렌더링 로직을 모두 제거하고, gist 의 `analysisRender.js` (`window.OhsorryAnalysisRender`) 호출로 교체.
- 흐름: `attachClickHandlers(panelRef, opts, { onChartClick })` → 모듈이 panel 에 `innerHTML` + 클릭 위임. 곡 클릭 시 React 의 `onPickChart` 콜백 호출 (handlerRef 로 최신 props 참조).
- noteCount lookup 은 `noteCountResolver(songId, chartName, title, diff)` 로 추상화 — INFOhSorry 는 TSV `title + diff` 기반 lookup, ohSorryWeb 은 textage-meta `songId` 기반 lookup.
- 효과: 분석탭 UI 수정 시 gist `analysisRender.js` 한 번만 push 하면 ohSorryWeb + INFOhSorry 양쪽에 즉시 반영. INFOhSorry 측은 빌드/릴리즈 불필요.
- React 컴포넌트 코드 약 200줄 감소.

### 0.0.57 — Analysis 탭 React #310 (conditional hook) 검은화면 fix
- 0.0.55 / 0.0.56 에서 Analysis 탭 진입 시 lib 로드 완료 직후 검은화면 + 콘솔에 `Minified React error #310` (Rendered more hooks than during the previous render).
- 원인: [Analysis.tsx](src/renderer/src/Analysis.tsx) 의 `noteCountMap` `useMemo` 가 `if (!vecResult) return` early return 보다 아래에 있어서, 첫 렌더 (vecResult=null → early return) 와 다음 렌더 (vecResult 있음 → useMemo 호출) 의 hook 카운트가 달라짐.
- fix: `noteCountMap` `useMemo` 를 early return 위로 이동.

### 0.0.56 — Analysis 탭 gist fetch CSP 차단 fix
- 0.0.55 에서 Analysis 탭 진입 시 "Failed to fetch" 회귀.
- 원인: [src/renderer/index.html](src/renderer/index.html) 의 CSP `connect-src` 가 `'self' https://*.supabase.co http://localhost:*` 만 허용 → patterns / rateRef / calcWeakness / normTitle gist fetch 가 차단됨.
- fix: `connect-src` 에 `https://gist.githubusercontent.com` 추가.

### 0.0.55 — Analysis 탭 신규 + pattern vec supabase upsert + star upload 통합 (3분 주기) + ★ 클릭 재계산
- **신규 Analysis 탭** ([Analysis.tsx](src/renderer/src/Analysis.tsx)) — ohSorryWeb 분석탭 포팅.
  - mount 시 gist fetch (patterns-all-slim.json + rate-reference-slim.json + calcWeakness.js + normTitle.js)
  - SongChart (TSV) → calcWeakness chart 변환 (slot→diff, lamp→lampNum) + vec 계산 (rateRef 모드)
  - 막대그래프 (vec − userMean mix), feature 클릭 시 헤더 + percentile (supabase RPC `get_pattern_vec_percentiles`) + 기여곡 Top 5 (vRel 정렬) + 추천곡 Top 5 (vRel 회복량 + 자동 cutoff 단계 올림). TSV 의 noteCount 활용해서 "현재 → 목표 EXSCORE -차이" 표시.
  - 추천곡 풀: 사용자가 친 차트만 (TSV 안). NP 곡은 추천 X.
  - 곡 클릭 → DP 탭 + 해당 row 스크롤 (기존 `onPickChart` 재사용).
- **supabase pattern vec upsert** — `upsert_user_pattern_vec` RPC 호출. 처음 vec 계산 + 단일 timer 주기마다 (사전 조건: ohSorryAdmin `migrate_add_os_vec_columns.sql` + `setup_pattern_vec_rpc.sql` 적용).
- **단일 timer 통합** — `STAR_REFRESH_INTERVAL_MS` **1분 → 3분**. App 의 단일 timer 가 tsv 재로드 → star upload → vecRecomputeKey 증가 (Analysis 재계산 + pattern vec upsert) 순차처리. 별도 timer 제거.
- **★ 클릭 재계산** — [ProfileCard.tsx](src/renderer/src/ProfileCard.tsx) 의 `★X.XX` 클릭 시 tsv 재로드 트리거 (DB upload 없이 재계산만). 30초 cooldown (cursor `wait` + opacity 0.5). Browser remote 면 disabled.

### 0.0.54 — PC2 (LAN 원격) reflux 상태 실시간 push (SSE) + PC2 자동 업데이트 버튼 숨김
- **SSE**: 기존 PC2 의 `api.ts` 가 5초마다 `reflux:state` 를 polling → 곡 선택 진입 / tracker.tsv 갱신 시 최대 5초 delay.
  - `src/main/http-server.ts` 에 SSE endpoint `GET /api/events` (text/event-stream) 추가. `RefluxManager.on('state', ...)` 받아서 접속한 PC2 들에 broadcast. 연결 즉시 현재 state 1회 push (초기 sync). 15초 keep-alive ping (idle proxy 끊김 방지).
  - `src/renderer/src/api.ts` 의 `makeRefluxStatePoller` 를 `EventSource` 기반으로 교체. EventSource 가 끊김 시 자동 재연결 처리. 안전망으로 30초 polling fallback (영구 실패 / EventSource 미지원 / 옛 버전 PC1 케이스).
  - 효과: PC2 의 lamp / 곡 선택 / 메모리 라인이 PC1 변화 직후 즉시 반영.
- **PC2 자동 업데이트 버튼 숨김**: PC2 (브라우저 원격) 의 신버전 배너에서 "⬇ 자동 다운로드 + 실행" 버튼 제거 (`!IS_BROWSER_REMOTE` 조건 추가). PC2 에서 누르면 어차피 PC1 의 IPC 가 호출돼서 헷갈렸음 (그리고 bridge 가 막아서 에러 메시지만 떴음). 대신 PC2 에서도 "다운로드 페이지 열기 →" 링크는 항상 보이게 (PC1 가서 받든 PC2 에서 다른 용도로 받든 위치 안내).

### 0.0.53 — DP 노트레이더 ProfileCard 의 size 명시 제거 (0.0.52 누락 fix)
- `ProfileCard.tsx` 의 `<NotesRadar data={dpRadar} size={130} />` 에서 `size={130}` 명시 prop 제거. 0.0.52 에서 NotesRadar default 를 50 으로 바꿨지만 ProfileCard 의 명시 prop 이 default 를 override 해서 build 후에도 130 그대로 그려지던 버그 fix.

### 0.0.52 — DP 노트레이더 size 50 + 격자·spoke 부활 + 카드 padding 무시
- `size` 35 → **50** (ohSorryWeb 130 의 약 38%).
- `fontSize` 계수 0.08 → **0.0615** — ohSorryWeb (130 → 8) 와 동일 비율. size=50 → fontSize=3.
- **격자 + spoke 부활** — 외곽 6각형 + 50% 격자 + 6 spoke 가 다크 테마용 색 (`rgba(255,255,255,0.04~0.25)`) 으로 표시.
- `.profile-card-radar` 에 `margin: -12px -20px -12px 0` — profile-card 의 padding(12px 20px) 을 negative margin 으로 무시하고 카드 우측 가장자리까지 radar 가 차지.

### 0.0.50 — DP 노트레이더 크기 반으로 축소
- `NotesRadar` 의 `size` 기본값 70 → **35** (이전의 절반). 라벨 글씨 크기도 fontSize min 6 → 3 으로 함께 축소 (`Math.max(3, Math.round(size * 0.08))`). 프로필 카드 안에서 더 컴팩트한 표시.

### 0.0.49 — DP 노트레이더 시각화 ohSorryWeb 일치 + 호버 toast
- `NotesRadar.tsx` 를 ohSorry 본체 `ohsorryRender` 의 차트와 동일한 방식으로 재작성:
  - **시계방향 12시 시작 순서**: NOTES → PEAK → SCRATCH → SOF-LAN → CHARGE → CHORD (IIDX 게임 / eagate djdata 표준).
  - **격자 / spoke / 외곽선 모두 제거** — 데이터 폴리곤 fill 만. 가장 높은 지표의 색으로 채움 (NOTES 핑크 / PEAK 주황 / SCRATCH 빨강 / SOF-LAN 청록 / CHARGE 보라 / CHORD 초록).
  - **라벨 (지표별 컬러)** 평소 표시 — 데이터 폴리곤(opacity 0.55) 에 일부 가려지는 IIDX 표준 시각화.
  - `RADAR_MAX = 100` 시각 정규화 (실제 데이터 0~200 중 100 으로 over-driven 해서 폴리곤이 라벨을 덮는 효과).
- **호버 toast** — SVG 옆 (`left: calc(100% + 8px)`) 에 절대 위치. NOTES/CHORD/PEAK/CHARGE/SCRATCH/SOF-LAN 6 지표 (컬러 라벨 + 값) + 합계 레이더 스코어. opacity transition 0.12s.
- 차트 size 130 → 70 (ohSorryWeb 의 절반) — 프로필 카드 높이 유지.

### 0.0.48 — 프로필 카드에 SP/DP 단위 + DP 노트레이더 (SVG 6각형)
- 메모리에서 `iidxId` 감지 시 supabase 의 `user_radars` + `users` 를 병렬 fetch (`fetchUserPublic`). 메모리 리딩으로는 단위가 안 잡히는 케이스가 있어 supabase 저장값으로 보강.
- **DJ NAME 옆에 SP/DP 단위** (int → 한자 매핑 `12=皆伝 / 11=中伝 / 10~1=十段~初段 / 0=一級 / -8~-1=九級~二級`). SP/DP 둘 다 라벨은 항상 같이 표시하고, 값 없는 쪽은 `-` (예: `SP - DP 十段`). 둘 다 null 이면 단위 영역 자체 숨김.
- **단위 바로 오른쪽에 DP 노트레이더** (SVG 6각형, 새 컴포넌트 `NotesRadar.tsx`). 지표 순서 12시 시작 시계방향: NOTES / CHORD / PEAK / CHARGE / SCRATCH / SOF-LAN — eagate djdata / IIDX 게임 내 표기와 동일. row 없으면 영역 숨김. **마우스 호버 시에만 라벨 + 지표값 표시** (평소엔 차트만, 호버하면 NOTES 123.02 식으로). `.profile-card-info` 의 `flex: 0 1 auto` 로 단위 오른쪽에 차트가 딱 붙도록, `.profile-card-star` 의 `margin-left: auto` 로 ★ 는 오른쪽 끝.
- 데이터 채우는 주체: `ohSorryAdmin/getInfRadar.js` (eagate djdata 페이지에서 batch fetch). INFOhSorry 자체는 `user_radars` / `users.sp_rank` / `users.dp_rank` 어느 것도 업셋하지 않음 — `upsert_user` 호출 시 `p_sp_rank: null` / `p_dp_rank: null` 보내 RPC COALESCE 가 기존 값 유지 (주석으로 명세화).

### 0.0.47 — INFINITAS 미수록 차트 필터 (notInINF) + 미해금 곡 자물쇠 표기
- **INFINITAS 미수록 차트 필터** — `service-status.json` 에 `notInINF` 배열 추가 (`{ title, diff }`, diff 는 slot 표기 DPN/DPH/DPA/DPL):
  - 아케이드에는 있지만 INFINITAS 에 수록되지 않은 차트 (실제 플레이 불가) 를 추천 / DP 서열표 / supabase 업로드 / 통계에서 모두 제외.
  - main 의 `serviceStatus` fetch 경로 재사용 — 별도 gist 파일 없이 서버 토글과 한 곳에서 관리. 앱 부팅 시 fetch.
  - `App.tsx` 의 `dp12Match` / `dp12Charts` / `dp11Charts` 에 `notInInfSet` 필터 적용.
- **미해금 곡 자물쇠 표기** — 추천곡 중 미해금 차트 (`unlocked=false`) 는 곡명 앞에 🔒 표기 (추천 풀에는 그대로 유지). `RecCandidate.unlocked` 필드 추가.

### 0.0.46 — 추천곡 복습곡 토글 + 포터블 자동 업데이트 타입 정리
- 추천곡에 **복습곡 포함/제외 토글** 추가 (`recommend.ts` / `App.tsx` / `index.css`):
  - 복습곡 = reached 풀 (램프는 깼지만 DJ레벨 미달인 곡). 추천곡 헤더에 ✓/✔ 체크박스로 노출, EC/HC/EXH 3섹션 공통 적용, 기본값 "제외" (클리어램프 미달 곡만 추천).
  - `buildRecsWithPool` / `buildExhRecs` / `shouldDropFromRecs` 에 `djMode` 파라미터 추가 — `'off'` 시 reached 곡을 후보 풀에서 제외.
- 포터블 자동 업데이트 타입 깨짐 수정 — `UpdateInfo` 가 `updateCheck.ts` 와 `shared/types.ts` 에 이중 정의돼 어긋나 있던 것을 `shared/types.ts` 단일 정의로 통일 (`portableUrl` / `portableName` / `portableSize` 필드 추가).
  - `api.ts` 의 browser-remote bridge 에 `portable` polyfill 추가 (원격 접속은 자동 업데이트 불가 → reject/noop).
  - `portableUpdate.ts` 콜백 파라미터 타입 명시. `npm run typecheck` 통과 (기존 12개 에러 해소).

### 0.0.45 — Supabase 새 디비 (users + scores) 마이그레이션 + 강한 norm 통일
- `src/renderer/src/supabaseSync.ts` 마이그레이션:
  - 옛 RPC (`upsert_user_profile` + `upsert_user_chart_scores`) → 새 RPC (`upsert_user` + `upsert_scores`).
  - songs 마스터 캐시 (norm key → `[{ song_id, title, ac }]`) + ac flag `pickSongId` (INF=2 비트). 동명이곡 (raw 같은) 은 INF song 만 매칭.
  - 같은 PK `(song_id, iidx_id, diff, played_version=0)` 중복 row 안전망 dedup — best ex_score / lamp 유지 (PG 21000 "ON CONFLICT cannot affect row a second time" 회피).
  - `played_version=0` (INF), `sp_rank/dp_rank=null` (INF 메모리 신뢰성 X), `user_radars` 업로드 X (INF 데이터 없음).
- `src/shared/match.ts` 의 `norm` 강화 — ohSorry / ohSorryAdmin / ohSorryRating 의 normTitle v0.0.4 와 동일 매핑 (TITLE_ALIASES + NORM_OVERRIDES + denorm 추가). 동명이곡 (`ZEИITH` vs `Zenith` 등 4건) 자동 분리.
- ohSorry 와 같은 DB 공유 (`iidx_id text PK` 라 namespace 호환). 호출 측 (App.tsx 등) signature 변경 없음.

### 0.0.44 — user_profiles.charts_json 제거 + chart_score row 에 lamp 추가
- `supabaseSync.ts` 의 `payload.charts_json` → `null` 로 변경. user_chart_scores 가 single source of truth.
- `chart_score row` 빌드에 `lamp` 필드 추가 — 게스트 페이지 서열표가 user_chart_scores fallback (`get_user_charts` RPC) 으로 격자 렌더 가능.
- `api.ts` 의 browser-remote bridge (LAN 모드) 에 `serviceStatus` polyfill 추가 — 0.0.43 의 IPC 추가 분 반영.
- 효과: user_profiles 의 거대 jsonb (1376 chart × ~200B ≈ 270KB/user) 디스크 부담 제거. 게스트 페이지 / 곡별 랭킹 / ★ 추정 모두 정상 동작 (서열표는 chart_scores fallback 으로 렌더).

### 0.0.43 — service-status fetch 를 main 프로세스로 이동 (CORS 우회)
- 0.0.39~0.0.42 동안 `src/shared/serviceStatus.ts` 에서 renderer 가 직접 gist fetch 하던 구조 → renderer 의 Chromium CORS 정책으로 막힐 가능성 있어서 main 으로 이동.
- 다른 gist 사용 lib 들 (ereter / zasa / rating / osrLib / adopt) 과 동일 패턴 — fetch 는 main (Node fetch), IPC 로 renderer 에 전달.
- 신규: `src/main/serviceStatus.ts` + `'serviceStatus:get'` IPC handler + `window.infohsorry.serviceStatus.get()` preload expose.
- 효과: 사용자 PC 의 INFOhSorry 가 비로소 정상 fetch 가능 → INF 데이터 supabase upload 정상화.

### 0.0.42 — devtools 단축키 + service-status 캐시 제거
- `main/index.ts` 에 `Ctrl+Shift+I` 단축키 등록 (`webContents.before-input-event`) — prod 빌드에서도 사용자가 devtools 열 수 있게 (F12 는 INFINITAS 충돌 우려로 제외).
- `src/shared/serviceStatus.ts` 의 5분 메모리 캐시 제거 — 매 upload 직전 fresh fetch. 일시 fetch 실패가 5분 동안 영구 disabled 로 남던 문제 해소. github gist raw CDN 이라 rate limit 부담 무관.

### 0.0.41 — 마운트 시 readTsv 제거 (race condition 해소) + spawn 완료 시점으로 이동
- 마운트 시 옛 tsv 를 즉시 읽어서 화면에 표시하던 동작 (0.0.28 의 "재부팅 직후 화면 빔 해소") 제거 — race condition + stale 데이터 영구 노출 문제.
- 대신 Reflux spawn 완료 (state.spawned: false → true) 시점에 readTsv 1회 자동 호출. 1분 timer 도 그대로 유지.
- 효과: 부팅 직후 잠시 빈 화면 → spawn 완료 (10~30초) 후 자동 채워짐 → cleanup 된 깨끗한 tsv 만 표시.
- 0.0.22 의 race condition 보호 의도로 회귀 — 단 spawn 후 즉시 readTsv 라 UX 손실 최소화 (1분 timer 만 기다리지 않음).

### 0.0.40 — 새 supabase 프로젝트 (Tokyo) 로 이전
- `SUPABASE_URL` / `SUPABASE_KEY` 교체 — 기존 프로젝트 (`ryesiijulrlmstmhzpnv` / 미국) 가 Free tier 1GB 디스크 한계 초과로 crash recovery loop → 복구 불가 → 삭제 후 신규 (`cvxpeecxiawddmrzbdvn` / Northeast Asia Tokyo / Free) 로 이전.
- 데이터 손실 — user_profiles / user_chart_scores 비어있음. 자동 업데이트 후 INFOhSorry 사용 시 자기 데이터 다시 upload 됨.
- service-status.json kill-switch 는 그대로 유지 — 다음 사고 대비.

### 0.0.39 — 원격 service-status.json kill-switch
- gist (`30c3ba6f87df9847291c42ea216a8d2a`) 의 `service-status.json` 으로 supabase upload 원격 toggle.
- `src/shared/serviceStatus.ts` 신규 — `fetchServiceStatus()` + 5분 메모리 캐시 + **fail-closed** (fetch 실패 시 disabled).
- `supabaseSync.ts` 의 `uploadProfile` 시작에서 status 확인 — `uploadEnabled === false` 면 upload skip.
- 풀 때는 gist 의 `service-status.json` 만 `uploadEnabled: true` 로 toggle 하면 5분 이내 반영. 코드 / 빌드 변경 없음.
- 의도: supabase 자원 한계 / 점검 시 모든 사용자 INFOhSorry 의 upload 를 원격에서 일괄 막기.

### 0.0.38 — INF 곡별 랭킹 업로드 보정
- 곡별 랭킹 업로드 전 `slot` 값이 `DPN/DPH/DPA/DPL` 인 DP 차트만 필터링.
- 같은 업로드 묶음 안에서 `(played_version, iidx_id, title, diff)` 가 중복되는 row 는 EX 점수가 높은 기록 1개만 남겨 `ON CONFLICT DO UPDATE` 중복 충돌을 방지.

### 0.0.37 — 곡별 랭킹 DB 업로드
- Supabase `user_chart_scores` 업로드 추가 — `exScore > 0` 인 차트를 `played_version='INF'` 로 곡별 점수 테이블에 동기화.
- 게스트 서열표의 곡별 랭킹 모달이 INF 점수도 조회할 수 있도록 `title / diff / gameLevel / level / djLevel / exScore` 를 함께 저장.

### 0.0.36 — 추천곡 DP12/DP11+ 토글 + ★ 모드 서열표 표기 개선
- **추천곡 헤더에 `DP12 / DP11+` 토글 추가** — `recLevelMode` 를 state 로 빼고 사용자가 직접 전환 가능. 토글 시 EC/HC/EXH 모두 새로 뽑힘 (reroll trigger). 기본값 `DP12`.
- **★ 모드 서열표 (별 난이도 탭) 의 곡명 표기 개선**:
  - 곡명 앞 prefix 가 `EC` / `HC` / `EXH` (vType 라벨) → **게임 LEVEL + 채보 약자 (`11H` / `11A` / `12A` / `12L`)** 로 변경 — 곡 자체의 차트 정보를 직접 표시
  - 곡명 색상이 vType 으로 분기: **EC 연두 (#7bc16a) / HC 기본색 / EXH 금색 (#dcaf45)**. prefix 도 같은 색.
  - `★ 모드 서열표 한 그룹 안에 lv11 / lv12 의 N/H/A/L 차트가 섞여 있을 때 한 눈에 구분 가능.
- DP12 / DP11 탭의 표기는 그대로 (LEGGENDARIA `†` 마크 유지).

### 0.0.35 — 추천곡 로직 v3.3.5 포팅 (under/reached × hard/easy/cleanup)
- **추천곡 로직 전면 갱신** — ohSorry v3.3.5 의 `buildPools` / `buildRecs` / `buildExhRecs` 를 `src/shared/recommend.ts` 로 이식. 기존 3-pool (하드 / 약도전 / 정리) 구조를 6 버킷 (under/reached × hard/easy/cleanup) 으로 확장.
  - **under** (lampNum < threshold) — 해당 stage 미클리어 곡
  - **reached** (isReachedLamp + !isAccuracyOK) — stage 깼지만 DJ Level 미달인 곡. 정확도 개선 여지 있는 곡을 추천에 포함. (예: HC 깼는데 AA 미달, EXH 깼는데 AAA 미달)
  - **6 SLOT** — `under.hard 1 + reach.hard 1 / under.easy 2 + reach.easy 2 / under.cleanup 2 + reach.cleanup 2`. SLOT 부족 시 같은 분류의 반대 카테고리에서 fallback, 그래도 모자라면 전체 풀에서 보충
- **EXH 정렬 변경** — `missCount asc` → `rate(=exScore/(noteCount*2)) desc`. "거의 통과한 곡" 우선 표시 (`lampNum>=6 && djLevel==='AAA'` 제외, `exScore===0` 더티 제외, `11.6 ≤ level ≤ 12.7` 필터)
- **recLevelMode** — `baseStar≥6` 시 `lv12` (lv11 차트 제외), 미만이면 `all`. 호출부에서 자동 결정
- **refreshRecs** — tracker.tsv 갱신 시 picked / pool 갱신 로직을 `shouldDropFromRecs` 헬퍼로 정리. EXH 의 `rate` 도 갱신 시 재계산
- 신규 헬퍼: `shouldDropFromRecs`, `compareRateDesc`, `isReachedLamp`, `isAccuracyOK` (모두 `recommend.ts` 에서 export). `RecCandidate.category` 값 호환 유지 → UI 변경 불필요

### 0.0.34 — oldOSR gist fetch + adopt.js (v335E 채택 분기 통합 lib) 도입
- **oldOSR.js gist fetch 추가** — 기존엔 자체 dp12StarAll (4-scope max) 으로 계산했는데, ohSorry/recompute 의 `oldOSR.inferUser` 와 알고리즘이 미세 차이라 ★ 가 어긋났음. `src/main/osrLib.ts` 에 oldOSR.js gist fetch + cache 추가, App.tsx 에서 로드 + `oldOSRResult` 산출. dp12StarAll 은 DpTable UI 의 4-scope detail 표시 용으로 유지.
- **adopt.js 도입** — v335E 채택 분기 (group A/B/C base 결정 + group C 2-scope max + OSR135 spread gate + under-blend + 12.5~13.5 blend) 를 ohSorry / recompute / INFOhSorry 가 모두 동일 lib 로 호출하도록 통일.
  - INFOhSorry 측은 `src/shared/adopt.ts` TS bundle (osr.js 와 동일한 bundle + cache override 패턴) 으로 도입. 첫 부팅 / 오프라인에서도 작동, gist 가 더 최신이면 cache override.
  - `dp12StarResult` useMemo 가 단순 `adoptFn(input)` 호출로 정리됨. inline 분기 로직 제거.
- 효과: ohSorry / recompute / INFOhSorry 의 ★ 가 동일 입력에서 동일 출력. 예: group C 케이스에서 5.220 vs 5.167 차이 해소.
- **DpTable 서열표 stack bar 위치 변경** — 서열표 제일 하단 → 색상 박스 라벨 (lamp-legend) 위 (서열표 최상단) 로 이동. 캡처 출력 순서도 일치 (stackbar → legend → grid).
- **`.dp-stackbar` bottom margin 제거** — `margin-bottom: 16px` → `0`. 최상단 이동 후 legend 와의 간격이 위아래 동일해서 시각적으로 불편 → 아래 마진 제거 (게스트 페이지 ohsorry-shelf v0.0.17 과 동일 처리).

### 0.0.33 — DpTable rename + Reflux healthCheck dynamic interval
- 컴포넌트 rename: `Dp12Table` → `DpTable` (파일/컴포넌트 이름 + CSS prefix `dp12-*` → `dp-*`, 총 111곳)
- `RefluxManager.startHealthCheck`: tsv 첫 로드 전까지 30초 간격 → 첫 로드 후 5분 간격으로 자동 전환 (`transitionHealthCheckToSteady`)
- INFOhSorry 가 IIDX INFINITAS 보다 먼저 떠도 Reflux 첫 회복까지 5분 → 30초로 단축

### 0.0.32 — OSR 모델 v0.0.6 (Group C lv11 HC/EXH + Group A 보정 + BAND 확장)
- `src/shared/calc-osrating.ts` 의 모델 동작 업데이트:
  - **Group C** scope 에 `lv11Weight: 0.1` — lv11 차트의 HC/EXH stage 가 0.1 가중치로 fitData 진입. lv12 천장 효과 영역 (★13+) 변별력 보강 (★13~14 MAE 0.403 → 0.234)
  - **Group A** 에 `BAND_CORR_A` 보정 신규 — A scope (zasaMin=10.2) raw 가 ★3~8 영역에서 over-estimate 끌어내림, A → B 전환 점프 완화
  - **BAND** 5 → 15 — 그룹 경계 blend 영역 25~35 → 15~45 로 확장, smooth transition
- ohSorryRating 의 osr.js v0.0.6 과 동기
- 동작은 자동 적용 — 별도 설정 변경 없음

### 0.0.31 — 곡명 정규화 Æ → a 매핑 (ÆTHER 매칭)
- 클라이언트가 `&AElig;` HTML entity decode 실패해서 `ÆTHER` 를 `ATHER` 로 전송하는 케이스 호환 — `src/shared/match.ts` 의 norm 함수에서 `Æ`/`æ` 를 `ae` → `a` 로 변경
- zasa 의 `ÆTHER` (DP12 ANOTHER lv11 / LEGGENDARIA lv12.1) 가 정상 매칭됨
- 다른 단어에 `ATHER` substring 들어있어도 충돌 X — norm 전체 key 완전 일치만 매칭

### 0.0.30 — OSR 모듈 이름 변경 (calc-OSRating → osr / calc-Old-OSR → oldOSR)
- gist 의 외부 ★ 추정 lib 두 개 이름 변경 — `calc-OSRating.js` → `osr.js`, `calc-Old-OSR.js` → `oldOSR.js` (ohSorryRating 프로젝트의 산출물명 통일)
- 클라이언트 측 (osrLib.ts, App.tsx, ProfileCard.tsx 등) 의 require / fetch URL 일괄 갱신 후 재빌드
- 동작/모델 자체 변경 없음 — 이름만 정리

### 0.0.29 — portable 자동 업데이트 시 같은 폴더 옛 portable 정리
- 자기 실행 파일이 `ohSorryScoreINF-X.X.X-portable.exe` 패턴이면 같은 폴더 안의 다른 같은 패턴 파일들을 자동 unlink (`portableUpdate.ts` `cleanupOldPortables`)
- 같은 폴더의 사용자 다른 파일은 절대 안 건드림 — 패턴 정규식 (`^ohSorryScoreINF-\d+\.\d+\.\d+-portable( \(\d+\))?\.exe$`) 으로 자기 portable 만 한정
- 0.0.21 의 `cleanupOldUpdates` 제거 결정 (Downloads 폴더 사용자 파일 보호) 을 **portable-only** 로 다시 활성화
- 설치형 (NSIS) 으로 실행된 케이스는 `process.execPath` 가 패턴 비매칭 → skip

### 0.0.28 — Reflux tracker.tsv cleanup 을 첫 spawn 1회만 실행
- 기존: `spawnReflux()` 가 매번 `cleanupPreviousSession()` 호출 → 앱 재시작 / health check 자동 재spawn / "데이터 불러오기" 재클릭마다 `tracker.tsv` / `tracker.db` / `sessions/` 삭제. 사용자가 INFINITAS 안 켠 상태로 앱만 켜면 데이터 매번 비워지는 문제
- 수정: `cleanedUp` flag 추가 — process lifetime 의 **첫 spawn 1회만** cleanup. 이후 재spawn 은 tsv 보존. `killAllRefluxProcesses` 는 file lock 해제 위해 매번 그대로 호출
- App.tsx 마운트 시 `spawned=false` 라도 이전 tsv 가 살아있으면 일단 `readTsv` 해서 화면에 띄움 → 이후 `start()` 로 새 spawn 진행 (재부팅 직후 곡 선택 진입 전까지 화면 빔 해소)

### 0.0.27 — supabase charts_json 합치기 누락 수정 (lv11/12 전곡 등재)
- `supabaseSync.ts` payload 가 `charts_json: charts` 만 보내고 `unclassifiedCharts` 는 destructure 만 하고 사용 안 하던 누락 — 0.0.23 entry 의 의도와 실제 코드 불일치
- `[...charts, ...(unclassifiedCharts ?? [])]` 로 수정 → tsv lv11/12 전곡 (ratingData 미등재 신곡 + zasaLevel > 12.7 보스급 포함) 이 게스트 서열표에 보임
- lamp 통계 (`n_played_lv12` 등) 는 그대로 — `m.charts` 만 ★ 추정 풀

### 0.0.26 — v335E 채택 분기 (spread gate)
- **OSR135 신뢰도 게이트** — OSR135 세 분기 (EC/HC/EXH) 중 0(데이터 없음) 제외, `max-min spread > 2.5` 면 OSR135 내부 불일치로 판단 → 신뢰 X, baseStar2 직행. (LISASU 같은 하드 특화 / `33055059` 같은 OSR135 폭주 케이스 잡음)
- **블렌드 구간 13.5 로 확장** — 기존 `≥13.0 직행, 12.5~13.0 블렌드` → `≥13.5 직행, 12.5~13.5 블렌드`. 14+ 정확도는 그대로 (0.014).
- **블렌드 안 gap guard** — `osr > osr135` 면 블렌드가 위로 끌어올리므로 OSR135 직행. blend 결과 ↔ OSR135 를 `gapW = clamp((osr135-osr)/3)` 로 가중 — gap 작으면 끌어내림, 크면 (osr 망가짐) OSR135 직행.
- 1021명 검증: 13.0+ 0.116 → 0.134 (+0.018, 13~14 의 진짜 고렙 일부도 같이 끌려서), 12.5+ 0.178 → 0.167, 12.0+ 0.232 → 0.221, 10.0+ 0.244 → 0.222 — **12.5 이하 전 구간 개선**.

### 0.0.25 — 곡명 hover 효과 밑줄 → 볼드
- 클릭 가능한 곡명 (DP/SP 표 `.ct-title`, 서열표 `.dp12-song`) hover 시 밑줄 대신 **볼드** 처리

### 0.0.24 — 서열표 그룹 스택바 위치 복원 (제일 왼쪽)
- 그룹별 lamp 분포 색박스 스택바를 난이도 라벨 오른쪽 → **제일 왼쪽**으로 복원 (`.dp12-group` 컬럼 순서 + Dp12Table JSX 순서)

### 0.0.23 — 서열표 '미분류' 곡 supabase 업로드
- **서열표 미분류 곡 charts_json 업로드** — 게스트 페이지 (ohsorry.vercel.app) 서열표에서 INF 유저의 '미분류' 곡 (ohSorryRating.json 미등재 — 신곡 등) 이 안 보이던 버그 수정
  - 기존엔 `dp12Match.charts` (ratingData 등재곡만) 만 `charts_json` 으로 업로드 → 미등재 곡은 게스트가 받을 데이터 자체가 없었음
  - 플레이했지만 미등재인 lv11/12 곡을 `unclassifiedCharts` 로 따로 모아 `charts_json` 에 합쳐 업로드 (`level` 없음 → 게스트는 zasa★ fallback / 미분류 그룹)
  - 추천 풀 / ★ 추정 / lamp 통계엔 미포함 — 서열표 표시에만 영향
- INFOhSorry 자체 서열표는 기존에도 정상 표시 (이번 변경은 게스트 페이지용 업로드 데이터에만 영향)

### 0.0.22 — v3.3.5 (D3) 채택 분기 재정의 + OSR / OSR13.5+ 모델 개선
- **채택 분기 D3** (1021명 검증 영역별 최강 lib 기준): `OSR135 ≥ 13.0 → 무조건 OSR135` / `12.5~13.0 → OSR135↔group값 선형 보간` / `< 12.5 → group 별 base`
  - group A·B → OSR
  - group C → OSR값 ≥ 11.0 이면 OSR (11~13 은 OSR 가 최강), < 11.0 이면 oldOSR, 10.5~11.0 보간
- **OSR / OSR13.5+ lib 개선** (gist 자동 갱신 — 재시작 시 적용):
  - `osr.js` v0.0.5 — bandCorr 선형 보간 / 그룹 경계 soft transition / nativeStar shrinkage / ASSIST 제외 / M feature top-3 평균 + 재학습
  - `OSR13.5+.js` v0.0.3 — bonus down-scale (14+ 0.014 유지 + 저렙 over-estimation 억제)
- 1021명 검증: D3 분기 누적 MAE 10.0+ **0.244** (v3.3.4 0.291 대비 -16%), 13.0+ **0.116**
- **tsv 읽기 순서 수정** — 처음 실행 시 `readTsv` (자동 복원) 가 `startAll` 의 `cleanupPreviousSession` (이전 세션 tracker.tsv 삭제) 보다 먼저 실행돼 stale / 다른 계정 tsv 를 읽던 race condition 해소. `spawned=false` (처음 실행) 면 readTsv 스킵 → cleanup → spawn 후 1분 timer 가 새 tsv 읽음

### 0.0.21 — 자동 다운로드 저장 위치를 Downloads 폴더로 변경
- **자동 다운로드 받은 portable .exe 가 영구 보존** — 이전엔 `userData/updates/` 임시 저장 후 부팅 시 정리되어 실행만 되고 사라짐 (옛 portable 이 그대로 남아 다음 부팅 시 옛 버전 실행되는 문제) → 이제 **Windows Downloads 폴더 (`%USERPROFILE%/Downloads`)** 에 영구 저장
- 동일 파일명 존재 시 ` (1)`, ` (2)` 식으로 unique 접미사 자동 추가 — 사용자의 기존 다운로드 덮어쓰지 않음
- `cleanupOldUpdates()` 제거 — Downloads 폴더의 사용자 파일을 건드리면 안 되므로

### 0.0.20 — 모바일 / PC2 호환성 보강
- **모바일 추천 영역 가로 스크롤 수정** — grid `minmax(0, 1fr)` + `min-width: 0` + `overflow: hidden` 안전망 추가. children intrinsic min-width 가 grid 를 넘치게 하던 이슈 해소
- **DP/SP 탭 곡명 클립보드 복사 — PC2 (non-secure context) 지원** — `navigator.clipboard` 가 차단되면 `document.execCommand('copy')` + 임시 textarea fallback 자동 시도. LAN IP / `http://` 접속에서도 동작

### 0.0.19 — v3.3.5 (OSR13.5+ + 추천 풀 재설계 + UI 확장)
- **OSR13.5+.js lib 추가** — bin50 + 50% 임계 + 상향 bin 부분 보너스. 14+ user MAE 0.014, 13+ MAE 0.107 (이전 ensemble 대비 압도)
- **분기 D2 채택**: `OSR135 ≥ 13.0 → OSR135 / group A·B → OSR / group C → oldOSR / fallback → OSR`. ohSorry 와 동일한 분기로 통일. (oldOSR + OSR) / 2 ensemble 폐기
- **OSR13.5+ 자동 갱신** — main process 가 gist 에서 fetch + userData/libs/ 캐시 (OSR 패턴 동일)
- **group C 의 oldOSR 4종 max 에서 `all-11.6+` scope 제외** — group C 고수에게 lv11 추정 보강이 잡음으로 작용. `ereterOnly` / `lv12Only` 중 max 로 재계산
- **추천 풀 재설계** — 풀 자체를 `ohSorryRating.json` 등재곡으로 한정. 내부 평가는 ratingMap estimates, UI 표시는 ereter 실측 (있으면) → 추정 fallback
- **추천 baseStar 분리** — D2 표기 ★ 와 별개로 추천은 OSR (v0.0.2) 단독값 사용 (OSR135 의 12점대 over-estimation 회피)
- **ProfileCard 보조 ★** — 기존 oldOSR 4종 2nd → OSR 값 표시로 교체
- **zasa-data sakura + gist 합치기** — sakura ☆12 page 가 부분 출력일 때 gist 풀데이터 (~2045곡) 로 보강 → 서열표 미분류 lv11 -47% (147→78)
- **서열표 (Dp12Table) UI 강화** — 난이도 셀 왼쪽에 그룹별 lamp 분포 세로 stackbar (FC 가 아래로), 정렬에 DJ Level 순 asc/desc + 램프 순 asc/desc 토글, SongCell 우측에 DJ Level 오버레이 (곡명이 그 뒤로 가려짐, NP 곡도 영역 유지)
- **추천곡 / 서열표 곡명 클릭** → DP 탭 이동 + 검색 자동 입력 + 난이도 필터 자동 적용
- **DP/SP 탭 곡명 클릭** → 곡명 클립보드 복사 (secure context 한정)
- **모델 내부 디버그 JSON** — "tsv ↔ ohSorryRating 미매칭" / "서열표 미분류곡" 목록 클립보드 복사 + 파일 다운로드 버튼
- **CSP `'unsafe-eval'` 허용** — gist 의 OSR lib 동적 eval 위해 필요 (이전엔 차단되어 캐시 발동 X)
- **ChartTable 필터 row 순서 조정** — LV 먼저, Hide Locked / Reset 뒤로 → wrap 시 LV 가 위, 컨트롤이 아래로 자연 배치
- 1021명 검증: 전체 MAE 0.398 → **0.363**, max\|err\| 6.989 → **4.264**, 14+ MAE 0.101 → **0.014**, 13+ MAE 0.377 → **0.121**

### 0.0.18 — v3.3.4 ensemble + OSR lib 자동 갱신 + supabase 업로드 확장
- **v3.3.4 ensemble** — 사용자 ★ = (oldOSR v3.3.3 + OSR v0.0.2 tiered) / 2 평균. OSR (osr.js) 을 INFOhSorry 에 bundle, `inferUserTiered` 사용 (그룹별 scope + band correction)
- **osr.js 자동 갱신** — 매 부팅 시 main process 가 gist 에서 fetch + userData/libs/ 캐시. version 비교해서 더 최신이면 renderer 가 eval → window override. bundle 은 fallback. 모델 업데이트 시 INFOhSorry 재빌드 불필요
- **ohSorryRating 캐시 정책 변경** — 24h TTL 제거, **매번 fetch + 실패 시에만 캐시 fallback** (gist 다운 / 오프라인 대응)
- **EXH 추천 범위 조정** — `[baseStar - 2, baseStar + 1]` 로 변경. 실력 +1 까지 도전 허용, 실력 -2 미만은 제외 (너무 쉬운 곡 컷)
- **UI 정리** — tracker.tsv 로드 후 Reflux 로그 자동 숨김, `ENOENT` / `no such file` 에러 화면 표시 제거 (조용히 무시)
- **supabase 업로드 확장**:
  - `charts_json` 에 **DP lv11/lv12 전곡 포함** (이전: ereter 매칭곡만)
  - 각 chart 에 `gameLevel` / `zasaLevel` 명시
  - Reflux TSV 의 모든 정보 추가: `unlocked` / `exScore` / `noteCount` / `djPoints` / `songType` / `songLabel`
  - 신곡 추정 / 통계 분석 데이터 풍부해짐

### 0.0.8 — 매칭 / 캐싱 안정화 + zasa 보충
- **norm() 강화로 추가 매칭** — 16곡 (이전 미매칭) 신규 매칭. 따옴표 변종 (U+201C/D, U+2019), `Ø`/`ø`, `Æ`/`æ`, `ə`, 키릴 homoglyph (`И` → `n` 등), 라틴 디아크리틱 (`Ü`→u, `ê`→e), `♥` `♪` `※` `→` `∮` `†` 등 장식 기호 제거
- **zasa.sakura.ne.jp 보충 데이터** — Electron main process 가 직접 fetch (24h 캐시). ereter 미등록 ☆12 차트가 DP12 격자에서 미분류 row 에 갇히던 문제 해결 → zasa 의 ★ 으로 자동 분류
- **추천곡 캐싱 방어 강화** — 일시적 매칭 변동 시 추천 목록이 바뀌던 문제 (특히 PC2 LAN) 해결. `refreshRecs` 가 chart 못 찾으면 이전 rec 보존, 클리어된 곡만 명시적 제거 + 그만큼만 풀에서 보충
- **미매칭 진단 도구** — 모델 내부 details 안에 `📋 JSON 복사` / `💾 JSON 저장` 버튼. 각 미매칭 곡마다 ereter 후보 (다른 diff 가능성) 정보 포함

### 0.0.7 — 추천곡 로직 개편 (v3.2.10 모델)
- **추천곡 캐싱** — `tracker.tsv` 갱신돼도 추천 목록 자동 변경 X. ↻ 버튼 누를 때만 새로 뽑음
- **클리어 램프 자동 반영** — 추천곡 중 한 곡이 클리어되면 목록에서 제거 + 보관 풀에서 보충 (최대 10곡 유지)
- **9곡 미만 시 다시 받기 버튼** — 풀 소진으로 picked 가 9 미만으로 떨어지면 카드 하단에 안내 버튼 표시
- **도전곡 범위 동적 계산** — ★0.5 사용자 → +1.2 까지, ★14.0 사용자 → +0.3 까지 (선형 보간). 저레벨엔 풍부한 도전곡, 고레벨엔 좁은 범위
- **6:4 비율 고정** — 도전 6 + 정리 4 (저레벨 3:7 분기 제거)
- **풀 샘플 20 → picked 10 + pool 10** — 도전 10 / 정리 10 후보 중 picked 10곡 표시, 나머지 10곡은 보충용 보관
- **카운트 desc top 5 + 랜덤 5 = 후보 10** — 도전 / 정리 각 풀에서 클리어 인구수 desc top 5 + 나머지 랜덤 5
- 모델 버전 표기 v3.2.9 → **v3.2.10** (★값 추정 자체는 동일, 추천 로직만 정리)

### 0.0.6 — 추천곡 / 정렬 UI 정리
- **추천곡 row 디자인 통일** — PC / 모바일 동일한 flex 레이아웃: `[title] [lamp] [★star · ☆level] [diff letter]`
- ↑/↓ 도전/정리 indicator 제거. lamp / star / level 무채색, **난이도 letter (A/H/N/L) 만 색상 유지**
- **추천곡 카드 박스 제거 (모바일)** — 박스 없이 헤더 + 행만. PC 는 카드형 유지하되 항상 3열 고정
- **PC 추천곡 collapse 기능 제거** — 항상 펼친 상태. 모바일만 collapse 가능 (기본 접힘)
- **카드별 ↻ 다시 뽑기** — 기존 전역 버튼 1개 → EC / HC / EXH 별 개별 버튼
- **카드 제목 색 분리** — `EASY 클리어 추천` 에서 "EASY" 만 색상, "클리어 추천" 은 검정
- 카드 사이 빈 줄 제거 (모바일 gap: 0)
- **추천곡 빈 메시지** — "현재 ★값 근처의 추천곡이 없습니다."
- **모바일 정렬 UI** — 버튼 박스 → 텍스트 only `LAMP | LEVEL | MISS`. 필터 영역 하단 우측 정렬
- **body 배경 흰색** — 옅은 회색 `#fafbfc` → `#fff`
- **Reflux health check 안정화** — `tasklist` 절대 경로 사용 + 실패 시 alive 로 가정 (PATH 의존 제거 + 무한 spawn 방지)

### 0.0.5 — 모바일 페이지 개선
- **SP / DP 차트 표 2줄 레이아웃** — 한 행을 2줄로 분리. lamp 색박스 / LV 가 2줄 다 차지, 1줄 = title / SCORE 값, 2줄 = rate-bar / MISS 값
- **SCORE / MISS 라벨 + 값 컬럼 분리** — col 4 라벨, col 5 값 (60px 고정 너비) → 자릿수 무관 우측 끝 정렬
- **NO PLAY / 잠김 일 때**: SCORE 자리에 lamp 텍스트 ("NO PLAY" / "잠김") 표시
- **Rate 텍스트 우측 정렬 + 순서 뒤집기** — `(64.70%)B` 형식
- **모바일 정렬 버튼** — 컬럼 헤더 클릭이 안 되니 [램프순 / 레벨순 / 미스순] 버튼 row 항상 표시. miss 는 오름차순 우선, 나머지는 내림차순 우선
- **필터 기본 접힌 상태 시작** — 필요할 때만 펼침
- **추천곡 카드 collapsible** — 모바일은 기본 접힘, 데스크탑은 기본 펼침. summary 클릭으로 토글
- **DP12 서열표 모바일** — 레벨이 헤더 row, 곡 목록은 3열 균등 grid
- LV / 색박스 padding 조정으로 행 높이 컴팩트

### 0.0.4
- **모바일 반응형 (1차)** — LAN 모드로 폰 / 태블릿 접속 시 글씨 / 버튼 크기 / 레이아웃 자동 조정 (768px / 480px breakpoint)
- 입력 필드 16px 폰트 — iOS Safari 자동 확대 방지
- viewport meta 추가
- **1시간 stale 체크 제거** — Reflux 가 설치돼있으면 앱 시작 시 무조건 자동 실행
- **중복 spawn 방지** — 이전 세션의 Reflux.exe 가 살아있으면 새로 spawn 하지 않고 health check 만 시작

### 0.0.3
- productName 통일 — `ohSorryScoreINF`
- 5분 주기 health check — Reflux.exe 가 죽으면 자동 재시작
- 4단계 진행 바 → 인라인 스피너 + 한 줄 상태 텍스트로 단순화
- "TSV 직접 선택" / "폴더 열기" 버튼 제거. "데이터 불러오기" 버튼은 데이터 없거나 미설치일 때만 표시

### 0.0.2
- 초기 안정 릴리즈
