# Route app (Phase 1)

A phone app for a pest control route, built by Squanch Cave Studios.

- Today's stops, worked out from the date (route-week-day, 5th weekday = catch-up day)
- On-my-way / running-late texts, call and map buttons
- Done screen with ticket photo (location data stripped), status code, areas, product, notes
- NS with reason, auto-moved to the next workday (or a picked day, catch-up day, or not at all)
- Customer history with ticket photos
- "Send day to office": PDF route sheet + Excel copy for the end-of-day email
- Export to a .zip of folders: `Pest Control/Customers/...` and `Pest Control/Daily/...`
- Everything stored on the phone only, encrypted (AES-256) with a key made from your PIN; auto-locks after 5 minutes

## Files

| File | What it is |
|---|---|
| `index.html` | The whole app |
| `sw.js` | Lets it open with no signal (caches the app's own files only) |
| `manifest.webmanifest`, `icon-*.png` | Home-screen name and icon |

No customer data is in these files. Your route gets loaded on the phone from your Excel file (Settings → Import route file).

## Put it online with GitHub Pages

1. Create a new repository on GitHub, for example `route-app`. Public is fine, since there's no customer data in it.
2. Upload these files to it (Add file → Upload files).
3. Settings → Pages → Source: "Deploy from a branch", branch `main`, folder `/ (root)`. Save.
4. After a minute it's live at `https://YOUR-USERNAME.github.io/route-app/`.

## Put it on the iPhone

1. Open that link in **Safari**.
2. Share → **Add to Home Screen**.
3. Open it from the home screen, set your PIN, then Settings → Import route file and pick `Route sheets.xlsx` (from Files, iCloud Drive, or wherever you saved it).
