#!/usr/bin/env bash
# Encrypted database backup, run on the Docker host: bash deploy/backup.sh
#   AGE_RECIPIENT  required: the age1... public key. The private key stays off this host.
#   BACKUP_DIR     default ~/rhythm-backups
#   BACKUP_REMOTE  optional scp destination for an off-host copy, e.g. user@nas:rhythm
# Keeps the newest backup of each of the last 7 days and 4 weeks in BACKUP_DIR.
set -euo pipefail
umask 077
: "${AGE_RECIPIENT:?Set AGE_RECIPIENT to your age public key}"
dir="${BACKUP_DIR:-$HOME/rhythm-backups}"
cd "$(dirname "$0")/.."
mkdir -p "$dir"

dest="$dir/rhythm-$(date -u +%Y%m%dT%H%M%SZ).dump.age"
trap 'rm -f "$dest.partial"' EXIT
docker compose exec -T db sh -c 'exec pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc' |
  age -r "$AGE_RECIPIENT" -o "$dest.partial"
mv "$dest.partial" "$dest"
echo "Encrypted backup saved to $dest"

# Newest first; keep the first file seen for each recent day and ISO week.
days=" " weeks=" " day_count=0 week_count=0
for file in $(ls -1 "$dir" | grep -E '^rhythm-[0-9]{8}T[0-9]{6}Z\.dump\.age$' | sort -r); do
  day=${file:7:8}
  week=$(date -u -d "$day" +%G%V)
  keep=
  if [[ $days != *" $day "* && $day_count -lt 7 ]]; then days+="$day " day_count=$((day_count + 1)) keep=1; fi
  if [[ $weeks != *" $week "* && $week_count -lt 4 ]]; then weeks+="$week " week_count=$((week_count + 1)) keep=1; fi
  [[ $keep ]] || rm -- "$dir/$file"
done

if [[ ${BACKUP_REMOTE:-} ]]; then
  scp -q -- "$dest" "$BACKUP_REMOTE/"
  echo "Copied off-host"
fi
