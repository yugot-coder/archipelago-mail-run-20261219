// Archipelago Mail Run — software 3D renderer (Canvas 2D, no libraries, no network).
// Chase camera over a heightfield archipelago: shaded terrain quads, ocean swell,
// runways with edge lights, glowing mail rings, 300+ props, rain, clouds, a detailed
// banked aircraft with ground shadow, lit instrument cluster, compass tape, minimap.
import { ISLANDS, AIRPORTS, RINGS, PROPS, terrainHeight } from "./world.js";

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;

function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const r = clamp(((n >> 16) & 255) * f, 0, 255) | 0;
  const g = clamp(((n >> 8) & 255) * f, 0, 255) | 0;
  const b = clamp((n & 255) * f, 0, 255) | 0;
  return `rgb(${r},${g},${b})`;
}

// Daylight factor from time-of-day (0=midnight .. 0.5=noon): screenshots stay readable.
export function daylight(tod) { return clamp(0.35 + Math.sin(tod * Math.PI) * 0.75, 0.3, 1.05); }

export function makeCamera(state) {
  const p = state.plane;
  const back = state.camDist || 95, up = 26;
  const fx = Math.sin(p.heading) * Math.cos(p.pitch), fy = Math.sin(p.pitch), fz = -Math.cos(p.heading) * Math.cos(p.pitch);
  const cam = { x: p.x - fx * back, y: p.y - fy * back + up, z: p.z - fz * back };
  // Camera looks slightly above the plane so terrain, ring and runway fill the frame.
  const tx = p.x + fx * 500, ty = p.y + fy * 500 - 30, tz = p.z + fz * 500;
  let vx = tx - cam.x, vy = ty - cam.y, vz = tz - cam.z;
  const vl = Math.hypot(vx, vy, vz); vx /= vl; vy /= vl; vz /= vl;
  // right = view x worldUp ; up2 = right x view
  let rx = -vz, ry = 0, rz = vx;
  const rl = Math.hypot(rx, ry, rz) || 1; rx /= rl; rz /= rl;
  const ux = ry * vz - rz * vy, uy = rz * vx - rx * vz, uz = rx * vy - ry * vx;
  return { cam, view: [vx, vy, vz], right: [rx, ry, rz], up: [ux, uy, uz], roll: p.roll * 0.55 };
}

export function projector(ctx, W, H, state) {
  const c = makeCamera(state);
  const focal = H * 0.95;
  const cosR = Math.cos(-c.roll), sinR = Math.sin(-c.roll);
  return (x, y, z) => {
    const dx = x - c.cam.x, dy = y - c.cam.y, dz = z - c.cam.z;
    const cz = dx * c.view[0] + dy * c.view[1] + dz * c.view[2];
    if (cz < 8) return null;
    let cx = dx * c.right[0] + dy * c.right[1] + dz * c.right[2];
    let cy = dx * c.up[0] + dy * c.up[1] + dz * c.up[2];
    const sx = cx * cosR - cy * sinR, sy = cx * sinR + cy * cosR;
    return { x: W / 2 + (sx / cz) * focal, y: H / 2 - (sy / cz) * focal, z: cz, s: focal / cz };
  };
}

function poly(ctx, pts, fill) {
  ctx.beginPath();
  pts.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y));
  ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
}

function biomeColor(x, z, h, slope, day) {
  let base;
  if (h < 4) base = "#e8d8a8";                       // beach
  else if (h < 90) base = "#58a85c";                 // meadow
  else if (h < 300) base = "#3d8b4f";                // forest green
  else if (h < 620) base = "#7a8b5a";                // high scrub
  else if (h < 900) base = "#8d8577";                // rock
  else base = "#f4f7fa";                             // snowcap / crater rim
  // Island flavour overrides near each island centre.
  for (const isl of ISLANDS) {
    const d = Math.hypot(x - isl.x, z - isl.z);
    if (d > isl.radius) continue;
    if (isl.hue === "desert" && h >= 4 && h < 300) base = h < 90 ? "#e6c87a" : "#d9a95c";
    if (isl.hue === "snow" && h > 180) base = "#eef4f8";
    if (isl.hue === "volcano" && h > 420) base = h > 820 ? "#4a4038" : "#6b5d4f";
    if (isl.hue === "palm" && h >= 4 && h < 160) base = "#4fbf7a";
  }
  const f = (0.72 + clamp(slope, 0, 0.6)) * day;
  return shade(base, f);
}

function drawTerrain(ctx, W, H, state, proj, day) {
  const p = state.plane;
  const step = 225, ext = 6800;
  const gx = Math.round(p.x / step) * step, gz = Math.round(p.z / step) * step;
  const quads = [];
  for (let x = gx - ext; x < gx + ext; x += step) {
    for (let z = gz - ext; z < gz + ext; z += step) {
      const dx = x - p.x, dz = z - p.z;
      if (dx * dx + dz * dz > ext * ext) continue;
      const h00 = terrainHeight(x, z), h10 = terrainHeight(x + step, z);
      const h01 = terrainHeight(x, z + step), h11 = terrainHeight(x + step, z + step);
      const avg = (h00 + h10 + h01 + h11) / 4;
      if (avg < -8) continue; // open sea handled by ocean pass
      const pts = [proj(x, Math.max(h00, -4), z), proj(x + step, Math.max(h10, -4), z),
                   proj(x + step, Math.max(h11, -4), z + step), proj(x, Math.max(h01, -4), z + step)];
      if (pts.some(q => !q)) continue;
      const slope = Math.abs(h10 - h00) / step + Math.abs(h01 - h00) / step;
      quads.push({ pts, z: (pts[0].z + pts[2].z) / 2, c: biomeColor(x + step / 2, z + step / 2, avg, slope, day) });
    }
  }
  quads.sort((a, b) => b.z - a.z);
  for (const q of quads) poly(ctx, q.pts, q.c);
}

