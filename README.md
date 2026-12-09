# Arcade platform

Everything the games share, in one repository: accounts, friends, polls, announcements, settings, the account menu, controls and sound engines, styling, the service worker, the Firebase loader and the server runtime. Each game is its own repository; this one is not a game and does not run on its own.

```
assets/    shared browser code and CSS         -> copied into games as assets/
server/    server runtime, accounts, social, polls  -> copied into games as server/
pages/     page templates (settings, friends, privacy, ...)  -> rendered into each game
partials/  shared page fragments
tests/     shared tests (people layer, announcements, release tooling)  -> copied into games as tests/
game-kit/  check, sw, serve, release tools  -> copied into games as scripts/platform/
seeds/     starting files a game then owns (package.json, workflows, ...)
tools/     sync, rules, migrate-accounts, new-game  (stay here)
registry.json   every game, its API and what it reads from Firestore directly
seams.json      files each game has to provide
```

## How a game uses it

`npm run platform` in a game repo fetches this repo at the version pinned in the game's `platform.lock.json` and copies the files in. The copy is committed to the game, so a game always builds from its own history and nothing is fetched at deploy time. The lock records the version, commit and a hash of every copied file, and `npm test` in the game fails if one was edited locally.

```
npm run platform                        re-sync the pinned version
npm run platform -- --latest            move to the newest release (tag vX.Y.Z)
npm run platform -- --ref v1.2.0        move to a specific version
npm run platform -- --from ../arcade-platform    use a local checkout while working on both
npm run platform -- --check             show what would change
```

Each game also has a weekly **Update platform** workflow that opens a pull request when there is a new release. Nothing changes until it is merged.

To release the platform, tag it (`git tag v1.1.0 && git push --tags`). Games choose when to move.

## What a game must provide (the seams)

| File | Used for |
| --- | --- |
| `assets/js/game/config.js` | `GAME`: id, name, theme, copy, API URL, release repo, `firestore` flag, CSP extras, `ejected` list. Plain data: read by the browser, the server and these tools. |
| `assets/js/game/controls.js`, `sfx.js` | The game's actions, key and touch schemes, and sound effects. |
| `assets/js/components/look.js` | Draws a player's appearance for the shared profile page. |
| `assets/js/core/profile.js`, `cosmetics.js`, `music.js` | The game's save/sync store, item catalogue and soundtrack. |
| `assets/css/variables.css`, `components/{board,hud,shop}.css` | The game's colours and its own components. |
| `assets/css/game.css` (optional) | Extra rules, loaded after the platform's on every page. |
| `index.html`, `play/`, `shop/`, ... | The game's pages. The CSP and `game.css` link are kept current by the sync. |
| `api/game.js` | The game's server actions, built on `server/runtime.js`. |

`npm run platform` lists anything missing.

## One account, many games

All games use **one Firebase project** (set in `assets/js/core/cloud.js`) and the default Firebase app, so on the same site a player signs in once and stays signed in.

| Collection | Holds | Shared |
| --- | --- | --- |
| `accounts/{uid}` | username, display name, photo, privacy, searchable | all games |
| `usernames/{name}` | who owns a username (unique across the arcade) | all games |
| `friends/{uid}/entries/{id}` | friends, requests, blocks | all games |
| `{game}Profiles/{uid}` | coins, items, quests, stats | one game |
| `{game}Board`, `{game}Weeks`, `{game}Gifts`, `{game}Polls`, `{game}Announcements` | scores, gifts, polls, news | one game |

`server/people.js` splits a game's profile into account and game parts, and puts them back together on read, so game code still sees one profile. Where the account has no value yet it falls back to what an older version of the game stored in `{game}Profiles`, so existing players keep their username until they are migrated.

Two things to know:

- **Shared sign-in needs the same origin.** The browser keeps the session per site. Games under `www.example.com/projects/Dash/` and `/Flit/` share it; games on separate domains (`dash.vercel.app`, `flit.vercel.app`) each ask once. The account, username and friends are shared either way.
- Each game has **its own API** (its own Vercel project) running this same server runtime. Every API needs the shared project's `FIREBASE_SERVICE_ACCOUNT`.

### Migrating an existing game

Before deploying a game API that uses the shared accounts, copy its old usernames, friends and identity across (add-only, safe to repeat):

```
FIREBASE_SERVICE_ACCOUNT='{...}' node tools/migrate-accounts.mjs --game=dash          # dry run
FIREBASE_SERVICE_ACCOUNT='{...}' node tools/migrate-accounts.mjs --game=dash --write
```

Do it oldest game first. Username clashes between games are reported and left for the second player to resolve by picking a new name.

### Firestore rules

`npm run rules` prints rules for the whole project from `registry.json`: default deny, shared collections closed, and only the leaderboards and own-profile equip that a game lists. **Diff it against the rules currently in the Firebase console before publishing**; the console is the source of truth for what the live game depends on today.

## Taking over a shared file

Add its path to `ejected` in the game's `config.js`. The sync then leaves it alone and it is the game's to maintain. Prefer a seam or `game.css` when you can; an ejected file stops receiving fixes.

## Adding a game

```
node tools/new-game.mjs orbit "Orbit" --from ../flit --launcher ../arcade-launcher
```

copies a reference game's own files, renames them, syncs the platform in, adds the game to `registry.json` and to the launcher. Replace the gameplay, items and art; deploy its API as its own Vercel project and put the address in `apiUrl`. Run `npm run rules` if it reads Firestore directly.

## Working on the platform

Platform files import game files (`../game/config.js`, `../core/cosmetics.js`), so they only run inside a game. Develop with a game checked out beside this repo:

```
cd ../dash && npm run platform -- --from ../arcade-platform && npm test
```

`npm test` here covers the tools. The shared tests in `tests/` run inside each game.