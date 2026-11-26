// terrain.js — Aurora Skies: the world the plane flies over.
// One job: own the archipelago (seeded islands, sea, sky, clouds, runway
// islands), the perspective projection from world space to screen space,
// and the terrain-height query the physics uses for crashes and landings.

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function random() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Palettes per mission mood. Day is the default; storm is dark and wet.
export const PALETTES = {
  day: {
    skyTop: '#5fb2ef', skyMid: '#a8d8f8', skyLow: '#e8f6ff',
    seaTop: '#2fa8a0', seaDeep: '#0b4a63', sun: '#fff3b0',
    farMountain: '#6f93b8', nearMountain: '#4d7a9e',
    islandGrass: '#46a35a', islandGrassDark: '#2f7d43', sand: '#f0dfa8',
    cloud: 'rgba(255,255,255,0.92)', cloudShade: 'rgba(210,230,245,0.85)',
  },
  dusk: {
    skyTop: '#3d5a8a', skyMid: '#e8935a', skyLow: '#ffd9a0',
    seaTop: '#5a8a80', seaDeep: '#2c4a55', sun: '#ffb347',
    farMountain: '#7a6a8a', nearMountain: '#5a4a6e',
    islandGrass: '#3d8a4f', islandGrassDark: '#2a6b38', sand: '#e8cf96',
    cloud: 'rgba(255,220,190,0.9)', cloudShade: 'rgba(220,170,140,0.8)',
  },
  storm: {
    skyTop: '#2c3440', skyMid: '#4a5568', skyLow: '#7a8794',
    seaTop: '#3d5a66', seaDeep: '#1c2f38', sun: '#c9d4dc',
    farMountain: '#3a4552', nearMountain: '#2f3944',
    islandGrass: '#2f6b40', islandGrassDark: '#235232', sand: '#b8a67e',
    cloud: 'rgba(40,46,56,0.95)', cloudShade: 'rgba(24,30,38,0.9)',
  },
};

export const VIEW_DIST = 2800; // world units the camera can see ahead
export const FOCAL = 560; // perspective focal length (px at 1 unit distance)

export function createWorld(seed, mission) {
  const rand = mulberry32(seed);
  const islands = [];
  // A chain of islands along the course, every ~700-1100 units, drifting
  // sideways so the pilot must actually steer. Three of them carry airstrips.
  const runwayAt = [3, 9, 15];
  let z = 500;
  for (let i = 0; i < 22; i++) {
    const x = (rand() - 0.5) * 900;
    const r = 150 + rand() * 260;
    const peak = 26 + rand() * 70;
    const kind = rand() < 0.22 ? 'rock' : rand() < 0.5 ? 'palm' : 'green';
    const island = { index: i, x, z, r, peak, kind, runway: runwayAt.includes(i) };
    if (island.runway) {
      island.runwayLen = 340;
      island.runwayW = 30;
      island.runwayAlt = 8;
    }
    islands.push(island);
    z += 700 + rand() * 420;
  }
  // Far mountain ridge silhouettes, fixed to the horizon band.
  const ridges = [];
  for (let i = 0; i < 26; i++) {
    ridges.push({ x: -1400 + i * 115 + rand() * 60, h: 60 + rand() * 150, w: 120 + rand() * 160 });
  }
  // Clouds: drifting puffs at several altitudes and distances.
  const clouds = [];
  for (let i = 0; i < 34; i++) {
    clouds.push({
      x: (rand() - 0.5) * 2600,
      y: 260 + rand() * 420,
      z: rand() * 9000,
      s: 60 + rand() * 150,
      drift: 4 + rand() * 10,
    });
  }
  return { seed, mission, islands, ridges, clouds, courseLength: z + 600, rand };
}

// Height of the ground at world (x, z): sea level 0, island mounds above it.
export function terrainHeightAt(world, x, z) {
  let h = 0;
  for (const isl of world.islands) {
    const dz = z - isl.z;
    if (dz < -isl.r * 2 || dz > isl.r * 2) continue;
    const dx = x - isl.x;
    const d2 = (dx * dx + dz * dz) / (isl.r * isl.r);
    if (d2 < 4) {
      const bump = isl.peak * Math.exp(-d2 * 1.4);
      if (bump > h) h = bump;
    }
  }
  return h;
}

// The island whose airstrip the plane is currently over, or null.
export function runwayUnder(world, x, z) {
  for (const isl of world.islands) {
    if (!isl.runway) continue;
    const dz = z - isl.z;
    if (Math.abs(dz) < isl.runwayLen / 2 && Math.abs(x - isl.x) < isl.runwayW / 2) return isl;
  }
  return null;
}

// Project a world point to the screen. Camera sits at the plane, looking
// forward (+z). Returns null when the point is behind the camera.
export function project(G, wx, wy, wz) {
  const rel = wz - G.plane.z;
  if (rel < 24) return null;
  const s = FOCAL / rel;
  const sx = G.cx + (wx - G.plane.x) * s * 1.15;
  const sy = G.horizonY + (G.plane.alt - wy) * s * 0.9;
  return { x: sx, y: sy, s, rel };
}

