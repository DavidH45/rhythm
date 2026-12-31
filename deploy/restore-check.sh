#!/usr/bin/env bash
# Prove a backup restores, in a throwaway PostgreSQL with no network. Run it on a
# trusted machine that has Docker and age, never with production's database:
#   bash deploy/restore-check.sh rhythm-....dump.age rhythm.key
set -euo pipefail
backup="${1:?Usage: restore-check.sh BACKUP.dump.age AGE_KEY_FILE}"
key="${2:?Usage: restore-check.sh BACKUP.dump.age AGE_KEY_FILE}"
name="rhythm-restore-check-$$"

docker run -d --name "$name" --network none -e POSTGRES_HOST_AUTH_METHOD=trust postgres:18-alpine >/dev/null
trap 'docker rm -f -v "$name" >/dev/null' EXIT
for _ in $(seq 60); do
  docker exec "$name" pg_isready -h 127.0.0.1 -U postgres >/dev/null 2>&1 && break
  sleep 1
done

docker exec "$name" createdb -U postgres rhythm_restore_test
age -d -i "$key" "$backup" |
  docker exec -i "$name" pg_restore --exit-on-error --no-owner --no-privileges -U postgres -d rhythm_restore_test
echo "Restored. Row counts:"
for table in User Passkey Category Activity ActivityLog Goal Reminder; do
  count=$(docker exec "$name" psql -U postgres -d rhythm_restore_test -Atc "SELECT count(*) FROM \"$table\"")
  printf '  %-12s %s\n' "$table" "$count"
done
