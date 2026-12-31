# Cricket 2027

A 3D cricket game for the browser, built with Three.js. The UI is plain HTML and CSS over the 3D view.

    npm install
    npm run dev      # play at the address it prints
    npm test         # physics, scoring and balance checks
    npm run build    # static site in dist/

Twelve teams, nine grounds with their own mowing patterns, four formats: 10, 20 and 50 overs, and five-day Tests with sessions, declarations, the follow-on, a new ball every 80 overs and a pitch that wears. The match is saved in the browser after every over, and Resume match appears on the menu. The pause menu can simulate an over, ten overs, a session or an innings.

What is built, what is checked and what remains: [PROJECT_STATUS.md](PROJECT_STATUS.md).

## Controls

| | Batting | Bowling |
|---|---|---|
| Arrows / WASD | Aim the shot | Move the target |
| Space | Ground shot | Start the run-up, then release |
| X | Lofted shot | Next delivery type |
| R | Try an extra run | |
| 1-4 / F | | Pick the ball / change the field |
| B | | Change the bowler, before the first ball of an over |
| C, M, P | Camera, sound, pause | Same |

## Where things are

- `src/sim.js`: ball physics, shots, fielding, computer players. Tune difficulty here.
- `src/match.js`: innings, match formats, Test rules, saving
- `src/quick.js`: simulated overs and how strongly the computer attacks
- `src/game.js`: match flow, animation timing, cameras
- `src/player.js`: player poses and animation; `src/rig.js`: model loading and kit shader; `src/skin.js`: faces and beards; `src/cloth.js`: folds and movement of the kit; `src/gear.js`: bat, pads, helmet, gloves
- `src/grounds.js`: the venues and mowing patterns; `src/stadium.js`, `src/crowd.js`: build them and the spectators
- `public/players/`: body, faces, textures and motion capture
- `public/ground/`: photographed skies, grass and clay detail
- `src/splash.js`, `src/splash-title.js`, `src/film.js`: the opening, with its 3D shot
- `src/post.js`: draws each frame, glow and final colours; `src/ambient.js`: cheap sky light for dull surfaces
- `src/favicon.js`: the spinning ball in the browser tab
- `src/ui.js`, `src/style.css`: menus, scoreboard, scorecards
- `src/teams.js`: teams, kits, deliveries: players, shirt numbers, kits and deliveries. Squads were taken from Wikipedia at the end of 2026 and will need updating

- `src/stadium.js` (`drawBoards`, `paintTurf`): sponsor boards and painted logos; images in `public/sponsor/`

## Credits

Player and team names belong to real people and boards. This is a fan project with no link to them; get permission before selling it. The faces are generic models, not likenesses.

Skies and pitch texture are made from [Poly Haven](https://polyhaven.com) assets (CC0); see `public/ground/CREDITS.md`.

Player bodies, faces and motion capture come from the [Microsoft Rocketbox avatar library](https://github.com/microsoft/Microsoft-Rocketbox), MIT licence, modified for this game. Keep `public/players/LICENSE-Rocketbox.md` with the files.

Pakistan and Bangladesh are marked `banned: true` in `src/teams.js`, a story device for now; remove the flag to make them playable again.
