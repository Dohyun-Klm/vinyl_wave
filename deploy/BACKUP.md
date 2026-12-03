# Vinyl Wave SQLite 백업과 복원 검증

SQLite 온라인 백업으로 WAL이 적용된 일관된 스냅샷을 만든다. 다음 명령은 프로젝트 루트의 Bash에서 실행한다. 백업에는 회원 데이터가 들어가므로 접근을 제한하고 Git·공개 경로에 복사하지 않는다.

```sh
set -eu
umask 077
stamp=$(date -u +%Y%m%dT%H%M%SZ)
snapshot="/tmp/vinyl-wave-$stamp.sqlite"
backup_dir="./backups/$stamp"
mkdir -p ./backups
mkdir "$backup_dir"

docker compose exec -T backend node --input-type=module -e '
import { DatabaseSync, backup } from "node:sqlite"
const db = new DatabaseSync(process.env.DATABASE_PATH, { readOnly: true })
try { await backup(db, process.argv[1]) } finally { db.close() }
' "$snapshot"
docker compose cp "backend:$snapshot" "$backup_dir/vinyl-wave.sqlite"
(cd "$backup_dir" && sha256sum vinyl-wave.sqlite > SHA256SUMS)
```

다른 저장 매체에 백업을 옮긴 뒤 체크섬을 검증한다. 복원 테스트는 새 Compose 프로젝트와 새 볼륨에서 한다. 다음 명령은 기존 테스트 파일이나 운영 파일을 덮어쓰지 않는다.

```sh
(cd "$backup_dir" && sha256sum -c SHA256SUMS)
docker compose -p vinyl-wave-restore run --rm --no-deps -T backend \
  node --input-type=module -e '
import { readFileSync, writeFileSync } from "node:fs"
import { DatabaseSync } from "node:sqlite"
const path = process.env.DATABASE_PATH
writeFileSync(path, readFileSync(0), { flag: "wx", mode: 0o600 })
const db = new DatabaseSync(path, { readOnly: true })
try {
  const status = db.prepare("PRAGMA integrity_check").all()
  if (status.length !== 1 || status[0].integrity_check !== "ok") throw new Error("SQLite integrity check failed")
  if (db.prepare("PRAGMA foreign_key_check").all().length) throw new Error("SQLite foreign key check failed")
  console.log("SQLite integrity and foreign-key checks passed")
} finally { db.close() }
' < "$backup_dir/vinyl-wave.sqlite"
```

복원 프로젝트의 볼륨은 `vinyl-wave-restore_data`다. 검증한 스냅샷과 체크섬을 확보한 뒤 운영 복원이 필요하면 별도 승인을 받고 진행한다. 운영 복원 후 서비스 기동, 로그인, 재생목록·즐겨찾기 조회까지 확인한다.