function drawOcean(ctx, W, H, state, proj, day, t) {
  const p = state.plane, step = 620, ext = 11800;
  const gx = Math.round(p.x / step) * step, gz = Math.round(p.z / step) * step;
  const quads = [];
  for (let x = gx - ext; x < gx + ext; x += step) for (let z = gz - ext; z < gz + ext; z += step) {
    const wave = Math.sin(x / 900 + t * 0.7) * Math.cos(z / 1100 - t * 0.5);
    const pts = [proj(x, 0, z), proj(x + step, 0, z), proj(x + step, 0, z + step), proj(x, 0, z + step)];
    if (pts.some(q => !q)) continue;
    const checker = ((x / step + z / step) % 2 + 2) % 2;
    quads.push({ pts, z: pts[0].z, c: shade(checker ? "#17779e" : "#1a86ad", (0.85 + wave * 0.18) * day) });
  }
  quads.sort((a, b) => b.z - a.z);
  for (const q of quads) poly(ctx, q.pts, q.c);
}

function drawRunways(ctx, state, proj, day, t) {
  for (const ap of AIRPORTS) {
    const sx = Math.sin(ap.heading), cz = -Math.cos(ap.heading); // along-runway unit
    const px = Math.cos(ap.heading), pz = Math.sin(ap.heading);  // across
    const L = ap.length / 2, Wd = 42, y = 27;
    const corner = (a, b) => proj(ap.x + sx * a + px * b, y, ap.z + cz * a + pz * b);
    const pts = [corner(-L, -Wd), corner(L, -Wd), corner(L, Wd), corner(-L, Wd)];
    if (pts.some(q => !q) || pts[0].z > 9000) continue;
    poly(ctx, pts, shade("#3c4148", day));
    // Threshold bars + centreline dashes
    ctx.fillStyle = `rgba(255,255,255,${0.85 * day})`;
    for (let i = -L + 90; i < L - 60; i += 150) {
      const a = corner(i, -5), b = corner(i + 70, 5);
      if (a && b) ctx.fillRect(Math.min(a.x, b.x), Math.min(a.y, b.y), Math.max(2, Math.abs(b.x - a.x)), Math.max(1.5, Math.abs(b.y - a.y)));
    }
    // Edge lights — the thing you aim for at dusk.
    for (let i = -L; i <= L; i += 150) for (const side of [-Wd - 8, Wd + 8]) {
      const q = corner(i, side); if (!q) continue;
      const blink = 0.65 + 0.35 * Math.sin(t * 4 + i / 150);
      ctx.beginPath(); ctx.arc(q.x, q.y, clamp(q.s * 3.2, 1.2, 5), 0, 7);
      ctx.fillStyle = `rgba(255,214,90,${blink})`; ctx.fill();
    }
    // Airport label when close enough to matter
    const mid = proj(ap.x, y + 130, ap.z);
    if (mid && mid.z < 5200) {
      ctx.font = `700 ${clamp(mid.s * 34, 11, 22)}px system-ui,sans-serif`;
      ctx.textAlign = "center"; ctx.fillStyle = "rgba(10,25,40,.55)";
      const label = `${ap.code} · ${ap.name}`;
      ctx.fillRect(mid.x - ctx.measureText(label).width / 2 - 8, mid.y - 20, ctx.measureText(label).width + 16, 26);
      ctx.fillStyle = "#ffe9a8"; ctx.fillText(label, mid.x, mid.y);
    }
  }
}

function drawRings(ctx, state, proj, t) {
  const sorted = RINGS.filter(r => !r.taken)
    .map(r => ({ r, q: proj(r.x, r.y, r.z) })).filter(o => o.q && o.q.z < 9500)
    .sort((a, b) => b.q.z - a.q.z);
  for (const { r, q } of sorted) {
    const isTarget = state.targetRing === r.id;
    const rad = Math.max(3, r.radius * q.s);
    const pulse = 1 + Math.sin(t * 3 + r.id) * 0.045;
    ctx.save(); ctx.translate(q.x, q.y);
    // Glow halo, then the ring itself: gold for the target, teal for the rest.
    ctx.beginPath(); ctx.arc(0, 0, rad * pulse, 0, 7);
    ctx.strokeStyle = isTarget ? "rgba(255,180,0,.30)" : "rgba(0,220,200,.20)";
    ctx.lineWidth = Math.max(3, rad * 0.34); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 0, rad * pulse, 0, 7);
    ctx.strokeStyle = isTarget ? "#ffb400" : "#12d6c3";
    ctx.lineWidth = Math.max(2, rad * 0.13); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 0, rad * 0.86 * pulse, 0, 7);
    ctx.strokeStyle = "rgba(255,255,255,.85)"; ctx.lineWidth = Math.max(1, rad * 0.035); ctx.stroke();
    // Orbiting sparkles so rings read as objectives, not decoration.
    for (let i = 0; i < 4; i++) {
      const a = t * 2.2 + i * Math.PI / 2 + r.id;
      ctx.beginPath(); ctx.arc(Math.cos(a) * rad, Math.sin(a) * rad, Math.max(1.5, rad * 0.06), 0, 7);
      ctx.fillStyle = "#fff7cc"; ctx.fill();
    }
    ctx.restore();
    if (isTarget && q.z > 260) {
      ctx.font = "800 15px system-ui,sans-serif"; ctx.textAlign = "center";
      ctx.fillStyle = "#ffb400";
      ctx.fillText(`▼ RING ${Math.round(q.z)} m`, q.x, q.y - rad - 12);
    }
  }
}

