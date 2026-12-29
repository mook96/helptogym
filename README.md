# HelpToGym

See any lift done right in 3D, compare it with the common mistakes, and build a workout plan to share, print or save as a PDF.

    npm install        # once
    npm run dev        # http://localhost:5174

`site/` is the website (static files, no server code). It uses the same look as KnowToEat.

## Publishing

Cloudflare Worker `helptogym`, on the free plan.

- `npm run deploy` rebuilds, checks and publishes the site
- `npm run deploy:www` publishes the www forwarding, only needed once or if `worker/www.mjs` changes
- `npx wrangler@4 login` if the tool says you are signed out

## Changing things

| What | Where | Then |
|---|---|---|
| How-to steps for a group of lifts | `data/howto.mjs` | `npm run build` |
| How-to steps for one exact lift | `data/specific.mjs` | `npm run build` |
| About page | `site/about.js` | `npm run build` |
| Corrections for mistakes | `data/fixes.mjs` | `npm run build` |
| Ready-made workouts | `data/workouts.mjs` | `npm run build` |
| Goal and sport tags, set and rep suggestions | rules in `scripts/build.mjs` | `npm run build` |
| Look and behavior | `site/style.css`, `site/app.js` | reload |
| Page titles and header | `site/index.html` | `npm run build` |

The build stops if an exercise has no steps, picture or correction.

**Never reorder or delete lines in `data/ids.json`.** Shared plan links store those numbers.

## How plans work

Plans are saved in the visitor's browser (`localStorage`). A share link holds the whole plan after the `#`, which browsers don't send to the server, so there is no database. A changed plan needs a new link.

## Updating the 3D exercises

Files in `site/3d` and `data/catalog.json` come from TalktoFit 3D Exercises 2.2.4 (commit 61230a8). To update, copy its `data` folder over `site/3d` (move `catalog.json` to `data/`)
and its `web/src/player` over `player/`, then run `npm run player`, `npm run thumbs` (needs Chrome) and `npm run build`.

## Sources

| Source | Used for | License |
|---|---|---|
| [TalktoFit 3D Exercises](https://github.com/cihataykas/talktofit-3d-exercises) | 3D player, movements, bodies, muscles, mistakes | MIT |
| [gym3d](https://github.com/devteamdrew/gym3d) | Machines (inside TalktoFit) | MIT |
| [MoveKit](https://github.com/movekit-dev/exercise-database) | Equipment, level, other names | CC BY 4.0, credit must stay on the About page. Its videos and pictures are not free for live sites, so none are used |
| [Movement Lab](https://github.com/alex-chan/movement-lab) | Not used | No overall license, and its body models are share-alike |

The how-to steps, corrections, workouts and tags were written for this site and have not been reviewed by a coach.
