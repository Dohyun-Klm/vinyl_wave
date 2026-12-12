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

## OCI 배포 패키지

저장소에서 배포할 변경을 커밋한 뒤, Docker Desktop이 실행 중인 Windows의 PowerShell 7.3 이상에서 실행한다.

```powershell
./deploy/build-release.ps1
```

`backups/oci-releases/<커밋 SHA>/`에 ARM64 이미지 아카이브, Compose 파일 두 개, 릴리스 환경 파일과 SHA-256 목록이 생성된다. 앱 이미지와 DB 스냅샷은 별도 파일로 보관한다. 최초 이전에 사용할 DB는 [SQLite 백업과 복원](BACKUP.md)의 절차로 준비한다.

## OCI 비공개 기동

OCI 접속·배포·Caddy/DNS 변경은 각각 승인 후 진행한다. 현재 OCI 운영 기록에서 ARM64, 호스트 Caddy, 기존 서비스와 포트 현황을 확인하고, 접속 승인 후 실제 여유 자원과 포트 충돌을 확인한다. 배포에는 `/opt/vinyl-wave`, Compose 프로젝트 `vinyl-wave`, 네트워크 `vinyl-wave_default`, 볼륨 `vinyl-wave_data`를 사용한다. 프론트엔드는 후보 포트 `127.0.0.1:3020`으로 컨테이너의 `8080`에 연결하며, 백엔드 `3000`은 내부 네트워크에서만 접근한다.

전용 디렉터리에 `.env`, `releases/<커밋 SHA>/`, 접근을 제한한 `incoming/`을 둔다. 배포 파일과 초기 스냅샷은 승인된 SSH 연결로 전송한다. 비공개 확인에는 `NODE_ENV=development`, `VINYL_WAVE_PORT=3020`, `APP_ORIGIN=http://localhost:4320`을 사용한다. SSH 터널은 로컬의 `127.0.0.1:4320`을 OCI의 `127.0.0.1:3020`에 연결하고 브라우저에서는 `http://localhost:4320/`으로 연다. 기존 DB의 관리자와 회원을 이어 쓰므로 초기 관리자 이름과 비밀번호는 비워 둔다.

OCI의 `/opt/vinyl-wave`에서 Bash로 실행한다. `revision`에는 전송한 디렉터리의 커밋 SHA를 넣는다.

```sh
umask 077
cd /opt/vinyl-wave
release="$PWD/releases/${revision:?Set the release commit SHA}"

compose_release() {
  local directory=$1
  shift
  env -u VINYL_WAVE_RELEASE docker compose --project-name vinyl-wave --project-directory /opt/vinyl-wave \
    --env-file /opt/vinyl-wave/.env --env-file "$directory/release.env" \
    -f "$directory/compose.yaml" -f "$directory/compose.oci.yaml" "$@"
}

(cd "$release" && sha256sum -c SHA256SUMS)
docker image load --input "$release/images.tar"
compose_release "$release" config --quiet
```

최초 기동 전에 `incoming/`에 둔 스냅샷의 체크섬을 검증하고 빈 전용 볼륨에 복원한다. 복원은 기존 SQLite 파일이 있으면 실패한다.

```sh
(cd incoming && sha256sum -c SHA256SUMS)
compose_release "$release" run --rm --no-deps --pull never -T backend \
  node backend/src/database-transfer.js restore < incoming/vinyl-wave.sqlite
compose_release "$release" up -d --no-build --pull never --wait
curl -fsS http://127.0.0.1:3020/api/health
```

SSH 터널에서 회원 로그인, 재생목록과 공용·개인 저장곡, 실제 YouTube·SoundCloud 링크 재생을 확인한다. 회원 계정과 저장 데이터는 SQLite에서 이어지며, 브라우저에 저장한 턴테이블 설정과 현재 대기열은 사용하는 브라우저에서 관리한다.

## HTTPS 공개

발표 기간과 도메인을 확정한 뒤 별도로 승인받는다. `.env`의 `NODE_ENV=production`과 실제 HTTPS `APP_ORIGIN`을 지정한다. OCI Compose는 공개 경로인 Caddy → Nginx → Express에 맞춰 `TRUST_PROXY`를 기본값 `2`로 설정한다. Caddy는 외부 요청의 전달 주소를 재작성하고, Nginx는 프록시 주소를 추가한다. 프론트엔드 포트는 호스트 루프백에, Express는 전용 Compose 네트워크에 바인딩한다. 공개 요청이 Caddy를 거치도록 유지하며 프록시 토폴로지가 바뀌면 `TRUST_PROXY`를 실제 신뢰 프록시 IP나 CIDR에 맞춘다. [Express 프록시 동작](https://expressjs.com/en/guide/behind-proxies/) · [Caddy 전달 헤더](https://caddyserver.com/docs/caddyfile/directives/reverse_proxy#defaults)

Caddy의 전용 사이트 설정은 기존 운영 구조를 확인한 뒤 [예시](caddy.example)에 맞춰 추가한다. Caddy 설정 백업, 검증, 리로드를 거쳐 HTTPS 상태 API, Secure 세션 쿠키, 재생, 저장과 기존 서비스 응답을 확인한다. DNS 변경은 전용 레코드가 필요한 경우에만 시행한다.

## 이후 업데이트와 롤백

1. 로컬에서 수정·검증·커밋한 뒤 같은 스크립트로 새 릴리스를 만든다. 이후 업데이트에서는 새 이미지와 Compose 파일만 전송한다.
2. OCI에서 현재 릴리스의 [SQLite 백업](BACKUP.md)을 만들고, 새 릴리스의 체크섬을 검증한 뒤 이미지를 반입한다. 현재 `.env`와 데이터 볼륨을 사용해서 새 릴리스에 `up -d --no-build --pull never --wait`를 실행한다. 최초 복원 명령은 반복하지 않는다.
3. 상태 API와 브라우저에서 로그인·저장곡·재생을 확인하고, 활성 커밋과 직전 릴리스를 기록한다. 롤백할 때는 스키마 호환성을 확인한 뒤 이전 릴리스로 같은 `up` 명령을 실행한다. 스키마가 호환되지 않으면 승인 후 백업을 새 볼륨에 복원해 확인한 뒤 전환한다.

종료할 때는 [프로젝트 철거 절차](REMOVE.md)를 따른다.
