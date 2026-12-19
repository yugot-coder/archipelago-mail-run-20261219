// Archipelago Mail Run — world data: 7 islands, 6 airports, 48 rings, 12 missions,
// 4 aircraft, 5 weather states, 3 modes. Everything is generated from fixed seeds so
// every player (and every screenshot) sees the same archipelago, fully offline.

export const WORLD = { size: 24000, seaLevel: 0 };

function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

// x, z in metres (north = -z). peak = summit height, radius = coastline radius.
export const ISLANDS = [
  { name: "Ternwick",    x: 0,     z: 0,     radius: 2600, peak: 420,  hue: "green",  seed: 11 },
  { name: "Kestrel Cay", x: 5200,  z: -3400, radius: 1900, peak: 300,  hue: "green",  seed: 23 },
  { name: "Mount Sable", x: -5600, z: -4200, radius: 2300, peak: 1150, hue: "volcano",seed: 37 },
  { name: "Lantern Isle",x: 6800,  z: 3600,  radius: 2100, peak: 360,  hue: "green",  seed: 41 },
  { name: "Frostbite",   x: -6400, z: 4200,  radius: 2000, peak: 780,  hue: "snow",   seed: 53 },
  { name: "Dunehaven",   x: 900,   z: -8200, radius: 2200, peak: 240,  hue: "desert", seed: 67 },
  { name: "Palmrest",    x: -800,  z: 8400,  radius: 2400, peak: 280,  hue: "palm",   seed: 71 },
];

// One airport per island except Mount Sable (its strip was buried by ash — mission 9 explains).
// heading = runway direction in radians (0 = north). length in metres.
export const AIRPORTS = [
  { code: "TRN", name: "Ternwick Field",   island: 0, dx: 500,  dz: 700,  heading: 0.35,        length: 1500 },
  { code: "KES", name: "Kestrel Strip",    island: 1, dx: -300, dz: 500,  heading: -0.5,        length: 1200 },
  { code: "LAN", name: "Lantern Harbour",  island: 3, dx: -600, dz: -400, heading: 1.1,         length: 1350 },
  { code: "FRO", name: "Frostbite Iceway", island: 4, dx: 400,  dz: 600,  heading: 0.1,         length: 1600 },
  { code: "DUN", name: "Dunehaven Drome",  island: 5, dx: -500, dz: 300,  heading: Math.PI / 2, length: 1400 },
  { code: "PAL", name: "Palmrest Lagoon",  island: 6, dx: 600,  dz: -500, heading: -1.2,        length: 1300 },
].map(a => ({ ...a, x: ISLANDS[a.island].x + a.dx, z: ISLANDS[a.island].z + a.dz }));

export function terrainHeight(x, z) {
  let h = -60; // sea floor
  for (const isl of ISLANDS) {
    const dx = x - isl.x, dz = z - isl.z;
    const d = Math.hypot(dx, dz);
    if (d > isl.radius * 1.35) continue;
    const t = Math.max(0, 1 - d / isl.radius);
    // Smooth cone + seeded ridges so coastlines and slopes look hand-shaped, not circular.
    const ridge = 0.72 + 0.28 * Math.sin(Math.atan2(dz, dx) * 5 + isl.seed) *
                        Math.sin(d / 430 + isl.seed * 2.1);
    let v = Math.pow(t, 1.55) * isl.peak * ridge - 14;
    if (isl.hue === "volcano") { // crater bowl at the summit
      const crater = Math.max(0, 1 - d / 520);
      v -= crater * crater * 300;
    }
    if (v > h) h = v;
  }
  // Flatten a pad under every runway so landings are fair.
  for (const ap of AIRPORTS) {
    const dx = x - ap.x, dz = z - ap.z;
    const along = dx * Math.sin(ap.heading) - dz * Math.cos(ap.heading);
    const across = dx * Math.cos(ap.heading) + dz * Math.sin(ap.heading);
    if (Math.abs(along) < ap.length * 0.62 && Math.abs(across) < 190) {
      const k = Math.max(Math.abs(along) / (ap.length * 0.62), Math.abs(across) / 190);
      const pad = 26;
      h = h * Math.min(1, Math.max(0, (k - 0.55) / 0.45)) + pad * (1 - Math.min(1, Math.max(0, (k - 0.55) / 0.45)));
    }
  }
  return h;
}

