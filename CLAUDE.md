# Claude Code orientation — maximumchristmas.com (production)

This repo is the **live Maximum Christmas website**, served by GitHub Pages at `maximumchristmas.com` (see `CNAME`).

- **The home page is the 2026 game, Silent Night.** It's built in `../maxxmas-2026` (staging) and copied here with `./sync-2026.sh`. Don't edit the game files here.
- **`/2025/` is last year's site:** the real and fake product leaderboards. Its data comes from `npm run fetch-data` (`scripts/fetch-data.js`).

## Feedback (Aerodrome)

Players give feedback through **Aerodrome**, the Airship Games feedback panel. Aerodrome's code lives in `../AerodromeFeedback`; the game's ID there is `maximum-christmas`.

| Address | Role |
|---|---|
| `maximumchristmas.com` | Production game. Shows a **HELP BUILD THE GAME ↗** button that opens the feedback copy in a new tab. It never loads the panel itself. |
| `christmas.airshipgames.com` | The same site with the feedback panel. Served by the Cloudflare Worker `maximum-christmas` (`wrangler.jsonc`, `.assetsignore`). |
| `christmas-staging.airshipgames.com` | Staging: the maxxmas-2026 Cloudflare project, with the *staging* Aerodrome panel. |

- **Why it's split this way:** Aerodrome's Google sign-in only works on `*.airshipgames.com` addresses, and GitHub Pages can't serve a second domain.
- `aerodrome.js` decides by hostname whether to load the panel or show the button.
- The Feedback button hides while Santa is inside the globe, because the game has no pause.
- Saved progress doesn't carry between the two domains.
- **Admin:** turn the game on or off, set invite-only, and read feedback at https://aerodrome.airshipgames.com/editor.

## Releasing

Use the **release-game** skill (`.claude/skills/release-game/SKILL.md`). Every release updates both GitHub Pages and the Cloudflare feedback copy.