export function drawSky(ctx, G) {
  const P = G.palette;
  const W = G.w, H = G.h;
  const grad = ctx.createLinearGradient(0, 0, 0, G.horizonY + 40);
  grad.addColorStop(0, P.skyTop);
  grad.addColorStop(0.55, P.skyMid);
  grad.addColorStop(1, P.skyLow);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, G.horizonY + 40);
  // Sun with a soft halo, placed by mission time of day.
  const sunX = W * (G.mission === 'hop' ? 0.78 : 0.22);
  const sunY = G.horizonY - H * 0.24;
  const halo = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, 130);
  halo.addColorStop(0, P.sun);
  halo.addColorStop(0.25, 'rgba(255,240,170,0.55)');
  halo.addColorStop(1, 'rgba(255,240,170,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(sunX - 140, sunY - 140, 280, 280);
  ctx.fillStyle = P.sun;
  ctx.beginPath();
  ctx.arc(sunX, sunY, 26, 0, Math.PI * 2);
  ctx.fill();
  // Far mountain ridge silhouettes hugging the horizon.
  ctx.fillStyle = P.farMountain;
  ctx.beginPath();
  ctx.moveTo(0, G.horizonY);
  for (const r of G.world.ridges) {
    const sx = G.cx + r.x * 0.32 + G.plane.x * -0.06;
    ctx.lineTo(sx - r.w / 2, G.horizonY);
    ctx.lineTo(sx, G.horizonY - r.h * 0.55);
    ctx.lineTo(sx + r.w / 2, G.horizonY);
  }
  ctx.lineTo(W, G.horizonY);
  ctx.closePath();
  ctx.fill();
}

