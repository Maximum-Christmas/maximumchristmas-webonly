---
name: release-game
description: Release the 2026 Maximum Christmas game (Silent Night) to production. Copies the game from maxxmas-2026, publishes it to maximumchristmas.com (GitHub Pages) and to the feedback copy at christmas.airshipgames.com (Cloudflare), then checks both. Use when Matt says "release", "ship it", "push to production", "sync the game" or "deploy the feedback site".
---

# Release the game

The 2026 game is built in `../maxxmas-2026`, which is staging. This repo is production. One release updates **two** production sites, and both must be updated every time:

| Site | Host | How it updates |
|---|---|---|
| `maximumchristmas.com` | GitHub Pages | Pushing to `main` |
| `christmas.airshipgames.com` (feedback copy) | Cloudflare Worker `maximum-christmas` | `npx wrangler deploy` |

If you skip the Cloudflare deploy, the feedback copy keeps running the old build, and players there give feedback on a game that no longer exists.

## Steps

1. **Check staging is ready.** In `../maxxmas-2026`, `git status` must be clean and pushed. Ask Matt which commit to release if it isn't obvious.
2. **Sync.** Run `./sync-2026.sh`. It copies `index.html`, `style.css`, `game.js`, `creatures.js`, `powers.js`, `gifts.js`, `aerodrome.js`, `sound.js`, `underglobe.js` and `levels.json`. When the game gains a new file, add it to the list in `sync-2026.sh` first.
3. **Review the diff.** `git diff --stat` should show only game files. Check that it doesn't undo a change made only on this site, such as the 2025 links or the song bar.
4. **Publish to GitHub Pages.** Commit as `Sync 2026 game: <what changed>` and push `main`. The site updates in about a minute.
5. **Publish the feedback copy.** Run `npx wrangler deploy`. If it says "Not logged in", ask Matt to run `! npx wrangler login`. You can't log in for him.
6. **Verify both sites.** Use a cache-busting query, because GitHub Pages caches for about 10 minutes.
   - `curl -s "https://maximumchristmas.com/game.js?x=$RANDOM"` shows the new code.
   - `curl -s "https://christmas.airshipgames.com/game.js?x=$RANDOM"` shows the same code.
   - Where you can, open both in a browser. maximumchristmas.com shows the **HELP BUILD THE GAME ↗** button in the top bar. `christmas.airshipgames.com/?aerodrome=open` opens the feedback panel.

## Don't

- Don't edit game files here. Fix them in `maxxmas-2026` and sync, or the next sync overwrites the fix.
- Don't add the Aerodrome loader to maximumchristmas.com. Aerodrome's sign-in only works on `*.airshipgames.com`, so the brand site only links out.
- Don't put `christmas.airshipgames.com` on GitHub Pages. Pages can serve only one custom domain per repo.