function drawProps(ctx, state, proj, day, t) {
  const p = state.plane, items = [];
  const add = (x, y, z, kind, o) => {
    const d2 = (x - p.x) ** 2 + (z - p.z) ** 2;
    if (d2 > 6500 ** 2) return;
    const q = proj(x, y, z); if (q) items.push({ q, kind, o });
  };
  for (const tr of PROPS.trees) add(tr.x, tr.h, tr.z, "tree", tr);
  for (const hs of PROPS.houses) add(hs.x, hs.h, hs.z, "house", hs);
  for (const tb of PROPS.turbines) add(tb.x, tb.h, tb.z, "turbine", tb);
  for (const bt of PROPS.boats) add(bt.x, 0, bt.z, "boat", bt);
  // Lantern Isle lighthouse — striped tower with a rotating beam.
  const lan = ISLANDS[3];
  add(lan.x + 1500, Math.max(20, terrainHeight(lan.x + 1500, lan.z - 900)), lan.z - 900, "lighthouse", {});
  items.sort((a, b) => b.q.z - a.q.z);
  for (const { q, kind, o } of items) {
    const s = q.s;
    if (kind === "tree") {
      const hgt = 46 * o.s * s; if (hgt < 2) continue;
      ctx.strokeStyle = shade("#6b4a2b", day); ctx.lineWidth = Math.max(1, 3 * s);
      ctx.beginPath(); ctx.moveTo(q.x, q.y); ctx.lineTo(q.x, q.y - hgt * 0.45); ctx.stroke();
      if (o.palm) {
        ctx.strokeStyle = shade("#2fae5f", day); ctx.lineWidth = Math.max(1, 2.4 * s);
        for (let i = 0; i < 5; i++) {
          const a = -Math.PI / 2 + (i - 2) * 0.55;
          ctx.beginPath(); ctx.moveTo(q.x, q.y - hgt * 0.45);
          ctx.quadraticCurveTo(q.x + Math.cos(a) * hgt * 0.4, q.y - hgt * 0.45 + Math.sin(a) * hgt * 0.4,
                               q.x + Math.cos(a) * hgt * 0.62, q.y - hgt * 0.45 + Math.sin(a) * hgt * 0.4 + hgt * 0.22);
          ctx.stroke();
        }
      } else {
        poly(ctx, [{x:q.x-hgt*0.30,y:q.y-hgt*0.35},{x:q.x+hgt*0.30,y:q.y-hgt*0.35},{x:q.x,y:q.y-hgt}], shade("#1e6b3a", day));
        poly(ctx, [{x:q.x-hgt*0.22,y:q.y-hgt*0.58},{x:q.x+hgt*0.22,y:q.y-hgt*0.58},{x:q.x,y:q.y-hgt*1.18}], shade("#27854a", day));
      }
    } else if (kind === "house") {
      const w = 58 * s, hgt = 34 * s; if (w < 2) continue;
      ctx.fillStyle = shade(o.c, day); ctx.fillRect(q.x - w / 2, q.y - hgt, w, hgt);
      poly(ctx, [{x:q.x-w*0.62,y:q.y-hgt},{x:q.x+w*0.62,y:q.y-hgt},{x:q.x,y:q.y-hgt*1.75}], shade("#9c4a2f", day));
      ctx.fillStyle = day < 0.75 ? "#ffd76a" : "rgba(40,60,80,.8)";
      ctx.fillRect(q.x - w * 0.28, q.y - hgt * 0.72, w * 0.18, hgt * 0.3);
      ctx.fillRect(q.x + w * 0.12, q.y - hgt * 0.72, w * 0.18, hgt * 0.3);
    } else if (kind === "turbine") {
      const hgt = 150 * s; if (hgt < 4) continue;
      ctx.strokeStyle = shade("#eef2f5", day); ctx.lineWidth = Math.max(1, 4 * s);
      ctx.beginPath(); ctx.moveTo(q.x, q.y); ctx.lineTo(q.x, q.y - hgt); ctx.stroke();
      ctx.lineWidth = Math.max(1, 3 * s);
      for (let i = 0; i < 3; i++) {
        const a = t * 1.6 + o.phase + i * 2.094;
        ctx.beginPath(); ctx.moveTo(q.x, q.y - hgt);
        ctx.lineTo(q.x + Math.cos(a) * hgt * 0.42, q.y - hgt + Math.sin(a) * hgt * 0.42); ctx.stroke();
      }
    } else if (kind === "boat") {
      const w = 90 * s; if (w < 3) continue;
      poly(ctx, [{x:q.x-w/2,y:q.y},{x:q.x+w/2,y:q.y},{x:q.x+w*0.34,y:q.y+w*0.16},{x:q.x-w*0.34,y:q.y+w*0.16}], shade(o.c, day));
      poly(ctx, [{x:q.x,y:q.y},{x:q.x,y:q.y-w*0.85},{x:q.x+w*0.42,y:q.y-w*0.08}], "rgba(255,255,255,.92)");
    } else if (kind === "lighthouse") {
      const hgt = 190 * s; if (hgt < 5) continue;
      for (let i = 0; i < 5; i++) {
        ctx.fillStyle = i % 2 ? shade("#e63946", day) : shade("#ffffff", day);
        const wTop = hgt * (0.16 - i * 0.012), wBot = hgt * (0.16 - (i - 1) * 0.012);
        poly(ctx, [{x:q.x-wBot/2,y:q.y-hgt*i/5},{x:q.x+wBot/2,y:q.y-hgt*i/5},
                   {x:q.x+wTop/2,y:q.y-hgt*(i+1)/5},{x:q.x-wTop/2,y:q.y-hgt*(i+1)/5}], ctx.fillStyle);
      }
      const beamA = t * 0.7;
      ctx.save(); ctx.globalAlpha = day < 0.8 ? 0.5 : 0.18; ctx.fillStyle = "#ffe98a";
      poly(ctx, [{x:q.x,y:q.y-hgt},{x:q.x+Math.cos(beamA)*hgt*4.2,y:q.y-hgt+Math.sin(beamA)*hgt*0.7},
                 {x:q.x+Math.cos(beamA)*hgt*4.2,y:q.y-hgt+Math.sin(beamA)*hgt*0.7+hgt*0.5}], "#ffe98a");
      ctx.restore();
      ctx.beginPath(); ctx.arc(q.x, q.y - hgt, Math.max(2, hgt * 0.07), 0, 7);
      ctx.fillStyle = "#fff3b0"; ctx.fill();
    }
  }
}