export function drawClouds(ctx, G) {
  const P = G.palette;
  for (const c of G.world.clouds) {
    // Clouds drift slowly and wrap around the course so the sky never empties.
    const cz = ((c.z - G.plane.z * 0.15) % 9000 + 9000) % 9000;
    const p = project(G, c.x, c.y, G.plane.z + 400 + cz);
    if (!p || p.y > G.horizonY + 10) continue;
    const r = c.s * p.s * 0.9;
    if (r < 2) continue;
    ctx.fillStyle = P.cloudShade;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + r * 0.18, r * 1.5, r * 0.55, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = P.cloud;
    ctx.beginPath();
    ctx.ellipse(p.x - r * 0.5, p.y, r * 0.8, r * 0.5, 0, 0, Math.PI * 2);
    ctx.ellipse(p.x + r * 0.4, p.y - r * 0.15, r * 0.9, r * 0.55, 0, 0, Math.PI * 2);
    ctx.ellipse(p.x + r * 0.9, p.y + r * 0.1, r * 0.55, r * 0.4, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function drawSea(ctx, G) {
  const P = G.palette;
  const W = G.w, H = G.h;
  const grad = ctx.createLinearGradient(0, G.horizonY, 0, H);
  grad.addColorStop(0, P.seaTop);
  grad.addColorStop(1, P.seaDeep);
  ctx.fillStyle = grad;
  ctx.fillRect(0, G.horizonY, W, H - G.horizonY);
  // Sun glitter: a shimmering path on the water under the sun.
  const sunX = W * (G.mission === 'hop' ? 0.78 : 0.22);
  ctx.save();
  ctx.globalAlpha = 0.35;
  ctx.fillStyle = '#fff8c0';
  for (let i = 0; i < 26; i++) {
    const t = i / 26;
    const y = G.horizonY + 8 + t * (H - G.horizonY - 16);
    const wob = Math.sin(G.time * 2.2 + i * 1.7) * 14;
    const wdt = 12 + t * 90;
    ctx.fillRect(sunX - wdt / 2 + wob, y, wdt, 2.5);
  }
  ctx.restore();
  // Swell lines rushing toward the camera sell the speed.
  ctx.strokeStyle = 'rgba(255,255,255,0.20)';
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 14; i++) {
    const rel = ((i * 173 + G.plane.z * 0.9) % 2200) + 60;
    const p = project(G, (Math.sin(i * 7.3) * 500), 0, G.plane.z + rel);
    if (!p) continue;
    const len = 30 + p.s * 60;
    ctx.beginPath();
    ctx.moveTo(p.x - len, p.y);
    ctx.lineTo(p.x + len, p.y);
    ctx.stroke();
  }
}

function drawIsland(ctx, G, isl) {
  const P = G.palette;
  const ground = project(G, isl.x, 0, isl.z);
  if (!ground) return;
  const rx = isl.r * ground.s * 1.15;
  if (rx < 2) return;
  const ry = rx * 0.30;
  const peakP = project(G, isl.x, isl.peak, isl.z);
  const peakY = peakP ? peakP.y : ground.y - isl.peak * ground.s;
  // Sand beach ring, then the grass mound rising to the peak.
  ctx.fillStyle = P.sand;
  ctx.beginPath();
  ctx.ellipse(ground.x, ground.y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  const grassGrad = ctx.createLinearGradient(ground.x, peakY, ground.x, ground.y);
  grassGrad.addColorStop(0, P.islandGrass);
  grassGrad.addColorStop(1, P.islandGrassDark);
  ctx.fillStyle = grassGrad;
  ctx.beginPath();
  ctx.ellipse(ground.x, ground.y - ry * 0.35, rx * 0.88, ry * 0.95, 0, Math.PI, 0);
  ctx.closePath();
  ctx.fill();
  // Peak cap for rocky islands, palm dots for palm islands.
  if (isl.kind === 'rock') {
    ctx.fillStyle = P.nearMountain;
    ctx.beginPath();
    ctx.moveTo(ground.x - rx * 0.42, ground.y - ry * 0.55);
    ctx.lineTo(ground.x, peakY);
    ctx.lineTo(ground.x + rx * 0.42, ground.y - ry * 0.55);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.beginPath();
    ctx.moveTo(ground.x - rx * 0.12, peakY + (ground.y - peakY) * 0.22);
    ctx.lineTo(ground.x, peakY);
    ctx.lineTo(ground.x + rx * 0.12, peakY + (ground.y - peakY) * 0.22);
    ctx.closePath();
    ctx.fill();
  } else if (isl.kind === 'palm' && rx > 26) {
    ctx.fillStyle = '#1d5c2e';
    const n = Math.min(9, Math.floor(rx / 16));
    for (let i = 0; i < n; i++) {
      const px = ground.x + Math.sin(i * 2.4) * rx * 0.55;
      const py = ground.y - ry * 0.35 - Math.abs(Math.cos(i * 1.9)) * ry * 0.5;
      ctx.beginPath();
      ctx.arc(px, py, Math.max(2, rx * 0.03), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  if (isl.runway) drawRunway(ctx, G, isl, ground);
}

function drawRunway(ctx, G, isl, ground) {
  const L = isl.runwayLen, W2 = isl.runwayW;
  const near = project(G, isl.x, isl.runwayAlt, isl.z - L / 2);
  const far = project(G, isl.x, isl.runwayAlt, isl.z + L / 2);
  if (!near || !far) return;
  const halfNear = (W2 / 2) * near.s * 1.15;
  const halfFar = (W2 / 2) * far.s * 1.15;
  // Asphalt strip receding toward the horizon, with threshold bars and
  // centreline dashes and a windsock so the strip reads as an airstrip.
  ctx.fillStyle = '#2e3238';
  ctx.beginPath();
  ctx.moveTo(near.x - halfNear, near.y);
  ctx.lineTo(far.x - halfFar, far.y);
  ctx.lineTo(far.x + halfFar, far.y);
  ctx.lineTo(near.x + halfNear, near.y);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#f5f5f0';
  ctx.lineWidth = Math.max(1, near.s * 1.6);
  ctx.beginPath();
  ctx.moveTo(near.x - halfNear * 0.86, near.y);
  ctx.lineTo(far.x - halfFar * 0.86, far.y);
  ctx.moveTo(near.x + halfNear * 0.86, near.y);
  ctx.lineTo(far.x + halfFar * 0.86, far.y);
  ctx.stroke();
  // Centreline dashes.
  ctx.fillStyle = '#f5f5f0';
  const dashes = 7;
  for (let i = 0; i < dashes; i++) {
    const t0 = i / dashes, t1 = (i + 0.45) / dashes;
    const z0 = isl.z - L / 2 + L * t0, z1 = isl.z - L / 2 + L * t1;
    const p0 = project(G, isl.x, isl.runwayAlt + 0.5, z0);
    const p1 = project(G, isl.x, isl.runwayAlt + 0.5, z1);
    if (!p0 || !p1) continue;
    const w0 = Math.max(1, p0.s * 1.4), w1 = Math.max(1, p1.s * 1.4);
    ctx.beginPath();
    ctx.moveTo(p0.x - w0, p0.y);
    ctx.lineTo(p1.x - w1, p1.y);
    ctx.lineTo(p1.x + w1, p1.y);
    ctx.lineTo(p0.x + w0, p0.y);
    ctx.closePath();
    ctx.fill();
  }
  // Runway number boards at the near threshold.
  if (near.s > 0.25) {
    ctx.fillStyle = '#f5f5f0';
    ctx.font = `bold ${Math.max(10, near.s * 26)}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText('27', near.x, near.y - 6);
  }
}

export function drawTerrain(ctx, G) {
  // Far to near so nearer islands paint over farther ones.
  const sorted = [...G.world.islands].sort((a, b) => b.z - a.z);
  for (const isl of sorted) {
    if (isl.z < G.plane.z - isl.r || isl.z > G.plane.z + VIEW_DIST) continue;
    drawIsland(ctx, G, isl);
  }
}

export function drawRain(ctx, G) {
  if (G.mission !== 'storm') return;
  ctx.save();
  ctx.strokeStyle = 'rgba(200,215,230,0.5)';
  ctx.lineWidth = 1;
  const rand = mulberry32(1234);
  for (let i = 0; i < 90; i++) {
    const x = rand() * G.w;
    const y = ((rand() * G.h + G.time * 900) % G.h);
    const len = 14 + rand() * 18;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x - 5, y + len);
    ctx.stroke();
  }
  ctx.restore();
}
