# Deployment

Three parts, in this order: [server](#1-server), [game settings](#2-game-settings), [builds](#3-builds). Ads and purchases need the server first.

## 1. Server

### What you need

A VPS with 2 GB memory, 10 GB free disk, Docker with Compose v2, `openssl`, `python3`, `curl`, and a domain such as `api.yourgame.com`
whose A record points to it.

### First installation

```bash
git clone <this repository> && cd <folder>/pawn-shop-empire/backend
scripts/init-env.sh        # writes .env with random passwords
nano .env                  # PSE_DOMAIN, PSE_ACME_EMAIL, PSE_MODE, PSE_OPERATOR_*, PSE_CONTACT_EMAIL
scripts/set-admin-password.sh
scripts/check-vps.sh       # looks only, changes nothing
scripts/deploy.sh          # shows the report again and stops
scripts/deploy.sh --yes    # builds, starts and checks
```

`PSE_MODE` decides who answers on ports 80 and 443:

- `edge`: this stack does, with its own nginx and a certificate from Let's Encrypt. Only if the ports are free.
- `host`: you already run a web server. The API listens on `127.0.0.1:8090`; use `deploy/nginx/existing-host.conf.example`.

The scripts touch only the Compose project `pawn-shop-empire`. If a port is taken, `check-vps.sh` names the service and stops. It never stops anything of yours.

Check: `https://<domain>/healthz` answers `{"status":"ok"}`, `/privacy` shows your name, `/admin/` asks for the password.

### Daily care

```cron
17 3 * * *    /path/backend/scripts/backup.sh
*/10 * * * *  /path/backend/scripts/monitor.sh
```

In `edge` mode certificates renew by themselves. `monitor.sh` prints a line per problem; set `PSE_ALERT_COMMAND` to send it
somewhere. `PSE_BACKUP_REMOTE` copies backups to another machine. A backup on the same disk is only half a backup.

### Updates

```bash
git pull && scripts/deploy.sh --yes
```

It makes a backup before the migration.

### Rollback

```bash
git checkout <last good commit>
scripts/restore.sh backups/pse-<date>.dump   # only if the migration changed the database
scripts/deploy.sh --yes
```

`restore.sh` replaces the progress of all players and asks first. It also saves the current state.

### Store credentials

Files go into `backend/secrets/`, paths into `.env` as `/run/pse-secrets/<file>`. Then run `scripts/deploy.sh --yes`. While they are missing, purchases
stay open and nothing is credited.

| Store | Where to get it | `.env` |
| --- | --- | --- |
| Google | Google Cloud: service account with a JSON key, Android Publisher API switched on. Play Console > Users and permissions: invite its address with *View financial data* and *Manage orders* | `PSE_GOOGLE_SERVICE_ACCOUNT_FILE` |
| Apple | App Store Connect > Users and Access > Integrations > In-App Purchase: key (.p8), key id, issuer id | `PSE_APPLE_PRIVATE_KEY_FILE`, `PSE_APPLE_KEY_ID`, `PSE_APPLE_ISSUER_ID` |
| Apple | Root certificate "Apple Root CA - G3" from apple.com/certificateauthority | `PSE_APPLE_ROOT_CERT_FILE` |

### Sign-in with Google and Apple

Optional. While the values are empty, the game does not show the buttons and the transfer code does the same job. Both consoles ask for a return
address: `https://<domain>/v1/auth/sign-in/callback`. Apple asks for its own sign-in as soon as an iPhone app offers Google's, so set up both.

| Provider | Where to get it | `.env` |
| --- | --- | --- |
| Google | Google Cloud > APIs & Services > Credentials > OAuth client ID, type *Web application*. The consent screen needs no extra permissions | `PSE_GOOGLE_CLIENT_ID`, `PSE_GOOGLE_CLIENT_SECRET` |
| Apple | Developer account > Identifiers: a *Services ID* with *Sign in with Apple*; Keys: a key (.p8) with the same service | `PSE_APPLE_SERVICE_ID`, `PSE_APPLE_TEAM_ID`, `PSE_APPLE_SIGN_IN_KEY_ID`, `PSE_APPLE_SIGN_IN_KEY_FILE` |

### Asking for updates

`PSE_MIN_APP_VERSION=1.2.0` makes older apps ask once per start for the update. They stay playable.

## 2. Game settings

Everything that differs per release is in `unity/release.json`:

- `api_url`: `https://<domain>`; `privacy_url`: `https://<domain>/privacy`; `terms_url`: `https://<domain>/terms`
- `version`, `build`, `apple_team_id`, `apple_app_id` (the number in the App Store address; the links for rating and updating on iPhones need it)
- `admob`: the app id and the two ad unit ids per platform. The file ships with Google's official test ids. **Never tap your own live ads.**

In AdMob, for the rewarded unit: *Server-side verification*, callback address `https://<domain>/v1/ads/ssv`. Under *Privacy & messaging*, publish a
European consent form and, for iOS, the tracking explainer. Set `PSE_ADMOB_PUBLISHER_ID` in `.env` so that `/app-ads.txt` works, and enter the same
domain as developer website in both stores.

In both stores, create these products with exactly these ids: `starter_pack`, `value_pack`, `mega_pack`, `ultimate_pack`, `welcome_bundle` (consumable)
and `no_ads` (non-consumable).

## 3. Builds

### On your computer

1. Install Unity **6000.3.28f1** with Android Build Support (SDK, NDK, OpenJDK) and, on a Mac, iOS Build Support.
2. Open `pawn-shop-empire/unity`. The first import takes a while.
3. **Pawn Shop Empire > Set Up Project**, then open `Assets/PawnShopEmpire/Built/Main.unity` and press Play.
4. **Window > General > Test Runner**: run the play-mode tests.
5. **Pawn Shop Empire > Build Android (test)** gives an APK with test ads.

For the store build, create an upload key once and keep it and its passwords safe. Without them you cannot update the app without Google's help.

```bash
keytool -genkeypair -v -keystore upload.keystore -alias upload -keyalg RSA -keysize 4096 -validity 10000
export PSE_KEYSTORE=/path/upload.keystore PSE_KEYSTORE_PASS=... PSE_KEY_ALIAS=upload PSE_KEY_PASS=...
Unity -batchmode -quit -projectPath unity -buildTarget Android \
  -executeMethod PawnShopEmpire.EditorTools.Builder.Android -pseRelease 1 -pseBuild 1
```

The store build stops with a list if test ads, addresses, packages or the key are missing.

### On GitHub, without a powerful computer or a Mac

The workflow **Pawn Shop Empire - Unity build** imports the project, runs the play-mode tests and builds. Add these secrets under
*Settings > Secrets and variables > Actions*:

| Secret | For | Content |
| --- | --- | --- |
| `UNITY_LICENSE`, `UNITY_EMAIL`, `UNITY_PASSWORD` | every build | Your Unity account and its licence file, see [game.ci/docs/github/activation](https://game.ci/docs/github/activation) |
| `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASS`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASS` | Android store build | `base64 -w0 upload.keystore` and its passwords |
| `APPLE_API_KEY_P8`, `APPLE_API_KEY_ID`, `APPLE_API_ISSUER_ID` | iOS store build | App Store Connect > Integrations > Team keys, role Admin |

A run with *Store* on gives a signed `.aab` for Google Play, or a signed iOS app that it can send straight to App Store Connect.

**The first APK, step by step:**

1. Install [Unity Hub](https://unity.com/download) on any computer and sign in. *Preferences > Licenses > Add > Get a free personal license*.
2. Open the file `Unity_lic.ulf` with a text editor. Windows: `C:\ProgramData\Unity\`, Mac: `/Library/Application Support/Unity/`.
3. Create the secrets `UNITY_LICENSE` (the whole text of that file), `UNITY_EMAIL` and `UNITY_PASSWORD`.
4. *Actions > Pawn Shop Empire - Unity build > the latest run > Re-run all jobs*. Changing the number in `unity/build-request.txt` does the same.
5. Download **PawnShopEmpire-test-apk** at the bottom of the finished run and install it on a phone.

Without the secrets the run ends after a few seconds and names what is missing. A test app is built even if a play-mode test fails; a store build is
not. The button *Run workflow*, with a choice of platform and *Store*, appears once the file is on the default branch (`main`).

### Preview without Unity

`preview-app/` packs the game's own C# rules and pages, compiled to WebAssembly, with the same models, textures and baked light into an Android app.
Use it to try the game and to show it around. **It is not the product:** no ads, no purchases, no cloud save, and the shop is drawn by WebGL and not by
Unity. The workflow **Pawn Shop Empire - preview app** builds it and plays it in an Android emulator. Each signing key counts as another app maker:
if Android refuses an update, uninstall the old preview first, which also deletes its save.
