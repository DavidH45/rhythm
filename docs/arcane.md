# Deploy Rhythm with Arcane

**Already running Arcane?** Skip to [Prepare Rhythm](#prepare-rhythm). Use your existing projects directory and manager version. Keep your existing Arcane configuration.

**Starting from scratch?** Install the manager below now. The [manager Compose file](arcane.compose.yaml) is ready. Rhythm's own [compose.yaml](../compose.yaml) and [Dockerfile](../Dockerfile) are in the project root.

This walkthrough uses a Linux homelab with standard Docker Engine, the Compose plugin, OpenSSL, SSH and a non-root account with Docker access. Commands run in Bash on that host unless labeled PowerShell. Replace `user@homelab` with your SSH destination. Use a current Docker Engine (28+ for [loopback port isolation](https://docs.docker.com/engine/network/port-publishing/)). No registry or Git repository is required for Rhythm.

## Install the Arcane manager

The template follows the [Arcane manager installation guide](https://getarcane.app/docs/get-started/installation) and uses the current manager image. For older installations consult the [v3 migration guide](https://getarcane.app/docs/get-started/migrate-v3) before changing images. The [Docker socket grants host control](https://docs.docker.com/engine/security/). Keep Arcane admin-only. These instructions use a loopback port and SSH tunnel.

1. On a fresh host, check Docker and create the folders. If `/opt/docker` exists, check its ownership and reuse it without changing other projects' permissions.

```bash
docker version
docker compose version
mkdir -p "$HOME/arcane"
if [ ! -d /opt/docker ]; then
  sudo install -d -m 750 -o "$(id -u)" -g "$(id -g)" /opt/docker
fi
```

2. From PowerShell in the Rhythm project folder, copy the manager template to the new host.

```powershell
scp .\docs\arcane.compose.yaml user@homelab:arcane/compose.yaml
```

3. On the host, generate the manager key once. Back up this `.env` securely along with the `arcane-data` volume. Keep the key stable across restarts and upgrades.

```bash
cd "$HOME/arcane"
umask 077
if [ ! -e .env ]; then
  key=$(openssl rand -hex 32) &&
    printf 'PUID=%s\nPGID=%s\nARCANE_ENCRYPTION_KEY=%s\n' "$(id -u)" "$(id -g)" "$key" > .env
  unset key
fi
docker compose config --quiet && docker compose up -d
docker compose ps
```

4. From PowerShell, open the tunnel. Leave this terminal open while managing the host.

```powershell
ssh -N -L 127.0.0.1:3552:127.0.0.1:3552 user@homelab
```

5. Open [Arcane locally](http://localhost:3552). Once the service is healthy, run the following in the host's `~/arcane` directory in a private terminal. Sign in as `arcane` with the displayed initial password and change it immediately.

```bash
docker compose cp arcane:/app/data/initial-admin-password ./initial-admin-password
chmod 600 ./initial-admin-password
cat ./initial-admin-password
```

Remove the temporary host copy after the password change. Under **Projects**, confirm that Arcane sees `/opt/docker`. The template mounts the same absolute path inside the manager so it can read complete projects.

## Prepare Rhythm

### Choose the iPhone address first

Use a stable HTTPS hostname before enrolling the first passkey. Changing it can require re-enrollment. Keep the manager on port 3552 separate from the app on port 3000.

- **Private Tailscale option** — Connect the host and iPhone to the same tailnet, enable HTTPS and restrict access to your devices. Run `tailscale serve status` first. If the default HTTPS endpoint is free, run the commands below. Follow any authorization link and save the HTTPS origin shown. A proxy error is expected until Rhythm starts. See [Tailscale Serve](https://tailscale.com/docs/reference/tailscale-cli/serve).
- **Existing HTTPS proxy** — On the same host, route a dedicated hostname to `http://127.0.0.1:3000`. Preserve the original host and forward the HTTPS scheme. A containerized proxy needs a shared Docker network with `web` and upstream `http://web:3000`. Limit access to your private network.

```bash
sudo tailscale serve --bg http://127.0.0.1:3000
tailscale serve status
```

### Transfer the finished project

Confirm the root has `compose.yaml`, `Dockerfile`, `.dockerignore`, `.env.example`, package files, Prisma migrations and source. The [Arcane project](https://getarcane.app/docs/docker/projects) builds from this folder. Pasting YAML alone leaves the Docker build without source files.

From PowerShell in the finished project, prepare the first upload. Inspect the file list before sending. Exclude any extra credentials, private data, dumps or local settings. If you use Git, `git archive -o ..\rhythm.tar HEAD` is an alternative for a clean, fully committed release.

```powershell
tar -cf ..\rhythm.tar --exclude=.git --exclude=node_modules --exclude=.next --exclude=coverage --exclude=.env --exclude=".env.*" --exclude="*.pem" --exclude="*.key" --exclude="*.dump" --exclude="*.age" --exclude=.dev --exclude="chrome-*" --exclude=calendar.png --exclude=offline.png --exclude=timeline.png .
tar -rf ..\rhythm.tar .env.example
tar -tf ..\rhythm.tar
```

```powershell
scp ..\rhythm.tar user@homelab:rhythm.tar
```

On the host, use a fresh directory for the first deployment. The deploying account and Arcane's configured UID must have access. For an existing manager, substitute its host projects directory for `/opt/docker` throughout.

```bash
mkdir -m 700 /opt/docker/rhythm &&
  cd /opt/docker/rhythm &&
  tar -xf "$HOME/rhythm.tar" &&
  cp .env.example .env &&
  chmod 600 .env
```

### Set production values

Edit `/opt/docker/rhythm/.env` privately, following [.env.example](../.env.example). Use the app's own secrets, separate from the manager key. Compose refuses to start with a variable missing, and `migrate` stops the stack if one is still a placeholder or malformed. Its log names the variable, never the value.

| Variable | Production value |
|---|---|
| `POSTGRES_USER`, `POSTGRES_DB` | `rhythm` for each |
| `POSTGRES_PASSWORD` | Fresh output of `openssl rand -hex 32` |
| `BETTER_AUTH_SECRET` | A second independent `openssl rand -hex 32` |
| `BETTER_AUTH_URL` | Exact app origin such as `https://rhythm.example.ts.net` with no trailing slash |
| `PASSKEY_RP_ID` | The same hostname alone, e.g. `rhythm.example.ts.net` |
| `OWNER_PASSWORD` | Optional. Leave empty for passkeys only; otherwise at least 8 characters, and it also unlocks private content |
| `OWNER_PIN` | Optional 4-digit PIN, asked together with the password at sign-in, and on its own to unlock private content, export or delete once signed in |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | Generate one pair with `npm run push:keys` on the development machine. Keep the private key secret and the pair stable. |
| `VAPID_SUBJECT` | A valid contact such as `mailto:you@example.com` with your own address |

Compose builds the internal database URL from the `POSTGRES_*` values. PostgreSQL is not published. Changing the `POSTGRES_*` values later does not change the existing volume. Set your time zone in Rhythm Settings. Check the [Better Auth passkey options](https://better-auth.com/docs/plugins/passkey) if enrollment fails.

## Build and verify

1. From `/opt/docker/rhythm` run `docker compose config --quiet`. Correct missing variables before continuing. Avoid printing expanded configuration containing secrets.
2. In **Arcane → Projects**, refresh and open the discovered `rhythm` project on the correct host. Confirm its folder, then choose **Build & Deploy**. If missing, check the projects mount and UID permissions. Keep this project name stable so the same named volume is reused.
3. On the host, run the checks below. Expect `db`, `web` and `worker` healthy (the worker takes about 30 seconds) and `migrate` exited with code 0. If migrations fail, inspect their logs first. [Compose startup conditions](https://docs.docker.com/compose/how-tos/startup-order/) should keep the app and worker waiting until the migrations succeed.

```bash
cd /opt/docker/rhythm
docker compose ps -a
curl -fsS http://127.0.0.1:3000/api/health
```

4. Run `docker compose exec web npm run owner:setup` in a private terminal. On the iPhone, open the final HTTPS URL in Safari, use the one-time code and register a passkey. Sign out and back in. Add the site to the Home Screen, open it there, and enable notifications under **Settings → Notifications**. See [WebKit's iPhone push guidance](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/).
5. Test an ordinary log, Undo, private relock, offline logging and reconnect. Verify one synced entry, one generic test notification and a [Shortcut](shortcuts.md). Restart the project and confirm the entry remains. Keep the tailnet connected for remote logging and sync.

## Export and delete your data

**Settings → Your data**, after unlocking private content. Each action asks for the passkey again.

- **Export** saves one JSON file with activities, categories, entries (including private and deleted ones), notes, goals, reminders and settings. It holds no passkeys, sessions or tokens. It is not encrypted, so store it carefully. It is a portable copy, not a restore format: use database backups for recovery.
- **Delete all data** needs the word `DELETE`. It erases the data and settings, signs out every device and revokes notification subscriptions and Shortcut tokens. Your passkey stays. Unsynced entries left on another device are refused and can be discarded there. **Backups are independent** and keep old data until they expire or you remove them, including off-host copies.

## Back up and recover

Back up before every update and nightly. [deploy/backup.sh](../deploy/backup.sh) streams a PostgreSQL [custom-format dump](https://www.postgresql.org/docs/current/app-pgdump.html) through [age](https://github.com/FiloSottile/age) encryption, so no plain dump touches the disk.

**Keys and secrets** — On a trusted recovery machine (not the host) run `age-keygen -o rhythm.key` once. Keep that private key offline, with a second copy. The host only gets the printed `age1…` public recipient. Separately keep an encrypted copy of the app `.env`, the exact release files and the manager's key. A database backup without them cannot rebuild the service, and Arcane's project history does not contain PostgreSQL data.

**Run and schedule** — Install `age` on the host, then:

```bash
cd /opt/docker/rhythm
AGE_RECIPIENT='age1REPLACE' bash deploy/backup.sh
```

Add it to the deploying user's crontab (`crontab -e`). Set `BACKUP_REMOTE` to an scp destination with key-based login for the off-host copy:

```cron
15 3 * * * AGE_RECIPIENT=age1REPLACE BACKUP_REMOTE=user@nas:rhythm bash /opt/docker/rhythm/deploy/backup.sh >>$HOME/rhythm-backup.log 2>&1
```

The script keeps the newest backup of each of the last 7 days and 4 weeks in `~/rhythm-backups`. It never prunes the remote, so set retention there. Check at least monthly that a recent file exists on both sides, or have your monitoring alert when the newest one is older than two days.

**Restore rehearsal** — Copy a backup to the recovery machine (Docker and `age` needed) and run it against a throwaway, network-less PostgreSQL:

```bash
bash deploy/restore-check.sh rhythm-YYYYMMDDTHHMMSSZ.dump.age rhythm.key
```

Compare the printed counts with what you expect.

**Restore production** — Copy the chosen backup to the host. Decrypt on the recovery machine and pipe over SSH, so the private key never leaves it. First stop writers:

```bash
# Host
cd /opt/docker/rhythm
docker compose stop web worker
docker compose exec -T db sh -c 'createdb -U "$POSTGRES_USER" rhythm_restored'
```

```bash
# Recovery machine
age -d -i rhythm.key backup.dump.age |
  ssh user@homelab 'cd /opt/docker/rhythm && docker compose exec -T db sh -c "pg_restore -U \"\$POSTGRES_USER\" -d rhythm_restored --exit-on-error --no-owner --no-privileges"'
```

```bash
# Host: swap names, keeping the previous database until you are satisfied
docker compose exec -T db sh -c 'psql -U "$POSTGRES_USER" -d postgres -v ON_ERROR_STOP=1 \
  -c "ALTER DATABASE rhythm RENAME TO rhythm_before_restore" \
  -c "ALTER DATABASE rhythm_restored RENAME TO rhythm"'
docker compose up -d
```

On a new host, restore the saved release and `.env`, run `docker compose up -d db`, then the same steps.

**Owner account** — The restored database holds your passkey, which works only on the same hostname. If the passkey is lost or the hostname changed, run `docker compose exec web npm run owner:setup -- --recover`. It keeps tracking data and removes passkeys, sessions, subscriptions and tokens. **After any restore**, consider doing this: an old backup brings back sessions and tokens revoked since it was taken, and deleted data.

**Updates and rollback** — Back up first. Save the previous release and keep the same project name, volume and `.env`. Stage the new source outside the scanned directory, check for changed settings, then replace the source and rebuild in Arcane. Repeat the health and login checks. For a code-only rollback, rebuild the saved version if its schema is compatible. For incompatible migrations, restore the matching backup as above and reconcile any later entries. Avoid `docker compose down -v` and volume pruning.