function drawClouds(ctx, state, proj, day) {
  const items = PROPS.clouds.map(c => ({ c, q: proj(c.x, c.y, c.z) }))
    .filter(o => o.q && o.q.z < 14000).sort((a, b) => b.q.z - a.q.z);
  for (const { c, q } of items) {
    const w = c.s * q.s; if (w < 8) continue;
    ctx.fillStyle = `rgba(255,255,255,${0.5 * day})`;
    for (const [ox, oy, r] of [[0,0,0.32],[-0.3,0.06,0.24],[0.3,0.05,0.26],[0.05,-0.1,0.22]]) {
      ctx.beginPath(); ctx.ellipse(q.x + ox * w, q.y + oy * w, r * w, r * w * 0.42, 0, 0, 7); ctx.fill();
    }
  }
}

// The hero aircraft: big in frame, banked, propeller blurred, mail sacks visible.
function drawPlane(ctx, W, H, state, proj, t) {
  const p = state.plane, ac = state.aircraft;
  // Ground shadow first — sells altitude better than any gauge.
  const groundY = Math.max(0, terrainHeight(p.x, p.z));
  const sh = proj(p.x, groundY + 2, p.z);
  if (sh && p.y - groundY < 900) {
    const sw = clamp(150 * sh.s, 6, 190), fade = clamp(1 - (p.y - groundY) / 900, 0.08, 0.5);
    ctx.save(); ctx.translate(sh.x, sh.y); ctx.rotate(-p.heading * 0.2);
    ctx.fillStyle = `rgba(8,30,20,${fade})`;
    ctx.beginPath(); ctx.ellipse(0, 0, sw, sw * 0.22, 0, 0, 7); ctx.fill();
    ctx.fillRect(-sw * 0.12, -sw * 0.55, sw * 0.24, sw * 1.1);
    ctx.restore();
  }
  const cx = W / 2, cy = H * 0.615, S = Math.min(W, H) / 860;
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(p.roll * 0.9);
  ctx.scale(S, S);
  // Wings (behind fuselage), slight dihedral, accent tips
  const wing = (dir) => {
    poly(ctx, [{x:dir*18,y:-6},{x:dir*238,y:-34},{x:dir*252,y:-12},{x:dir*30,y:26}], ac.color);
    poly(ctx, [{x:dir*205,y:-29},{x:dir*238,y:-34},{x:dir*252,y:-12},{x:dir*218,y:-6}], ac.accent);
    ctx.fillStyle = "rgba(0,0,0,.18)"; ctx.fillRect(dir > 0 ? 60 : -150, -2, 90, 7); // aileron shadow
  };
  wing(-1); wing(1);
  // Tailplane + fin
  poly(ctx, [{x:-16,y:58},{x:-96,y:44},{x:-104,y:62},{x:-18,y:80}], ac.color);
  poly(ctx, [{x:16,y:58},{x:96,y:44},{x:104,y:62},{x:18,y:80}], ac.color);
  poly(ctx, [{x:-7,y:66},{x:0,y:6},{x:9,y:66}], ac.accent);
  // Fuselage: tapered body toward the nose (away from camera, up-screen)
  const grad = ctx.createLinearGradient(-34, 0, 34, 0);
  grad.addColorStop(0, shade(ac.color, 0.72)); grad.addColorStop(0.5, ac.color); grad.addColorStop(1, shade(ac.color, 0.8));
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(0, -118); ctx.quadraticCurveTo(30, -70, 32, -6);
  ctx.quadraticCurveTo(30, 52, 14, 84); ctx.lineTo(-14, 84);
  ctx.quadraticCurveTo(-30, 52, -32, -6); ctx.quadraticCurveTo(-30, -70, 0, -118);
  ctx.fill();
  // Racing stripe + mail roundel
  ctx.fillStyle = ac.accent; ctx.fillRect(-32, 22, 64, 10);
  ctx.beginPath(); ctx.arc(0, 52, 13, 0, 7); ctx.fillStyle = "#fff"; ctx.fill();
  ctx.fillStyle = "#c62828"; ctx.font = "900 15px system-ui"; ctx.textAlign = "center"; ctx.fillText("✉", 0, 58);
  // Canopy with pilot silhouette
  const can = ctx.createLinearGradient(0, -78, 0, -18);
  can.addColorStop(0, "rgba(190,235,255,.95)"); can.addColorStop(1, "rgba(70,140,190,.9)");
  ctx.fillStyle = can;
  ctx.beginPath(); ctx.ellipse(0, -46, 19, 34, 0, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.arc(0, -52, 9, 0, 7); ctx.fillStyle = "#5d3a1a"; ctx.fill();      // helmet
  ctx.fillStyle = "#f2c49b"; ctx.beginPath(); ctx.arc(0, -48, 6.5, 0, 7); ctx.fill();    // face
  ctx.strokeStyle = "rgba(255,255,255,.75)"; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.ellipse(0, -46, 19, 34, 0, Math.PI * 1.15, Math.PI * 1.75); ctx.stroke();
  // Propeller blur disc at the nose
  ctx.save(); ctx.translate(0, -116);
  ctx.beginPath(); ctx.ellipse(0, 0, 74, 15, 0, 0, 7);
  ctx.fillStyle = "rgba(30,30,36,.28)"; ctx.fill();
  ctx.rotate(Math.sin(t * 47) * 0.5);
  ctx.fillStyle = "rgba(30,30,36,.55)"; ctx.fillRect(-72, -3.5, 144, 7);
  ctx.restore();
  ctx.beginPath(); ctx.arc(0, -116, 8, 0, 7); ctx.fillStyle = ac.accent; ctx.fill();
  // Landing gear when low & slow (approach configuration)
  if (state.gearDown) {
    ctx.strokeStyle = "#2b2f36"; ctx.lineWidth = 5;
    for (const dir of [-1, 1]) {
      ctx.beginPath(); ctx.moveTo(dir * 26, 30); ctx.lineTo(dir * 52, 74); ctx.stroke();
      ctx.beginPath(); ctx.arc(dir * 54, 82, 13, 0, 7); ctx.fillStyle = "#191c20"; ctx.fill();
      ctx.beginPath(); ctx.arc(dir * 54, 82, 5.5, 0, 7); ctx.fillStyle = "#cfd8dc"; ctx.fill();
    }
  }
  // Wingtip strobes
  if ((t * 1.4) % 1 < 0.12) {
    for (const [x, c] of [[-250, "#ff3b30"], [250, "#34c759"]]) {
      ctx.beginPath(); ctx.arc(x, -22, 7, 0, 7); ctx.fillStyle = c; ctx.fill();
    }
  }
  ctx.restore();
}

function gauge(ctx, x, y, r, frac, label, value, color) {
  ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fillStyle = "rgba(10,18,28,.88)"; ctx.fill();
  ctx.lineWidth = 2.5; ctx.strokeStyle = "rgba(255,217,120,.9)"; ctx.stroke();
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI * 0.75 + i / 10 * Math.PI * 1.5;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * r * 0.78, y + Math.sin(a) * r * 0.78);
    ctx.lineTo(x + Math.cos(a) * r * 0.9, y + Math.sin(a) * r * 0.9);
    ctx.strokeStyle = "rgba(255,255,255,.75)"; ctx.lineWidth = 1.6; ctx.stroke();
  }
  const a = Math.PI * 0.75 + clamp(frac, 0, 1) * Math.PI * 1.5;
  ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * r * 0.74, y + Math.sin(a) * r * 0.74);
  ctx.strokeStyle = color; ctx.lineWidth = 3.5; ctx.stroke();
  ctx.beginPath(); ctx.arc(x, y, 4, 0, 7); ctx.fillStyle = "#ffd978"; ctx.fill();
  ctx.fillStyle = "#cfe6ff"; ctx.font = "700 10px system-ui"; ctx.textAlign = "center";
  ctx.fillText(label, x, y + r * 0.58);
  ctx.fillStyle = "#fff"; ctx.font = "800 13px system-ui"; ctx.fillText(value, x, y + r * 0.86);
}

