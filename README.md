# Archipelago Mail Run — 7 Islands, 6 Airports, 48 Rings, 12 Missions, 4 Aircraft, 5 Weathers

**Hook: rings are your fuel — every glowing ring you thread buys airtime, so the
fastest line between islands is also the riskiest.**

You are the archipelago's mail pilot. Take off from a grass strip, thread the
glowing mail rings strung between seven islands (each ring refills your tank),
fight crosswinds, rain squalls and a storm front, then grease the landing on a
lit runway before the clock runs out. Land anywhere to refuel; ditch in the sea
and the post gets wet.

## What's in the game (counted)

- **7 islands** — Ternwick, Kestrel Cay, volcanic Mount Sable (crater + smoke),
  Lantern Isle (rotating lighthouse beam), snowy Frostbite, desert Dunehaven,
  palm-fringed Palmrest — over a shaded heightfield with beaches, forests,
  snowcaps and an animated ocean.
- **6 airports** with centreline markings, threshold bars, blinking edge lights
  and name boards: TRN, KES, LAN, FRO, DUN, PAL (Sable has no strip — ash).
- **48 mail rings** on 8 routes of 6, tighter and higher on later routes;
  centre-threading pays a bonus and builds a combo multiplier up to ×8.
- **12 campaign missions** with briefs, pay, time limits and escalating weather,
  from "First Post" to the stormy "Archipelago Crown", plus a **free-flight mode**.
- **4 aircraft** to unlock (Puffin Mk I trainer, Albatross mailplane, Kestrel GT
  racer, Condor Heavy freighter), each with its own speed, climb, turn, tank and livery.
- **5 weather states** — Clear, Sea Breeze, Crosswind, Rain Squall, Storm Front —
  with wind drift, gusts that shove the airframe, rain streaks and fog.
- **300+ set-dressing props**: ~240 pines/palms, ~90 houses with lit windows,
  14 spinning wind turbines, 9 sailboats, 60 clouds, 1 lighthouse.
- **Full instrument panel**: lit speed/altitude/fuel gauges with needles,
  artificial horizon, compass tape with heading readout, throttle bar,
  vertical-speed readout, fuel bar, weather/wind widget and a live archipelago
  chart (minimap) with islands, airports, rings, destination flag and your arrow.
- **Real flight feel**: bank-to-turn, stall with nose-drop, throttle/drag/gravity
  speed model, ground shadow that sells altitude, gear that drops on approach,
  wingtip strobes, propeller blur, speed lines, WebAudio engine + chimes.
- **Autopilot (G)** that flies the ring queue and a stabilised approach — and a
  menu that plays over a live attract flight, never an empty screen.

## How to play

Serve the folder and open the game (no build step, no network):

```sh
node serve.ts            # then open http://localhost:8080
# or any static server pointed at game/
```

- **Menu:** ↑↓ choose mission · ←→ change aircraft · Enter fly · F free flight
- **Fly:** ↑↓ pitch · ←→ bank · W/S throttle · A/D rudder · drag mouse to steer
- **B** brake · **G** autopilot · **C** camera distance · **P** pause · **M** mute · **Esc** menu
- Take off with W, rotate gently, thread the gold ring, follow the chart, and
  land slow and shallow on the destination runway. Progress and unlocks persist
  in `localStorage`.

## Structure

- `game/index.html` — entry point (desktop Chrome, keyboard + mouse, offline)
- `game/src/world.js` — islands, airports, rings, missions, aircraft, weather, props, terrain
- `game/src/render.js` — software-3D chase renderer: terrain, ocean, runways,
  rings, props, aircraft, HUD, minimap (Canvas 2D, zero libraries)
- `game/src/main.js` — flight model, missions, fuel/ring loop, autopilot, audio, input
- `main.ts` — Node 22 hand-in program: copies `game/` + `screenshots/` to
  `/output` and writes the judge dossier with `vendor/makefun-game.ts`
- `screenshots/` — 4 real renders of the game (`?shot=1..4` stages each scene)

MIT licensed. Original idea, art, names and code; no commercial game copied.