// 48 mail rings: 8 hand-placed routes of 6, arcing between islands at varied heights.
// Threading a ring is the fuel mechanic — each ring buys airtime (see main.js).
const ROUTES = [
  [[0,0],[1,-1],[2,-1],[3,-2],[4,-2],[5,-2]],       // Ternwick -> Kestrel (grid steps x 1300)
  [[0,0],[-1,-1],[-2,-2],[-3,-2],[-4,-3],[-4,-3]],
  [[1,-1],[2,0],[3,1],[4,2],[5,3],[5,3]],
  [[0,0],[0,-2],[0,-4],[1,-6],[1,-6],[1,-6]],
  [[0,0],[-1,2],[-2,3],[-4,3],[-5,3],[-5,3]],
  [[0,0],[0,2],[0,4],[-1,6],[-1,6],[-1,6]],
  [[4,2],[2,4],[0,6],[-1,6],[-1,6],[-1,6]],
  [[-5,3],[-3,0],[-2,-2],[-4,-3],[-4,-3],[-4,-3]],
];
export const RINGS = [];
{
  const rand = rng(20261219);
  const anchors = [
    [1400,-900, 2600,-1800, 3900,-2600, 4700,-3100, 5200,-3400, 4900,-2900],
    [-1400,-1100, -2800,-2200, -4200,-3200, -5100,-3900, -5600,-4200, -5000,-3500],
    [6200,-1800, 6800,-200, 7000,1400, 6900,2800, 6800,3600, 6200,3100],
    [300,-1800, 500,-3600, 700,-5400, 900,-7000, 900,-8200, 400,-7600],
    [-1600,1200, -3200,2400, -4800,3400, -5900,3900, -6400,4200, -5800,3600],
    [-200,1900, -400,3800, -600,5700, -800,7300, -800,8400, -200,7800],
    [5200,4300, 3400,5800, 1400,7200, -200,8000, -800,8400, -1400,7700],
    [-5200,2600, -3800,600, -2600,-1600, -4200,-3200, -5600,-4200, -4900,-3400],
  ];
  anchors.forEach((route, r) => {
    for (let i = 0; i < 6; i++) {
      const x = route[i * 2], z = route[i * 2 + 1];
      const ground = Math.max(0, terrainHeight(x, z));
      RINGS.push({
        id: r * 6 + i, route: r, x, z,
        y: ground + 260 + rand() * 420 + (i === 2 ? 260 : 0), // mid-route rings climb
        radius: 95 - (r % 3) * 12,                               // later routes get tighter
        taken: false,
      });
    }
  });
}

export const AIRCRAFT = [
  { name: "Puffin Mk I",   role: "Trainer",   topSpeed: 62,  climb: 9,  turn: 0.55, fuel: 100, color: "#e8542f", accent: "#fff3e0", unlock: 0 },
  { name: "Albatross",     role: "Mailplane", topSpeed: 82,  climb: 12, turn: 0.62, fuel: 130, color: "#1f7a8c", accent: "#e0fbfc", unlock: 3 },
  { name: "Kestrel GT",    role: "Racer",     topSpeed: 112, climb: 17, turn: 0.85, fuel: 85,  color: "#f2b705", accent: "#22223b", unlock: 7 },
  { name: "Condor Heavy",  role: "Freighter", topSpeed: 74,  climb: 8,  turn: 0.42, fuel: 200, color: "#5a4fcf", accent: "#f1fa8c", unlock: 10 },
];

export const WEATHERS = [
  { name: "Clear Skies", wind: 2,  gust: 0.4, rain: 0,    fog: 0.0,  sky: ["#3a9bdc", "#bfe8ff"], sun: 1.0 },
  { name: "Sea Breeze",  wind: 7,  gust: 1.5, rain: 0,    fog: 0.08, sky: ["#4aa3d8", "#d6f0ff"], sun: 0.95 },
  { name: "Crosswind",   wind: 13, gust: 3.5, rain: 0.15, fog: 0.15, sky: ["#5b8fb9", "#cfdde8"], sun: 0.8 },
  { name: "Rain Squall", wind: 11, gust: 5,   rain: 0.75, fog: 0.35, sky: ["#47617a", "#9db4c6"], sun: 0.55 },
  { name: "Storm Front", wind: 19, gust: 9,   rain: 1,    fog: 0.5,  sky: ["#2e3d52", "#7d93ab"], sun: 0.4 },
];