function drawHUD(ctx, W, H, state, t) {
  const p = state.plane;
  const altFt = Math.max(0, Math.round(p.y * 3.281));
  const spdKt = Math.round(p.speed * 1.944);
  const hdg = ((Math.round(p.heading * 180 / Math.PI) % 360) + 360) % 360;
  // Compass tape across the top
  ctx.fillStyle = "rgba(8,20,34,.62)"; ctx.fillRect(W / 2 - 230, 12, 460, 34);
  ctx.strokeStyle = "rgba(255,217,120,.7)"; ctx.strokeRect(W / 2 - 230, 12, 460, 34);
  ctx.textAlign = "center";
  for (let d = -60; d <= 60; d += 15) {
    const val = ((hdg + d) % 360 + 360) % 360;
    const label = { 0: "N", 90: "E", 180: "S", 270: "W" }[val] || String(Math.round(val / 10) % 36).padStart(2, "0");
    ctx.fillStyle = val % 90 === 0 ? "#ffd978" : "#d7ecff";
    ctx.font = val % 90 === 0 ? "900 17px system-ui" : "700 13px system-ui";
    ctx.fillText(label, W / 2 + d * 3.6, 36);
  }
  ctx.fillStyle = "#ffb400";
  ctx.beginPath(); ctx.moveTo(W / 2 - 7, 48); ctx.lineTo(W / 2 + 7, 48); ctx.lineTo(W / 2, 58); ctx.fill();
  ctx.font = "800 13px system-ui"; ctx.fillText(`HDG ${String(hdg).padStart(3, "0")}°`, W / 2, 74);
  // Mission panel (top-left)
  if (state.screen !== "menu") { ctx.fillStyle = "rgba(8,20,34,.68)"; ctx.fillRect(14, 12, 330, state.mode === "free" ? 86 : 118);
  ctx.strokeStyle = "rgba(255,217,120,.55)"; ctx.strokeRect(14, 12, 330, state.mode === "free" ? 86 : 118);
  ctx.textAlign = "left"; ctx.fillStyle = "#ffd978"; ctx.font = "900 17px system-ui";
  ctx.fillText(state.mode === "free" ? "✉ FREE FLIGHT" : `✉ ${state.mission.title.toUpperCase()}`, 26, 38);
  ctx.fillStyle = "#e8f4ff"; ctx.font = "600 13.5px system-ui";
  if (state.mode === "free") {
    ctx.fillText("Explore 7 islands · thread any of 48 rings", 26, 62);
    ctx.fillText(`Rings ${state.ringsTaken} · Score ${state.score}`, 26, 84);
  } else {
    ctx.fillText(`Rings ${state.ringsTaken}/${state.mission.rings}   ⏱ ${Math.max(0, Math.ceil(state.timeLeft))}s   Pay ${state.mission.pay}c`, 26, 62);
    ctx.fillText(state.objective, 26, 84);
    // Fuel bar — rings refill it, that is the game.
    ctx.fillStyle = "rgba(255,255,255,.18)"; ctx.fillRect(26, 96, 300, 14);
    const ff = clamp(p.fuel / state.aircraft.fuel, 0, 1);
    ctx.fillStyle = ff < 0.22 ? (Math.sin(t * 8) > 0 ? "#ff3b30" : "#ff9500") : "#34c759";
    ctx.fillRect(26, 96, 300 * ff, 14);
    ctx.fillStyle = "#fff"; ctx.font = "800 11px system-ui";
    ctx.fillText(`FUEL ${Math.round(ff * 100)}% — rings refill`, 32, 107);
  }
  }
  // Weather + wind (top-right, above minimap)
  ctx.fillStyle = "rgba(8,20,34,.68)"; ctx.fillRect(W - 214, 12, 200, 52);
  ctx.strokeStyle = "rgba(255,217,120,.55)"; ctx.strokeRect(W - 214, 12, 200, 52);
  ctx.fillStyle = "#e8f4ff"; ctx.font = "800 14px system-ui"; ctx.textAlign = "left";
  ctx.fillText(`☁ ${state.weather.name}`, W - 200, 34);
  ctx.fillText(`Wind ${Math.round(state.windSpeed * 1.944)} kt`, W - 200, 55);
  const wa = state.windDir - p.heading;
  ctx.save(); ctx.translate(W - 42, 38); ctx.rotate(wa);
  ctx.fillStyle = "#ffd978"; ctx.beginPath();
  ctx.moveTo(0, -13); ctx.lineTo(6, 8); ctx.lineTo(0, 3); ctx.lineTo(-6, 8); ctx.closePath(); ctx.fill();
  ctx.restore();
  drawMinimap(ctx, W, H, state);
  if (state.screen === "menu") return; // mission board owns the left/bottom in menu
  // Lit instrument cluster (bottom centre) — altitude, speed, heading, fuel.
  const gy = H - 78, r = 56, gx = W / 2;
  ctx.fillStyle = "rgba(8,16,26,.55)";
  ctx.beginPath(); ctx.roundRect(gx - 268, gy - r - 14, 536, r * 2 + 26, 18); ctx.fill();
  gauge(ctx, gx - 196, gy, r, spdKt / 240, "SPEED kt", String(spdKt), "#7ee2ff");
  gauge(ctx, gx - 66, gy, r, altFt / 6000, "ALTITUDE ft", altFt.toLocaleString(), "#ffd978");
  // Artificial horizon in the middle
  ctx.save(); ctx.beginPath(); ctx.arc(gx + 66, gy, r, 0, 7); ctx.clip();
  ctx.translate(gx + 66, gy); ctx.rotate(-p.roll);
  ctx.fillStyle = "#3a9bdc"; ctx.fillRect(-r, -r + p.pitch * 90, r * 2, r * 2);
  ctx.fillStyle = "#8a5a33"; ctx.fillRect(-r, p.pitch * 90, r * 2, r * 2);
  ctx.fillStyle = "#fff"; ctx.fillRect(-r, p.pitch * 90 - 1.5, r * 2, 3);
  ctx.restore();
  ctx.beginPath(); ctx.arc(gx + 66, gy, r, 0, 7);
  ctx.lineWidth = 2.5; ctx.strokeStyle = "rgba(255,217,120,.9)"; ctx.stroke();
  ctx.strokeStyle = "#ffb400"; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(gx + 66 - 30, gy); ctx.lineTo(gx + 66 - 10, gy);
  ctx.moveTo(gx + 66 + 10, gy); ctx.lineTo(gx + 66 + 30, gy); ctx.stroke();
  ctx.fillStyle = "#cfe6ff"; ctx.font = "700 10px system-ui"; ctx.textAlign = "center";
  ctx.fillText("ATTITUDE", gx + 66, gy + r * 0.58);
  gauge(ctx, gx + 196, gy, r, p.fuel / state.aircraft.fuel, "FUEL", `${Math.round(p.fuel / state.aircraft.fuel * 100)}%`,
        p.fuel / state.aircraft.fuel < 0.22 ? "#ff3b30" : "#34c759");
  // Throttle + vertical speed readout, bottom-left
  ctx.textAlign = "left"; ctx.fillStyle = "rgba(8,20,34,.68)"; ctx.fillRect(14, H - 92, 210, 78);
  ctx.strokeStyle = "rgba(255,217,120,.55)"; ctx.strokeRect(14, H - 92, 210, 78);
  ctx.fillStyle = "#e8f4ff"; ctx.font = "800 13px system-ui";
  ctx.fillText(`THROTTLE ${Math.round(p.throttle * 100)}%`, 26, H - 66);
  ctx.fillStyle = "rgba(255,255,255,.18)"; ctx.fillRect(26, H - 58, 186, 10);
  ctx.fillStyle = "#ffb400"; ctx.fillRect(26, H - 58, 186 * p.throttle, 10);
  ctx.fillStyle = "#e8f4ff";
  ctx.fillText(`V/S ${p.vspeed >= 0 ? "+" : ""}${Math.round(p.vspeed * 196.85)} ft/min · ${state.aircraft.name}`, 26, H - 28);
  // Score / combo, bottom-right
  ctx.textAlign = "right"; ctx.fillStyle = "#ffd978"; ctx.font = "900 22px system-ui";
  ctx.fillText(`${state.score}`, W - 22, H - 56);
  ctx.font = "700 12px system-ui"; ctx.fillStyle = "#d7ecff";
  ctx.fillText(state.combo > 1 ? `COMBO ×${state.combo}` : "SCORE", W - 22, H - 36);
  if (state.message && state.messageT > 0) {
    ctx.textAlign = "center"; ctx.font = "900 27px system-ui";
    ctx.fillStyle = "rgba(8,20,34,.55)";
    const w = ctx.measureText(state.message).width;
    ctx.fillRect(W / 2 - w / 2 - 20, H * 0.20 - 32, w + 40, 46);
    ctx.fillStyle = "#ffe9a8"; ctx.fillText(state.message, W / 2, H * 0.20);
  }
  if (state.stall) {
    ctx.textAlign = "center"; ctx.font = "900 26px system-ui";
    ctx.fillStyle = Math.sin(t * 10) > 0 ? "#ff3b30" : "#fff";
    ctx.fillText("⚠ STALL — nose down, add power", W / 2, H * 0.30);
  }
}

