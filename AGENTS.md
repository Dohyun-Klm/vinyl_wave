# AGENTS.md

## 개발 기준

- 개발 계획은 [Notion Vinyl Wave](https://app.notion.com/p/422a7b2a44738087a600eb59ce716e71)의 최신 버전을 따른다. 03-A 분석 기준은 v4.4(2026-12-01)이며 결과는 [03-A 작업 기록](docs/03-A.md)에 있다.
- 작업 전에 [Codex 프롬프트 모음](https://app.notion.com/p/422a7b2a4473819f95d1d8176b36e72b)과 승인된 단계의 하위 페이지 전문을 읽는다. Notion은 읽기 전용으로 사용하고 접근 실패, 버전 불일치 또는 문서 내용이 충돌하면 보고한다. 01~03은 완료 기록으로 참고하고 03-A부터 단계별 결과와 승인 상태를 확인한다.
- 기존 OpenCode·Astryx·Rust 계획과 `docs/PLATFORM_API_ANALYSIS.md`의 플랫폼 연동안은 과거 기록이다. 아래 Astryx 관리 블록은 기존 구현을 조사할 때만 참고한다. 03-B에서 프로젝트 내 실제 사용처를 확인해 Hallmark와 CSS로 전환한다.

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

## 기존 Astryx 설정 참고

<!-- ASTRYX:START -->
Astryx v0.7.17 · 174 components
CLI: run every command as `npx @astryxdesign/cli@0.7.17 <cmd>` (shown below as `astryx ...`).

SETUP (once, in app entry e.g. main.jsx) — without these, components render unstyled:
  import "@astryxdesign/core/reset.css";
  import "@astryxdesign/core/astryx.css";

WORKFLOW — start every page from a template, never from scratch:
1. `astryx build "<idea>"` — names the template to scaffold from and the parts it lacks.
2. `astryx template <name> <path>` — scaffold it; keep its frame, gap and padding; replace the content.
3. `astryx component <Name>` to read props before using one; `astryx template <Block>` prints a block example to read for a part it lacks. Astryx names differ from other libraries: buttons, badges, tokens and tabs take their text in `label` (Text, Heading and Link take children), booleans start with `is` or `has` (`isOpen`, `isDisabled`), and every input takes `value` and `onChange`.
Changing an existing page? Keep it: skip step 2 and add components inside its sections; read a block example when it helps.

RULES:
- No <div> — components handle all layout and spacing.
- Read `astryx docs layout` before changing a template's frame.
- Dense data = rows (Table, List/Item), not Card-wrapped lists. Badge = counts only.
- Style with component props first, then tokens (var(--color-*|--spacing-*|--radius-*)). No raw hex/px. No StyleX/Tailwind compiler here — don't use xstyle/utility classes directly. Some templates use StyleX and need a compiler plugin; see `astryx docs styling-overview`.
- THEMES: palettes and custom colors go through the theme, never :root overrides; so does a denser or roomier app (`editor set <name> spacing tight`), never gap and padding changes page by page. A change to one kind of part (the sidebar, its selected item, the gaps in a form) is a theme change too, not props on one page: `editor how "<ask>"` names the `set … --on <part>` line. No app yet: `astryx experimental theme preview app <dir>` makes a starter app that shows the theme. To make or change a theme (colors, fonts, corners, spacing, a look from a picture), prefer the experimental theme editor over hand-written theme files: `astryx experimental theme editor new <name> --like neutral`, then `editor set <name> <thing> <value>` or `editor how "<what you want>"`; wire it with `astryx theme add <name>`; after each change look at it with `astryx experimental theme editor show <name> --png` (takes pictures of real components) and open the PNGs it writes; a theme change is not done until you have looked at the pictures. In code, extend an imported theme to customize it; `theme eject <slug>` only forks source. See `astryx docs theme`.
- SELF-CHECK: re-read the file; replace any raw <div>/<span>, imported .css/@apply, or hardcoded #hex/px with the component or a token.

`astryx help` lists every command. Key ones beyond the workflow:
  search "<query>"   find any component / hook / doc / template
  discover <words>   integrations you could add
  docs <topic>       getting-started, principles, tokens, theme … (`astryx docs` lists all)
  docs cli           commands and API reference
  docs authoring     build an integration package, and every field it holds
  upgrade --from <old version> --apply   run after a dependency bump
To remove this block, run `astryx init --remove-agents`, which removes it from the agent files at the project root and in the folder you run it in; from any other file it leaves, delete everything from ASTRYX:START to ASTRYX:END.
<!-- ASTRYX:END -->
