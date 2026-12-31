# Cricket 2027: project status

What is built, how well it has been checked, and what is left. Last updated 31 December 2026.

For how to run the game, the controls and a guide to the code, see [README.md](README.md).

## At a glance

| Area | State |
|---|---|
| Playable matches: 10, 20, 50 overs and Tests | Built |
| Twelve teams with real squads and shirt numbers | Built, two banned as a story device |
| Nine grounds | Built |
| Menus, scoreboard, scorecards, phone layout | Built |
| Opening sequence | Built |
| Realistic grounds, skies, faces and kit | Built |
| Realistic bat, pads and gloves | Basic version only |
| Speed | Smooth on the development PC, not tested elsewhere |
| Sound | Basic, made in code; nobody has judged it by ear |
| Story mode, tournaments, multiplayer | Not started |
| Published online for people to play | Not started |

---

## Part 1: what is built

### Matches

- Four formats: 10, 20 and 50 overs, and five-day Tests.
- You bat and bowl. Choose which to do first in the menu.
- Three difficulty levels: Club, Domestic and International.
- Batting: aim the shot, choose ground or lofted, and time it. Early or late contact changes the result. Eight strokes: straight drive, cover drive, on drive, cut, late cut, pull, leg glance and defensive.
- Ways to be out: bowled, caught, LBW and run out.
- Bowling: choose the delivery, aim it, then release in the green zone. Fast, medium and spin bowlers have four deliveries each.
- Field settings, and bowler changes before the first ball of an over.
- Wides, no-balls and extra runs.
- Bowlers cannot bowl two overs in a row or more than a fifth of a limited-overs innings.
- Test rules: sessions and days, declarations, the follow-on, draws, a new ball every 80 overs and a pitch that wears.
- The match is saved in the browser after every over and can be resumed from the menu.
- Simulate this over, ten overs, up to the next break (Tests) or the innings from the pause menu.

### Teams

| Team | Strength (0 to 1) | Notes |
|---|---|---|
| India | 1.00 | Howdy sponsor on the shirt |
| Australia | 1.00 | |
| South Africa | 0.97 | |
| England | 0.96 | |
| New Zealand | 0.95 | |
| Pakistan | 0.90 | Banned for now |
| Sri Lanka | 0.88 | |
| West Indies | 0.86 | |
| Afghanistan | 0.85 | |
| Nepal | 0.68 | Same eleven in every format |
| UAE | 0.66 | Same eleven in every format |
| Bangladesh | 0.45 | Banned for now; weakest side on purpose |

- Each team has an eleven for limited overs and one for Tests, with real names and shirt numbers.
- Squads came from Wikipedia at the end of 2026. Some of Afghanistan's numbers are from an older list dated January 2025.
- Nepal and the UAE do not play Tests in real life. The game lets them.
- **The ban:** choosing Pakistan or Bangladesh shows "ICC banned Pakistan" or "ICC banned Bangladesh" and the match cannot start. It is fiction, to be extended as a story and then lifted. To lift it, remove `banned: true` in `src/teams.js`.

### Grounds

| Ground | Mowing pattern | Surroundings |
|---|---|---|
| Mumbai | Checks | City |
| Melbourne | Stripes | City |
| London | Diamonds | Trees |
| Lahore | Rings and rays | Trees |
| Cape Town | Diagonal | Flat-topped mountain, grass bank |
| Wellington | Rings | Hills, grass bank |
| Bridgetown | Waves | Palms, grass bank |
| Colombo | Sunburst | Palms |
| Dhaka | Chevron | City |

- Inspired by the cities, not copies of real stadiums.
- Tests are played in daylight, other formats in the evening under floodlights.
- About 12,000 spectators in a full stadium, who clap, wave and jump.

### Graphics

- **Skies and pitch:** made from photographs. Grass with visible blades close up.
- **Light and colour:** sun matched to the sky, soft glow round lights, and a television-style finish.
- **Players:** motion-captured running and idling, with batting, bowling, catching, throwing and diving animated in code.
- **Faces:** pores, sweat, wet eyes, five beard styles in use, and a slightly different head shape and skin tone for every player.
- **Kit:** folds that follow the body, loose cloth that moves when running, names and numbers, buttoned Test whites.
- **Kohli's arm tattoos:** an original design.
- **Bat, pads, gloves, helmet, caps:** modelled in code.

### Menus and match screen

- Match setup with a picker showing all twelve kits, and a view of each eleven.
- Live scoreboard with rolling scores, and FOUR, SIX and OUT graphics.
- Banners for 50, 100 and five wickets.
- Scorecards with top batter, best bowler and a wagon wheel; result screen in the winner's colours.
- Pause menu, bowling panel, field map and three cameras.
- Layouts for desktop and for phones in both directions, with touch controls.
- Keyboard use, visible focus, spoken scores for screen readers and reduced motion.

