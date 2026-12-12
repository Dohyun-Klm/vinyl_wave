# Vinyl Wave SQLite 백업과 복원 검증

SQLite 온라인 백업으로 WAL이 적용된 일관된 스냅샷을 만든다. 백업에는 회원 데이터가 들어가므로 접근을 제한하고 Git·공개 경로에 복사하지 않는다.

## 현재 Windows 로컬 데이터 준비

아래 PowerShell 예시의 `$backend`는 현재 사용 중인 Vinyl Wave 백엔드 이름이다. Docker Desktop에서 대상 Compose 프로젝트와 `/data` 볼륨을 확인하고 실행한다.

```powershell
$backend = 'vinyl-wave-album-qa-backend-1'
$stamp = Get-Date -AsUTC -Format 'yyyyMMddTHHmmssZ'
$folder = New-Item -ItemType Directory "backups/oci-initial/$stamp"
$owner = [Security.Principal.WindowsIdentity]::GetCurrent().Name
icacls $folder.FullName /inheritance:r /grant:r "${owner}:(OI)(CI)F" 'SYSTEM:(OI)(CI)F'
if ($LASTEXITCODE -ne 0) { throw 'Could not restrict snapshot access' }
$scratch = "/tmp/vinyl-wave-oci-$stamp.sqlite"
$counts = Get-Content -Raw backend/src/database-transfer.js | docker exec -i $backend node --input-type=module - backup $scratch
if ($LASTEXITCODE -ne 0) { throw 'Backup failed' }
$file = Join-Path $folder.FullName 'vinyl-wave.sqlite'
docker cp "${backend}:$scratch" $file
if ($LASTEXITCODE -ne 0) { throw 'Snapshot copy failed' }
$hash = (Get-FileHash -LiteralPath $file -Algorithm SHA256).Hash.ToLowerInvariant()
Set-Content -LiteralPath (Join-Path $folder.FullName 'SHA256SUMS') -Value "$hash  vinyl-wave.sqlite`n" -Encoding ascii -NoNewline
Set-Content -LiteralPath (Join-Path $folder.FullName 'record-counts.json') -Value $counts -Encoding ascii
docker exec $backend node -e 'require("node:fs").unlinkSync(process.argv[1])' $scratch
```

전송 대상은 스냅샷, 체크섬과 필요시 검증용 건수 파일이다. DB를 릴리스 이미지나 공개 경로에 넣지 않는다. 데이터가 추가로 변경되면 최초 이전 직전에 최신 스냅샷을 다시 만든다.

## OCI 온라인 백업과 복원 검증

[배포 문서](DEPLOY.md)의 `compose_release` 함수와 현재 활성 `release` 값을 사용한다.

```sh
set -eu
umask 077
stamp=$(date -u +%Y%m%dT%H%M%SZ)
snapshot="/tmp/vinyl-wave-$stamp.sqlite"
backup_dir="./backups/$stamp"
mkdir -p ./backups
mkdir "$backup_dir"

compose_release "$release" exec -T backend node backend/src/database-transfer.js backup "$snapshot" > "$backup_dir/record-counts.json"
compose_release "$release" cp "backend:$snapshot" "$backup_dir/vinyl-wave.sqlite"
(cd "$backup_dir" && sha256sum vinyl-wave.sqlite > SHA256SUMS)
compose_release "$release" exec -T backend node -e 'require("node:fs").unlinkSync(process.argv[1])' "$snapshot"
```

다른 저장 매체에 백업을 옮긴 뒤 체크섬을 검증한다. 다음 명령은 임시 메모리 파일시스템에만 복원한다. 복원 출력의 건수를 `record-counts.json`과 대조한다.

```sh
(cd "$backup_dir" && sha256sum -c SHA256SUMS)
docker run --rm -i --network none \
  --tmpfs /data:rw,nosuid,nodev,uid=1000,gid=1000,mode=0700 \
  "vinyl-wave-backend:$revision" node backend/src/database-transfer.js restore < "$backup_dir/vinyl-wave.sqlite"
```

운영 복원이 필요하면 검증한 백업과 체크섬을 확보하고 별도 승인을 받는다. 운영 복원 후 서비스 기동, 로그인, 재생목록과 저장곡 조회까지 확인한다.
