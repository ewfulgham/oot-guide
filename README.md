# OoT Remake 100% Tracker

A phone-friendly, offline 100% checklist and walkthrough for **The Legend of Zelda: Ocarina of Time — Nintendo Switch 2 remake (Nov 5 2026)**. Plain HTML/CSS/JS, no build step.

## Files (keep them all in one folder)

| File | What it is |
|---|---|
| `index.html` | The page |
| `styles.css` | Look & feel (Hyrule gold & green, dark by default) |
| `app.js` | Checkboxes, progress, filters, search, backup |
| `data.json` | **All guide data** (edit this to fix or add entries) |
| `sw.js` | Service worker: makes it work offline |
| `manifest.webmanifest` + `*.png` | Home Screen app name and icons |

> Opening `index.html` by double-clicking won't work: browsers block `data.json` from local files. Host it (below).

## Put it online for free: GitHub Pages (works from an iPhone)

1. **Get the files onto your phone.** Save `oot-guide.zip` to the Files app, then tap it once to unzip. You'll get an `oot-guide` folder.
2. **Make a GitHub account.** In Safari go to **github.com** → **Sign up** (free). Verify your email.
3. **Create a repository.** Tap your profile picture (top right) → **Your repositories** → **New**.
   - Repository name: `oot-guide`
   - Choose **Public** (Pages is free for public repos)
   - Tick **Add a README file**
   - Tap **Create repository**
4. **Upload the files.** In the new repo tap **Add file** → **Upload files** → **choose your files**. In the picker open the `oot-guide` folder, tap **Select**, select **every file**, then tap **Open**. Wait for them to upload, scroll down, tap **Commit changes**.
5. **Turn on Pages.** Tap **Settings** (if you can't see it, swipe the tab row or tap **⋯**) → **Pages** (left menu, under "Code and automation"). Under **Build and deployment** set **Source: Deploy from a branch**, **Branch: main**, folder **/ (root)** → **Save**.
6. **Wait 1–2 minutes**, then refresh the Pages screen. It shows your link: `https://YOUR-USERNAME.github.io/oot-guide/`.

### Add it to your iPhone Home Screen
1. Open your link in **Safari** (it has to be Safari).
2. Tap **Share** (square with an up arrow) → scroll down → **Add to Home Screen** → **Add**.
3. Open it from the Home Screen once while online. After that it works offline.

## Alternative: Netlify Drop (easiest from a computer)
1. Unzip the folder on your computer.
2. Go to **app.netlify.com/drop** and drag the whole `oot-guide` folder onto the page.
3. You get a link right away. Make a free account when it asks, or the site expires after an hour.
4. Then do the Safari **Add to Home Screen** steps above on your phone.

## Your progress
- Saved on your phone (localStorage) in this browser/Home Screen app only.
- **Info → Export file** saves a backup `.json`; **Import file** restores it. If downloads misbehave in Home Screen mode, use **Copy / paste backup** and keep the text in Notes.
- The Home Screen app and Safari keep **separate** progress on iPhone. Pick one, or move progress across with Export/Import.

## Updating the guide later
1. Edit `data.json` (or any file) and upload the new version to the repo (Add file → Upload files, same names overwrite).
2. In `sw.js`, change `var CACHE = 'oot100-v1'` to `'oot100-v2'` (any new name) so phones download the update.
3. Open the app twice (the first launch fetches the update, the second shows it).

## Data notes
- Each entry has `status` (`verified` = confirmed by 2+ sources, `unverified` = one source), optional `conflict` (where sources disagree) and `src` (source keys, listed under `sources`).
- **Info → Unverified** and **Where sources disagree** inside the app list them all.
- No N64/3DS locations were used to fill gaps.

Unofficial fan project; not affiliated with Nintendo.
