# 💩 Poop Diary

Our very own poop + daily diary tracker. A tiny installable web app (PWA): no build step, no server, no accounts.

## Privacy
Everything you log stays **on your device** (browser `localStorage`). Nothing is sent anywhere and no personal data lives in this repo. Use **More → Export backup** now and then to keep a copy.

## What it tracks
- When, size, Bristol shape, color, smell, effort, bowl fill, pieces, throne time, where
- Bonus details: gas, clean wipe, more in the chute, tears, stress poop, volcano butt, booze poop, double poop day
- Weigh-ins: before/after (the app shows the delta) or just the drop weight
- Diary notes, plus 💉 shot days and dose
- Stats: frequency, gaps between drops, lifetime pounds dropped, biggest-drop leaderboard, weight trend, and more

## Importing the old Notes log
More → *Import from iPhone Notes*: paste the whole note, preview, import. Lines starting with a date like `Monday 6/15` begin an entry; fields are guessed from the text and the full original text is kept in the entry's notes, so you can fix anything by editing.

## Install on iPhone
Open the site in Safari → Share → **Add to Home Screen**.

## Develop
It's static files. Run any static server, e.g. `python3 -m http.server`, and open http://localhost:8000.