function drawMinimap(ctx, W, H, state) {
  const mw = 200, mh = 200, mx = W - mw - 14, my = 74;
  ctx.fillStyle = "rgba(10,42,66,.82)"; ctx.fillRect(mx, my, mw, mh);
  ctx.strokeStyle = "rgba(255,217,120,.65)"; ctx.lineWidth = 1.5; ctx.strokeRect(mx, my, mw, mh);
  const toMap = (x, z) => [mx + (x / 24000 + 0.5) * mw, my + (z / 24000 + 0.5) * mh];
  for (const isl of ISLANDS) {
    const [x, y] = toMap(isl.x, isl.z);
    ctx.beginPath(); ctx.ellipse(x, y, isl.radius / 24000 * mw, isl.radius / 24000 * mh, 0, 0, 7);
    ctx.fillStyle = isl.hue === "snow" ? "#e8f2f8" : isl.hue === "desert" ? "#e6c87a" :
                    isl.hue === "volcano" ? "#7a6a58" : "#4caf6d";
    ctx.fill();
    ctx.fillStyle = "#0b2233"; ctx.font = "800 7.5px system-ui"; ctx.textAlign = "center";
    ctx.fillText({Ternwick:"TERN", "Kestrel Cay":"KESTREL", "Mount Sable":"SABLE", "Lantern Isle":"LANTERN", Frostbite:"FROST", Dunehaven:"DUNE", Palmrest:"PALM"}[isl.name], x, y + 3);
  }
  for (const ap of AIRPORTS) {
    const [x, y] = toMap(ap.x, ap.z);
    ctx.fillStyle = "#fff"; ctx.fillRect(x - 3, y - 3, 6, 6);
    ctx.fillStyle = "#ffd978"; ctx.font = "800 8px system-ui"; ctx.fillText(ap.code, x, y - 6);
  }
  for (const r of RINGS) {
    if (r.taken) continue;
    const [x, y] = toMap(r.x, r.z);
    ctx.beginPath(); ctx.arc(x, y, state.targetRing === r.id ? 4.5 : 2.4, 0, 7);
    ctx.fillStyle = state.targetRing === r.id ? "#ffb400" : "rgba(18,214,195,.9)"; ctx.fill();
  }
  // Destination flag
  if (state.dest) {
    const [x, y] = toMap(state.dest.x, state.dest.z);
    ctx.fillStyle = "#ff3b30"; ctx.font = "900 15px system-ui"; ctx.fillText("⚑", x, y - 4);
  }
  // Player arrow
  const [px, py] = toMap(state.plane.x, state.plane.z);
  ctx.save(); ctx.translate(px, py); ctx.rotate(state.plane.heading);
  ctx.fillStyle = "#fff"; ctx.strokeStyle = "#c62828"; ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.moveTo(0, -9); ctx.lineTo(6, 7); ctx.lineTo(0, 3); ctx.lineTo(-6, 7); ctx.closePath();
  ctx.fill(); ctx.stroke(); ctx.restore();
  ctx.fillStyle = "#d7ecff"; ctx.font = "800 10px system-ui"; ctx.textAlign = "left";
  ctx.fillText("ARCHIPELAGO CHART", mx + 8, my + 15);
}

