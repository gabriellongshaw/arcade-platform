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
boardgame/ shared pieces of the two-player board games (see Board games below)
tools/     sync, rules, migrate-accounts, new-game  (stay here)
registry.json   every game, its API and what it reads from Firestore directly
seams.json      files each game has to provide
```

## How a game uses it

A game does not commit the platform. Every deploy runs `npm run build` in the game, which fetches this repo and copies the files in, so a new release reaches every game on its next deploy. The game's `platform.json` chooses the release: `"ref": "latest"` (default), `"1"` for the newest 1.x.y, or an exact tag such as `"v1.2.0"`. The copied files are listed in a generated block of the game's `.gitignore` and recorded, with a hash of each, in `platform.lock.json`; `npm test` in the game fails if one was edited locally. The only platform files a game commits are `scripts/platform.mjs` (the fetcher), `platform.json` and `vercel.json`.

```
npm run platform                        fetch the release platform.json asks for
npm run platform -- --from ../arcade-platform    use a local checkout while working on both
npm run platform -- --check             show what would change
npm run platform -- --untrack           one-off: remove copies git still tracks (then commit)
npm run build                           what a deploy runs: fetch, overwrite, check
```

`npm start` and `npm test` fetch the platform the first time, so a fresh clone works. If the platform repo is private, give the build a `PLATFORM_TOKEN` (a GitHub token that can read it).

**Releasing.** Every push to `main` runs the **Release** workflow here (`.github/workflows/release.yml`). It runs the tests, reads the conventional commits since the last tag (`feat` is a minor release, `fix` a patch, `!` or `[major]` a major one; `chore`, `docs`, `style`, `refactor`, `test`, `ci` and `[skip release]` do not release), creates the tag and a GitHub release with notes, and then calls **Redeploy games**, which runs the tests and every deploy hook in the `DEPLOY_HOOKS` secret (one URL per line; Vercel: Project Settings > Git > Deploy Hooks, one per game and one for the launcher). The version is the tag; `release.json` holds the name and repository. Pushing a tag by hand (`git tag v1.2.0 && git push --tags`) still runs Redeploy games on its own. Each game's own weekly test run also builds against the newest platform, so a release that would break a deploy is caught early. A deploy that fails its checks is not published, so the previous version stays live.

The launcher and the games use the same release script (`game-kit/release.mjs`), so all of them version the same way. Games also post an announcement; the platform and the launcher do not.

**Past tags and releases.** Run the Release workflow by hand (Actions, Release, Run workflow) with mode `history-dry-run` to list the tags it would create from the commit history (one per day of work, or one per commit with `group` = `commit`; versions start at `v0.1.0` and stay below `1.0.0`). Mode `history` creates those tags and then a release for each. Mode `backfill` creates releases for tags that have none, and `refresh` rewrites existing release notes. History only tags commits before the first existing tag.

**Profile and privacy** are edited only on the launcher's `/profile/` page. Games link there (`openAccount` in `assets/js/components/account.js`). After a save the launcher calls `republish` or `setPublicBoard` on each game's API so leaderboards follow.

**The launcher** is a plain site, not a game. Its `platform.json` has `"kind": "site"` and it fetches only what it shares with the games: the 404 page, the font, the button, account and animation styles, the motion helpers (`assets/js/core/motion.js`), the sign-in code and account menu (`assets/js/site/`, which animates and offers Profile and Sign out like the games' menu, and uses the same Firebase project and `assets/js/core/cloud.js` as the games, so one sign-in works across them) the blur code (`assets/js/core/graphics.js`, `assets/js/components/blur-setting.js`) and the release script (`tools/sync-site.mjs`). It does not run any game code.

**Linking the games and the launcher.** `CLOUD.arcade` in `assets/js/core/cloud.js` holds the launcher's name and address. The account menu in every game has a More games item, and any link marked `data-arcade` (the More games button on a game's home page) is pointed at it. They use `target="_top"` because the games run inside a wrapper frame.

The platform releases itself on every push to `main` (see Releasing). Games choose when to move.

## Board games (Othello, Connect Four)

Games with no economy, shop or API of their own do not need the whole platform. A repo that sets `"kind": "site"` and `"bundle": "boardgame"` in `platform.json` fetches a smaller set, with the same fetch-on-deploy, `.gitignore` block and `platform.lock.json` as the games, and keeps its own look (buttons, board, animations, variables).

```json
{ "kind": "site", "bundle": "boardgame", "id": "othello", "name": "Othello", "source": "https://github.com/gabriellongshaw/arcade-platform.git", "ref": "latest" }
```

It gets: the sign-in code and account menu (`assets/js/site/`, `core/cloud.js`, `core/motion.js`, `components/account.css`), so one Google sign-in works across the arcade; the modal, multiplayer, confetti, QR scanner, back button, theme, page transition, service-worker registration, version label and bot-difficulty page that both games used to copy; the font, 404 page and `browserconfig.xml`; the release, check and serve scripts (`scripts/platform/`). The platform's `animations.css` arrives as `assets/css/platform-animations.css`; link it before the game's own `animations.css` so the game's definitions win.

The game provides `release.json` (`id`, `name`, `repo`, `"versionFile": "version.json"`; the version label reads it too), `version.json`, `release-titles.json`, `manifest.json`, `service-worker.js`, `assets/js/core/icons.js` (`difficultyIcons`), its own pages and CSS, and defines `--accent-fill` and `--on-accent` for the account menu. Its online rooms keep their own Firebase project; only sign-in uses the shared one. `npm test` runs `scripts/platform/check.mjs`, which fails if a fetched file was edited, a page, script, manifest icon or service-worker entry points at a file that does not exist, or the release files are invalid.

## What a game must provide (the seams)

| File | Used for |
| --- | --- |
| `assets/js/game/config.js` | `GAME`: id, name, theme, copy, API URL, release repo, `firestore` flag, CSP extras, `ejected` list. Plain data: read by the browser, the server and these tools. |
| `assets/js/game/controls.js`, `sfx.js` | The game's actions, key and touch schemes, and sound effects. |
| `assets/js/components/look.js` | Draws a player's appearance for the shared profile page. |
| `assets/js/game/quests.js` | The game's quest pools, rewards and `runStats(run)`; the shared `core/quests.js` picks, rolls and claims from them. |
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
cd ../Dash && npm run platform -- --from ../arcade-platform && npm test
```

`npm test` here covers the tools. The shared tests in `tests/` run inside each game.