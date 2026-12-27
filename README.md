# Soundings

A sonar stealth game for the TAF 1.6 development line (SDK commit `19802a0`). The trench is black. A ping shows you the rock and tells everything it reaches where you are.

```sh
npm ci
npm run dev        # browser preview with sound and the reading view
npm run build
npm start          # this terminal (add -- --audio for local speakers)
npm start -- --plain   # a full turn-based game in plain text
npm run serve      # telnet 127.0.0.1 2323, several boats in one trench
npm run serve -- 2323 --plain    # keyboard-only text over Telnet
npm run serve -- 2323 --reduced-motion --bytes-per-second=4800
npm run web        # rebuild web/index.html, the game with no server
npm test
```

## Playing

| Key | Action |
| --- | --- |
| Arrows or WASD | One push. Hard pushes into rock cost hull |
| Click or tap | Set a slow, quiet course |
| Space | Ping |
| F, B | Lamp, noisy buoy. Drag from the boat to aim a buoy |
| X, P, Esc | Stop, pause and review the dive log, menu |
| . | Wait, in Still water |

Press **P** or tap **Log / pause** to review the contacts your sonar has
already picked up and reread tapes collected on this dive. Left and right
turn the pages. **P**, Esc or **Resume** returns to the water. Time, air
and steering pause while you read, even on a 36×14 display. If the terminal
shrinks below 36×14, resize to continue.

Two tapes per stratum, five strata. Ride a bell up to bank the score or take a refit and go on. When something hunts you, go still.

## Where TAF does the work

| From | Used for |
| --- | --- |
| 1.3 pointer, drag | Courses and buoy aiming |
| 1.3 hub | Pings, wrecks and presence cross between callers. A lost boat listens to a live one through a spectator view |
| 1.3 settings, invocations | Best score, tapes heard, per caller |
| 1.4 components, focus, responsive containers | Every screen from 36x14 to 132x43 |
| 1.4 timelines, sprites, particles | Dives, dialogs, snow |
| 1.4 audio | Panned echoes, two TAF-Tracker projects. The red edge beats on the chase track's own kick |
| 1.4 semantics, plain sessions, locale | Playable as text, in English and Spanish |
| 1.5 surfaces, masks, blend modes, palettes, brushes | The sea: rock, lamp, sound and dread are four composited surfaces |
| 1.5 testing SDK | Captures on web, modern and ANSI, and a replayed dive |
| 1.6 session capabilities | Input hints, reduced motion and per-caller Telnet output budgets |

Not used: application intents, signed packages and fullscreen bitmaps. None of them had a job here.

`src/trench.js` and `src/game.js` have no TAF imports. Sound is a distance field through open water, and the same field draws the ring, lights the rock and gives creatures a slope to swim down.

`serve.mjs` hands out boat names. It has no login and listens on loopback. A board should pass its signed-in caller instead.

## License

[MIT](LICENSE)

## Client negotiation

Run `npm start -- --detect` or `npm run serve -- 2323 --detect` to opt in.
Default connections remain passive. Keyboard steering and buoy controls work
without a pointer. Help only suggests gestures the session supports. Plain sessions keep
turn mode and skip client detection even with `--detect`. The optional
`--bytes-per-second` setting gives TAF a positive byte budget per connection
for adapting frame rate. The page reads the browser’s reduced motion setting
on startup. Telnet’s `--reduced-motion` gives the same steady lights and
markers while the dive and sonar continue in real time. The sound control requires
an available service. Use `npm run web` after building to refresh the static page.
The SDK pin is a Git revision because the SDK package version still says 1.5.0-dev.1.

The SDK runs the game at the pinned 1.6 revision. The package commands
retain the 1.4.0 compatibility target because this SDK's package validator
accepts only 1.3.0 and 1.4.0. Use `npm test` to exercise the current runtime.
