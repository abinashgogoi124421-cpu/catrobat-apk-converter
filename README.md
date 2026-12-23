# Catrobat → Play Store Converter

A GitHub Pages web app + GitHub Actions workflow that turns a Pocket Code
`.catrobat` project into a **signed Android App Bundle (.aab)** for Google Play
and a **signed APK** for testing, using the Catroid standalone build flavor from
your fork `abinashgogoi124421-cpu/Catroid`.

```
index.html                          GitHub Pages web app (form + live progress)
manifest.webmanifest                PWA manifest (installable app metadata + icons)
sw.js                               Service worker (offline shell cache)
icons/                              App icons (192/512, maskable, apple-touch-icon)
.github/workflows/convert.yml       Builds signed AAB + APK in GitHub Actions
.github/workflows/create-keystore.yml  One-time upload keystore generator (Actions)
patches/standalone-playstore.patch  Small patch applied to Catroid at build time
scripts/create-upload-keystore.sh   Optional local keystore + secrets helper (needs Java)
scripts/generate-icons.mjs          Optional PWA icon generator (Bun)
projects/                           Uploaded .catrobat projects live here
```

## Install as an app (PWA)

The page is an installable Progressive Web App:

- **Android / Chrome / Edge:** open the page and tap **Install app** (or menu →
  *Install app / Add to Home screen*). It opens full-screen like a native app.
- **iPhone / iPad (Safari):** Share → **Add to Home Screen**.
- After the first visit, the page shell is cached by `sw.js`, so it opens
  offline (building of course still needs internet).
- When you update `index.html`, bump `CACHE` in `sw.js` (e.g. `v1` → `v2`) so
  installed users pick up the new version.

## What the patch fixes in Catroid

Applied automatically by the workflow (your Catroid fork stays untouched):

- `versionCode` / `versionName` become configurable via `-PversionCode` / `-PversionName`
  (the standalone flavor otherwise hardcodes `1` / `1.0`, which Play rejects on re-upload).
- Adds `-PprojectFile=<path>` so a local `.catrobat` file can be bundled directly.
- Hooks the cleanup task to `assembleStandaloneSignedRelease` and
  `bundleStandaloneSignedRelease` as well (upstream only cleaned up after debug builds,
  leaving the project zip, icon, and manifest modified).

## One-time setup

### 1. Create a new GitHub repository

Create a **public** repository (e.g. `catrobat-apk-converter`) and push this folder:

```bash
cd catrobat-apk-converter
git init -b main
git add .
git commit -m "Catrobat to Play Store converter"
git remote add origin https://github.com/YOUR_USER/catrobat-apk-converter.git
git push -u origin main
```

### 2. Enable GitHub Pages

Repo → **Settings → Pages** → Source: **Deploy from a branch** →
Branch: `main` / `/ (root)` → Save.

Your page will be at `https://YOUR_USER.github.io/catrobat-apk-converter/`.

### 3. Create your upload keystore + add secrets

Google Play requires the bundle to be signed with **your own** upload key, never
a debug key. The easiest way (no computer needed):

1. In the repo open **Actions → Create upload keystore (one time) → Run workflow**.
2. When it finishes, open the run → **Artifacts** → download
   `upload-keystore-READ-AND-DELETE.zip` and extract it. It contains
   `upload-key.jks`, `SIGNING_KEYSTORE_BASE64.txt` and `CREDENTIALS.txt`
   (all values for the four secrets).
3. Back up `upload-key.jks` somewhere safe and private (you need it for every
   future update).
4. Add the four secrets below, then **delete the workflow run and artifact**
   (the artifact also expires after 1 day).

Alternative on a computer with Java (uses `keytool` + optional `gh` CLI):

```bash
./scripts/create-upload-keystore.sh YOUR_USER/catrobat-apk-converter
```

Add these four secrets in **Settings → Secrets and variables → Actions**:

| Secret | Value |
| --- | --- |
| `SIGNING_KEYSTORE_BASE64` | base64 of `upload-key.jks` (single line, no newlines) |
| `SIGNING_KEYSTORE_PASSWORD` | keystore password |
| `SIGNING_KEY_ALIAS` | key alias (e.g. `upload`) |
| `SIGNING_KEY_PASSWORD` | key password |

Keep `upload-key.jks` and the passwords somewhere safe. Never commit them.

### 4. Create the app in Google Play Console

1. Play Console → **Create app**, choose the same **application ID** you will
   enter on the page (permanent).
2. Keep **Play App Signing** enabled (default).
3. After your first build, download the `.aab` from the workflow run's
   **Artifacts** section and upload it under **Testing → Internal testing** (or
   Production).
4. Fill in the store listing, content rating, Data Safety form and privacy policy.

## Using the web app

1. Open `https://YOUR_USER.github.io/catrobat-apk-converter/`.
2. Create a **fine-grained personal access token**:
   <https://github.com/settings/personal-access-tokens/new>
   - Repository access: **Only select repositories** → your converter repo
   - Permissions: **Actions: Read and write**, **Contents: Read and write**
     (**Metadata: Read** is automatic)
3. Paste the token into step 1 and press **Test connection**.
4. Drop your `.catrobat` file, check the detected project name/icon, enter the
   application ID, version name and version code.
5. Press **Build signed AAB + APK**. The page uploads the project to
   `projects/`, dispatches the workflow, and shows live step-by-step progress.
6. On success, download the artifact ZIP from the workflow run and upload the
   `.aab` to Play Console.

For every update, increase the version code on the page and build again.

## Notes & caveats

- **Public files:** uploaded `.catrobat` projects are committed to `projects/`
  in your repo. If the repo is public (required for free GitHub Pages), project
  files are public too. Delete old project files if you do not want that.
- **Artifacts** are kept for 30 days; download the AAB and keep it.
- **Standalone app behavior:** the generated app runs on Catroid's standalone
  flavor — it shows Pocket Code's first-run terms dialog and exit screen, and
  declares permissions Catroid normally uses. Mention this in your Play Data
  Safety / privacy policy.
- **License:** Catroid is AGPLv3. Distributing the built app comes with AGPLv3
  source-availability obligations.
- **Workflow inputs** (`gh` alternative to the page):

  ```bash
  gh workflow run convert.yml -R YOUR_USER/catrobat-apk-converter \
    -f project_path=projects/mygame.catrobat \
    -f app_id=com.abinashgogoi.mygame \
    -f version_name=1.0.0 \
    -f version_code=1
  ```
