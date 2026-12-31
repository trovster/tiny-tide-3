![Tiny Tide 3: Small boat, big pull. A red tug with tyres along its side tows an enormous cruise ship.](public/assets/img/og-image.jpg)

# Tiny Tide 3

> **Small boat, big pull.**

[![Play Tiny Tide 3](play-the-game.svg)](https://tiny-tide-3.games.trovster.com)
<br>
[Find out more](https://games.trovster.com/tiny-tide-3/)

A little red tug, and ships many times its size that need moving. When nobody needs a tow, somebody needs fishing out.

- **Throw a line.** Get close to either end of a ship, tow it to the yellow outline, and slow it down. The outline turns green when it's in the right place.
- **Lean on it.** You can push as well as pull. The tyres are there for that.
- **Nothing has any brakes.** A ship keeps going long after you stop pulling, and a hard landing costs somebody a container of rubber ducks.
- **Go gently.** Set off flat out with the line slack and it parts. Charge at people in the water and you'll swamp them.

There are five shifts, and finishing one opens the next.

| Shift | |
| --- | --- |
| Tug of Wharf | The Rolla Coaster needs a tow to Box Quay, in the morning |
| Turned Turtle | A boat has gone over, and the Box Populi is waiting outside |
| Cruise Control | The Buffet Royale comes in at sunset, and somebody is on a raft |
| Plank Goodness | A storm, a raft that's falling to bits, a tow and a boat upside down |
| Pier Pressure | One ship out, one ship in and a rescue between them, in the dark |

There's a star for finishing a shift, one for beating the time and one for not scratching a ship.

## Controls

| | Keyboard | Touch |
| --- | --- | --- |
| Steer | ← → or A D | Pads, bottom left (or a thumbstick, in the pause menu) |
| Ahead / astern | ↑ ↓ or W S | Pads, bottom right |
| Throw a line, or let it go | Space | Pad, bottom right |
| Horn | H | Tap the sea |
| Lamp | L | – |
| Reset | R | Button |
| Pause / mute | P or Escape / M | Buttons |

It plays on iPhones, iPads and desktops, and works offline once it has loaded.

## Development

Use Node 24 (`.nvmrc`).

```sh
npm ci
npm run dev          # http://localhost:5173/
npm test             # the harbour, towing, berthing and rescues, and the computer works every shift
npm run build        # type check and production build
node tests/play.mjs  # the computer works each shift and reports its time (add a number for one shift)
```

`?unlock` opens every shift, `?shift=3` starts one, and `?touch=1` shows the touch controls on a desktop.

Three.js, TypeScript and Vite; every model is built in code. The simulation draws nothing, so the tests can work whole shifts:

- `src/sea/` came from [Tiny Tide](https://github.com/trovster/tiny-tide): the swell and the wakes, the hulls, the ropes, the land, the light, the sounds and the controls.
- `src/game/Harbour.ts` has the islands, quays, buoys and moorings.
- `src/game/Shift.ts` has the ships, the berths, the shifts and the rules. This is where to add a shift.
- `src/game/Traffic.ts` has the boats that go round and round, and `Bot.ts` works the shifts for the tests and behind the title.
- `src/game/Ships.ts` and `World.ts` draw it all.

A push to `main` tests, builds and deploys the game to GitHub Pages. See `docs/artwork.md` to draw the icons, logo and social card again.

## Credits

[Barlow](https://github.com/jpt/barlow) (SIL Open Font License) and [Hugeicons](https://hugeicons.com) (MIT License).
