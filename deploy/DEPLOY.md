# Vinyl Wave 실행 및 배포

## 로컬 Compose 검증

저장소 루트에서 Docker Engine과 Compose가 실행 중인지 확인한다. 기본 주소는 `http://127.0.0.1:3020`이다. 루트 `.env`에 기존 값이 있으면 유지하면서 `.env.example`의 이름을 참고한다. 로컬 HTTP 검증에서는 `NODE_ENV=development`를 사용한다. 포트가 충돌하면 `VINYL_WAVE_PORT`를 비어 있는 포트로 지정한다. `APP_ORIGIN`을 따로 지정하는 경우 실제 브라우저 주소와 일치시킨다.

```sh
docker compose version
docker compose config --quiet
docker compose build
docker compose up -d --wait
docker compose ps
docker compose logs --tail 40 frontend backend
curl -fsS http://127.0.0.1:3020/api/health
curl -fsS http://127.0.0.1:3020/
curl -fsS http://127.0.0.1:3020/library
curl -i http://127.0.0.1:3020/api/unknown
```

두 컨테이너가 정상 상태인지 확인한다. 상태 API는 `{"status":"ok"}`, 미등록 API는 JSON 404를 반환한다. `/library`는 SPA 진입 HTML로 연결된다. 내부 브라우저에서 첫 화면과 기존 링크 입력을 확인한다.

빈 로컬 볼륨에서 관리자 bootstrap을 검증하려면 루트 `.env`에 로컬 전용 관리자 이름과 비밀번호를 직접 입력한다. 브라우저의 회원·저장 화면이 연결된 뒤 테스트 회원이 가입하고 곡을 저장한다. `docker compose restart backend` 전후에 가입한 계정·즐겨찾기가 유지되고 관리자 계정이 늘어나지 않는지 확인한다. 실행을 마치면 `docker compose stop`으로 내린다.

Node 이미지와 Nginx 이미지 모두 Linux AMD64와 ARM64 매니페스트를 사용한다. 배포할 ARM64 호스트에서 기동한 뒤 테스트를 다시 실행한다. 현재 이미지는 디제스트로 고정하며, 버전을 올릴 때 대상 플랫폼 목록과 테스트 결과를 함께 확인한다.

## OCI 공개 준비

OCI 접속·배포·Caddy/DNS 변경은 각각 승인 후 진행한다. 배포 전 기존 서비스의 주소·포트·자원 여유를 확인하고, 프로젝트 이름 `vinyl-wave`와 전용 네트워크·볼륨을 사용한다.

1. 배포 디렉터리의 기존 `.env`를 보존한다. 운영은 `NODE_ENV=production`으로 설정하고 `APP_ORIGIN`에는 실제 HTTPS 출처만 넣는다. 관리자 초기 생성이 필요하면 `ADMIN_USERNAME`과 `ADMIN_PASSWORD`를 런타임 환경으로 전달한다.
2. Compose를 기동하고 `docker compose port frontend 8080`으로 호스트 바인딩을 확인한다. Express 포트는 Compose 네트워크에서만 접근한다. 프록시 토폴로지를 검증한 뒤 신뢰할 프록시 IP나 CIDR만 `TRUST_PROXY`에 설정한다.
3. `caddy.example`의 예시 도메인과 포트를 실제 승인된 값으로 바꾼다. 기존 Caddy 설정을 백업하고 전용 사이트 블록을 추가한다. 기존 Caddy 프로세스와 설정 경로를 확인한 뒤 `caddy validate`에서 통과한 설정을 리로드한다.
4. HTTPS에서 상태 API와 SPA 경로, Secure 세션 쿠키, 입력·재생·저장을 확인한다. 기존 서비스에 접근이 계속 가능한지 확인하고 `docker compose stats --no-stream`으로 실제 사용량을 기록한다.
5. 발표용 기본 곡 입력과 재시작 검증을 마친 뒤 [DB 백업](BACKUP.md)을 실행한다. 발표 종료 절차는 [공개 종료 문서](REMOVE.md)를 따른다.
