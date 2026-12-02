# Vinyl Wave

Node.js 24에서 저장소 루트의 `npm ci`로 의존성을 설치합니다.

- `npm run dev:api`로 Express를 실행합니다. 상태 확인 경로는 `GET /api/health`입니다. 응답은 `{"status":"ok"}`입니다.
- 다른 터미널에서 `npm run dev`로 React 앱을 실행합니다. Vite는 `/api` 요청을 로컬 Express로 전달합니다.
- `npm test`, `npm run lint`, `npm run build`를 루트에서 실행합니다. 정적 빌드는 `frontend/dist/`에 생성됩니다.

Vite는 루트 `public/`에서 공용 에셋을 읽습니다.