### Opening and branding

- Opening of about nine seconds: the Howdy logo "presents", its smile becomes the seam of a ball, the stadium opens, a batter hits the ball into the camera and the 3D title lands. Any key or click skips it.
- Spinning red ball in the browser tab.
- Sponsors: TURBOBREAK and HOWDY-APP.STREAM on the boundary boards, the Howdy logo painted behind each set of stumps with the web address below it at the keeper's end, and the Howdy logo on India's shirts.

### Speed

Measured on the development PC (AMD Radeon Vega 8 graphics) at 1366 x 768.

| | Before the speed work | Now |
|---|---|---|
| Time to draw one frame, batting view, High | 30.6 ms | 15.9 ms |
| 20 seconds of real play, High | Not measured | About 63 frames a second |
| 20 seconds of real play, Fast | Not measured | About 75 frames a second |

If a machine is slow the game softens the picture automatically, then sharpens it again when it can.

---

## Part 2: what has been checked, and what has not

**Checked**

- 13 automated tests: ball physics, shots, scoring, bowling limits, Test rules, saving, believable scores, Bangladesh being weakest, and the bans.
- The production build.
- Matches played automatically by a script in all four formats, without errors.
- Pictures of the opening, all grounds, faces, kit and menus.

**Not checked**

- [ ] A full match played by a person. Timing, difficulty and feel need a player's judgement.
- [ ] Sound, by ear.
- [ ] Shirt and trouser movement at full speed.
- [ ] A real phone or tablet. Phone layouts were only checked at phone sizes on a PC.
- [ ] Browsers other than Chrome and its relatives.
- [ ] Speed on other computers and larger screens.

---

## Part 3: known problems

- [ ] High graphics sometimes pauses for about a tenth of a second. The cause has not been found.
- [ ] Only six basic heads, so some players look related.
- [ ] Faces are not likenesses, and beards are not matched to the real players.
- [ ] Faces do not blink or show emotion.
- [ ] Run-outs were frequent in the automatic matches. The script runs recklessly, so check this with a real player before changing anything.
- [ ] Squads will go out of date and must be edited by hand in `src/teams.js`.

---

## Part 4: what remains

Order suggested by how much a player would notice. Nothing here has been started unless it says so.

### 1. Next

- [ ] Play several full matches and tune timing, difficulty and scoring.
- [ ] Find and remove the short pause on High.
- [ ] Realistic bat, pads and gloves: wood grain, worn leather, stitching.
- [ ] Test on real phones and other browsers, then fix what is found.

### 2. Looks and movement

- [ ] More head models, blinking and expressions.
- [ ] More batting strokes, bowling actions and celebrations.
- [ ] Slow-motion replays of boundaries and wickets.
- [ ] Better trees and buildings around the grounds.
- [ ] Weather: cloud, rain and changing light during a Test day.

### 3. Sound

- [ ] Recorded bat, ball and crowd sounds.
- [ ] Spoken commentary.
- [ ] Menu music.

### 4. Cricket features

- [ ] Stumpings, and hit wicket.
- [ ] A free hit after a no-ball in limited-overs matches.
- [ ] A toss.
- [ ] Umpire reviews (DRS).
- [ ] Super over after a tie.
- [ ] Rain delays and revised targets.
- [ ] Choosing your own eleven and batting order.
- [ ] Setting your own field, one fielder at a time.
- [ ] Practice nets and a playable tutorial.

### 5. Bigger modes

- [ ] Story mode, including the story of the banned teams and how the ban ends.
- [ ] Tournaments, series and league tables.
- [ ] Career and player records.
- [ ] Two players on one computer.
- [ ] Online multiplayer. This needs a server.
- [ ] Women's teams and domestic leagues.

### 6. Release

- [ ] Put the game online so people can play it from a link.
- [ ] Game controller support.
- [ ] Faster first load.
- [ ] Settings for volume and controls.
- [ ] **Permission before selling it.** Player and team names belong to real people and boards. This is a fan project with no link to them.
- [ ] Choose a licence for this repository's own code.

---

## Credits for outside material

- Player bodies, faces and motion capture: [Microsoft Rocketbox](https://github.com/microsoft/Microsoft-Rocketbox), MIT licence.
- Sky and pitch photographs: [Poly Haven](https://polyhaven.com), CC0. Details in [public/ground/CREDITS.md](public/ground/CREDITS.md).
- 3D engine: [Three.js](https://threejs.org), MIT licence.
