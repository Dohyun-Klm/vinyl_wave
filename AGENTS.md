# AGENTS.md

## 개발 기준

- 개발 계획은 [Notion Vinyl Wave](https://app.notion.com/p/422a7b2a44738087a600eb59ce716e71)의 최신 버전을 따른다. 03-A 분석 기준은 v4.4(2026-12-01)이며 결과는 [03-A 작업 기록](docs/03-A.md)에 있다.
- 작업 전에 [Codex 프롬프트 모음](https://app.notion.com/p/422a7b2a4473819f95d1d8176b36e72b)과 승인된 단계의 하위 페이지 전문을 읽는다. Notion은 읽기 전용으로 사용하고 접근 실패, 버전 불일치 또는 문서 내용이 충돌하면 보고한다. 01~03은 완료 기록으로 참고하고 03-A부터 단계별 결과와 승인 상태를 확인한다.
- 기존 OpenCode·Astryx·Rust 계획과 `docs/PLATFORM_API_ANALYSIS.md`의 플랫폼 연동안은 과거 기록이다. UI 변경은 DESIGN.md의 C안과 Hallmark·Impeccable 기준을 적용하고 React와 프로젝트 CSS로 구현한다.

## 구현 범위

- React/Vite/JavaScript와 기존 Git 이력·SVG 에셋을 보존한다. 과제 백엔드는 Node.js와 Express로 구현한다. 영속 데이터는 서버 DB에 저장하며 SQLite 채택은 03-E에서 확정한다.
- YouTube는 공식 IFrame Player API로 재생한다. 검색은 03-C에서 `youtubei.js`의 정책·호환성·안정성을 검토해 결정한다. YouTube Data API v3와 API 키는 사용하지 않는다. SoundCloud는 공식 Widget으로 트랙·플레이리스트 URL을 재생한다. 공식 임베드 표시·광고·컨트롤을 유지하고 정책 우회, 음악 다운로드·중계를 금지한다.
- 비회원은 검색과 재생을 이용한다. 로그인한 회원만 본인의 재생목록을 편집하고 Favorites를 저장한다. 현재 재생 큐와 자동 다음 곡은 React 상태로 관리한다.
- `admin`만 서버 환경변수로 최초 생성한다. `/admin`은 집계 Dashboard와 일반 회원 조회·정지·해제 기능을 제공한다. `test` 가입과 기본 재생목록·Favorites 입력은 사용자가 웹 UI에서 직접 수행한다. 공개 목록과 자동 콘텐츠 seed는 범위에서 제외한다.

## 작업 및 검증

- 변경 전 `git status`, 현재 브랜치, `origin` 및 관련 코드를 확인한다. 기존 변경을 보존하고 승인된 단계만 진행한다. Git 이력 재작성, 소급 날짜, 강제 푸시를 금지한다.
- 빌드·테스트 결과와 목업·실제 연동 여부를 기록한다. 화면, 반응형, 재생 및 배포 화면은 Codex 앱 내부 브라우저에서 확인한다. 접근이 막히면 URL과 제약을 기록한다.
- 읽은 Notion 페이지 URL·버전과 단계 프롬프트 원문, 실제 테스트 결과, AI가 한 일과 사용자가 직접 수행한 작업·결정을 구분해 과제 기록에 남긴다. 화면 캡처, 로그 및 Git에서 비밀값을 제외하고 `.env.example`에는 변수 이름만 둔다.
- 단계 종료 후 변경 내용·테스트·미확인 항목·Git 상태와 커밋 분할안을 보고한다. `git add`, `git commit`, `git push`는 사용자 승인 후 진행한다. 다음 단계도 별도 승인 후 시작한다.
- OCI 접속·배포, Caddy/DNS 변경, Minecraft 중지 및 데이터 삭제는 실제 수행 전 각각 승인받는다. 발표 기간 공개는 Vinyl Wave 전용 Compose 리소스에 한정하며 기존 서비스를 보호한다. 철거 전 전용 DB를 백업하고 복구를 검증한다.