export function drawScene(ctx, W, H, state, t) {
  const day = daylight(state.tod);
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  const [top, horizon] = state.weather.sky;
  sky.addColorStop(0, shade(top, day));
  sky.addColorStop(0.55, shade(horizon, day));
  sky.addColorStop(1, shade("#ffe3b3", day)); // warm haze at the horizon line
  ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
  // Sun disc + glow, positioned by time of day
  const sunX = W * (0.15 + state.tod * 0.7), sunY = H * (0.42 - Math.sin(state.tod * Math.PI) * 0.3);
  const glow = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, 190);
  glow.addColorStop(0, `rgba(255,240,190,${0.95 * state.weather.sun})`);
  glow.addColorStop(0.25, `rgba(255,214,120,${0.45 * state.weather.sun})`);
  glow.addColorStop(1, "rgba(255,214,120,0)");
  ctx.fillStyle = glow; ctx.fillRect(sunX - 200, sunY - 200, 400, 400);
  ctx.beginPath(); ctx.arc(sunX, sunY, 30, 0, 7); ctx.fillStyle = "#fff6d8"; ctx.fill();

  const proj = projector(ctx, W, H, state);
  drawOcean(ctx, W, H, state, proj, day, t);
  drawTerrain(ctx, W, H, state, proj, day);
  drawRunways(ctx, state, proj, day, t);
  drawProps(ctx, state, proj, day, t);
  drawRings(ctx, state, proj, t);
  drawClouds(ctx, state, proj, day);
  // Volcano smoke column
  const sable = ISLANDS[2];
  for (let i = 0; i < 7; i++) {
    const q = proj(sable.x + i * 60, sable.peak - 120 + i * 130, sable.z - i * 30);
    if (!q) continue;
    ctx.beginPath(); ctx.ellipse(q.x, q.y, (60 + i * 34) * q.s, (34 + i * 18) * q.s, 0, 0, 7);
    ctx.fillStyle = `rgba(90,90,98,${0.34 - i * 0.035})`; ctx.fill();
  }
  drawPlane(ctx, W, H, state, proj, t);
  // Rain streaks slanting with the wind
  if (state.weather.rain > 0) {
    ctx.strokeStyle = `rgba(210,230,255,${0.35 * state.weather.rain})`; ctx.lineWidth = 1.4;
    ctx.beginPath();
    for (let i = 0; i < 220 * state.weather.rain; i++) {
      const x = ((i * 613 + t * 900) % (W + 120)) - 60;
      const y = ((i * 389 + t * 1500) % H);
      ctx.moveTo(x, y); ctx.lineTo(x - 9, y + 26);
    }
    ctx.stroke();
  }
  // Speed lines at high velocity
  if (state.plane.speed > 78) {
    ctx.strokeStyle = "rgba(255,255,255,.35)"; ctx.lineWidth = 2;
    for (let i = 0; i < 14; i++) {
      const a = i / 14 * Math.PI * 2 + t * 0.4;
      const r0 = Math.min(W, H) * 0.42, r1 = r0 + 60 + state.plane.speed;
      ctx.beginPath();
      ctx.moveTo(W / 2 + Math.cos(a) * r0, H / 2 + Math.sin(a) * r0 * 0.7);
      ctx.lineTo(W / 2 + Math.cos(a) * r1, H / 2 + Math.sin(a) * r1 * 0.7);
      ctx.stroke();
    }
  }
  drawHUD(ctx, W, H, state, t);
}
