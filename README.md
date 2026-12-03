# Vinyl Wave

Node.js 24에서 저장소 루트의 `npm ci`로 의존성을 설치합니다.

- `npm run dev:api`로 Express를 실행합니다. 상태 확인 경로는 `GET /api/health`입니다. 응답은 `{"status":"ok"}`입니다.
- 다른 터미널에서 `npm run dev`로 React 앱을 실행합니다. Vite는 `/api` 요청을 로컬 Express로 전달합니다.
- `npm test`, `npm run lint`, `npm run build`를 루트에서 실행합니다. 정적 빌드는 `frontend/dist/`에 생성됩니다.

Vite는 루트 `public/`에서 공용 에셋을 읽습니다.

Express는 기본적으로 `backend/data/vinyl-wave.sqlite`를 열고 마이그레이션을 자동 적용합니다. 저장 위치나 초기 관리자 설정이 필요하면 루트 `.env`에 `.env.example`의 해당 이름을 사용합니다. 회원·저장곡·공용 음반 선반 API와 운영 설정은 [03-E API 문서](docs/03-E.md)에 있습니다.

Docker가 실행 중인 PC에서는 `docker compose up --build -d --wait`로 전체 구성을 띄울 수 있습니다. 로컬 주소는 `http://127.0.0.1:3020`입니다. [Compose 실행 및 배포 문서](deploy/DEPLOY.md)
