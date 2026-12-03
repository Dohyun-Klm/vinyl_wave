# Vinyl Wave 공개 종료

1. Caddy/DNS 변경 승인을 받고 Vinyl Wave 전용 외부 라우팅을 종료한다. 수정 전에 설정을 백업하고, 정책에 맞게 DNS 항목과 기존 서비스 응답을 확인한다.
2. [SQLite 백업과 복원 검증](BACKUP.md)을 완료하고 체크섬과 보관 위치를 남긴다.
3. 배포 디렉터리에서 `docker compose --project-name vinyl-wave down`으로 프로젝트 컨테이너와 네트워크를 내린다. 이 명령은 데이터 볼륨을 보존한다.
4. 데이터 삭제를 별도로 승인받으면 `docker volume inspect vinyl-wave_data`로 Compose 프로젝트 라벨과 정확한 볼륨 이름을 확인한 뒤 해당 볼륨만 삭제한다. 복원 테스트 볼륨은 별도 대상으로 확인한다.
5. 기존 호스트 서비스와 백업 접근을 다시 확인한다.