// 12 campaign missions: from = airport index, to = airport index (-1 = crater drop),
// route = ring route to thread, rings = how many of that route are required.
export const MISSIONS = [
  { title: "First Post",        from: 0, to: 1, route: 0, rings: 3, weather: 0, time: 300, pay: 120, brief: "Carry the morning post Ternwick to Kestrel. Thread 3 rings — rings are fuel." },
  { title: "Ashes Over Sable",  from: 0, to: 1, route: 1, rings: 4, weather: 1, time: 360, pay: 180, brief: "Skirt Mount Sable's crater, then drop into Kestrel before the breeze builds." },
  { title: "Lantern Light",     from: 1, to: 2, route: 2, rings: 4, weather: 0, time: 330, pay: 200, brief: "Evening mail to Lantern Harbour. The lighthouse marks your final approach." },
  { title: "Desert Express",    from: 0, to: 4, route: 3, rings: 5, weather: 1, time: 390, pay: 260, brief: "North to Dunehaven. Heat shimmer, long legs, no shortcuts over the dunes." },
  { title: "Frostbite Run",     from: 0, to: 3, route: 4, rings: 5, weather: 2, time: 400, pay: 320, brief: "Crosswinds on the iceway. Crab into the wind and land gentle on the ice." },
  { title: "Palmrest Postcard", from: 0, to: 5, route: 5, rings: 4, weather: 0, time: 360, pay: 280, brief: "South over open sea to Palmrest Lagoon. Watch the fuel gauge, trust the rings." },
  { title: "Squall Line",       from: 2, to: 5, route: 6, rings: 6, weather: 3, time: 420, pay: 450, brief: "A rain squall sits on the Lantern–Palmrest line. Thread all 6 rings in the wet." },
  { title: "Volcano Mail Drop", from: 1, to: -1, route: 7, rings: 5, weather: 2, time: 420, pay: 520, brief: "No runway on Sable — thread the crater ring low, then climb out and land at Kestrel." },
  { title: "Storm Post",        from: 3, to: 0, route: 4, rings: 6, weather: 4, time: 450, pay: 650, brief: "Storm front between Frostbite and home. Gusts will shove you off the line." },
  { title: "The Long Circuit",  from: 0, to: 2, route: 0, rings: 6, weather: 1, time: 540, pay: 700, brief: "Ternwick, Kestrel rings, then Lantern. Two legs, one tank, six rings." },
  { title: "Night Freight",     from: 4, to: 3, route: 3, rings: 6, weather: 3, time: 540, pay: 850, brief: "Dunehaven to Frostbite through rain at dusk. Runway lights are your friend." },
  { title: "Archipelago Crown", from: 5, to: 0, route: 6, rings: 6, weather: 4, time: 600, pay: 1200, brief: "The crown run: Palmrest to Ternwick in a storm. Every ring. Bring her home." },
];

// Decorative but countable set dressing, seeded once: 240 pines/palms, 90 houses,
// 14 wind turbines, 9 boats, 1 lighthouse, 60 clouds. Positions hug their islands.
export const PROPS = { trees: [], houses: [], turbines: [], boats: [], clouds: [] };
{
  const rand = rng(987654);
  for (const isl of ISLANDS) {
    const nTrees = isl.hue === "snow" || isl.hue === "desert" ? 14 : 44;
    for (let i = 0; i < nTrees; i++) {
      const a = rand() * Math.PI * 2, d = isl.radius * (0.25 + rand() * 0.62);
      const x = isl.x + Math.cos(a) * d, z = isl.z + Math.sin(a) * d;
      const h = terrainHeight(x, z);
      if (h > 18 && h < isl.peak * 0.75) PROPS.trees.push({ x, z, h, s: 0.8 + rand() * 0.9, palm: isl.hue === "palm" });
    }
    for (let i = 0; i < 13; i++) {
      const a = rand() * Math.PI * 2, d = isl.radius * (0.45 + rand() * 0.4);
      const x = isl.x + Math.cos(a) * d, z = isl.z + Math.sin(a) * d;
      const h = terrainHeight(x, z);
      if (h > 20 && h < 260) PROPS.houses.push({ x, z, h, rot: rand() * Math.PI, c: ["#f4f1de","#e07a5f","#81b29a","#f2cc8f","#ffffff"][i % 5] });
    }
    for (let i = 0; i < 2; i++) {
      const a = rand() * Math.PI * 2, d = isl.radius * 0.55;
      const x = isl.x + Math.cos(a) * d, z = isl.z + Math.sin(a) * d;
      const h = terrainHeight(x, z);
      if (h > 30) PROPS.turbines.push({ x, z, h, phase: rand() * 6 });
    }
  }
  for (let i = 0; i < 9; i++) {
    const a = rand() * Math.PI * 2, d = 3200 + rand() * 5200;
    PROPS.boats.push({ x: Math.cos(a) * d, z: Math.sin(a) * d, rot: rand() * Math.PI, c: ["#e63946","#457b9d","#f4a261"][i % 3] });
  }
  for (let i = 0; i < 60; i++) {
    PROPS.clouds.push({ x: (rand() - 0.5) * 20000, z: (rand() - 0.5) * 20000, y: 900 + rand() * 700, s: 260 + rand() * 520 });
  }
}
