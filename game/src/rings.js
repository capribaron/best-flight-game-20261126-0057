// rings.js — Aurora Skies: the course, the missions and the scoring.
// One job: lay out the golden rings and the runway legs for each mission,
// detect fly-throughs and touchdowns, and keep the score and objectives.

import { terrainHeightAt } from './terrain.js';
import { clamp } from './plane.js';

export const MISSIONS = {
  ring: {
    id: 'ring', name: 'RING RUN', subtitle: 'Fly all 10 golden rings',
    palette: 'day', seed: 4107, rings: 10, timeLimit: 0,
    brief: 'Thread every golden ring over the archipelago. Rings top up fuel. Mind the mountains — they are not soft.',
  },
  hop: {
    id: 'hop', name: 'ISLAND HOP', subtitle: 'Land on 3 island airstrips',
    palette: 'dusk', seed: 9021, rings: 6, timeLimit: 0,
    brief: 'Hop the chain at sunset: land on runway 27 of three islands in order. Gentle touchdown, speed under 95 knots.',
  },
  storm: {
    id: 'storm', name: 'STORM COURIER', subtitle: '8 rings in 150 seconds',
    palette: 'storm', seed: 7713, rings: 8, timeLimit: 150,
    brief: 'A courier run through the squall. Gusts shove the wings, the clock is running, and the rings are the only way home.',
  },
};

export function createCourse(missionId) {
  const m = MISSIONS[missionId];
  const rand = mulberrySeed(m.seed);
  const rings = [];
  let z = 900;
  for (let i = 0; i < m.rings; i++) {
    const x = (rand() - 0.5) * 620;
    const alt = 120 + rand() * 320;
    rings.push({ index: i, x, alt, z, radius: 46, passed: false, missed: false });
    z += 780 + rand() * 420;
  }
  // Runway legs for Island Hop: the three runway islands in course order.
  const legs = [];
  return { mission: m, rings, legs, nextRing: 0, score: 0, ringsHit: 0, landings: 0, landingsDone: [], timeLeft: m.timeLimit, finished: false };
}

function mulberrySeed(seed) {
  let a = seed >>> 0;
  return function random() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// The next objective the HUD and the autopilot steer toward:
// { kind: 'ring'|'runway', x, alt, z, ring?, island? }
export function nextObjective(G) {
  const c = G.course;
  if (G.mission === 'hop') {
    const done = c.landingsDone.length;
    const targets = G.world.islands.filter((i) => i.runway);
    const isl = targets[done];
    if (!isl) return null;
    return { kind: 'runway', x: isl.x, alt: 90, z: isl.z - 420, island: isl };
  }
  // Skip rings already flown or missed, so the target is never behind us.
  while (c.nextRing < c.rings.length) {
    const ring = c.rings[c.nextRing];
    if (!ring.passed && !ring.missed) break;
    c.nextRing++;
  }
  const ring = c.rings[c.nextRing];
  if (!ring) return null;
  return { kind: 'ring', x: ring.x, alt: ring.alt, z: ring.z, ring };
}

export function updateCourse(G, dt) {
  const c = G.course;
  const p = G.plane;
  if (c.timeLeft > 0) {
    c.timeLeft -= dt;
    if (c.timeLeft <= 0 && !c.finished) {
      c.timeLeft = 0;
      G.message = { text: 'OUT OF TIME — the storm wins this one', until: G.time + 4, tone: 'bad' };
      if (G.phase === 'flying') G.phase = 'over';
    }
  }
  // Ring fly-through: the plane crosses the ring's z-plane inside its disc.
  for (const ring of c.rings) {
    if (ring.passed || ring.missed) continue;
    if (p.z - ring.z > 0 && p.z - ring.z < 40) {
      const dx = p.x - ring.x;
      const dy = p.alt - ring.alt;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist < ring.radius) {
        ring.passed = true;
        c.ringsHit++;
        const bonus = 100 + Math.round(clamp(p.speed, 0, 210));
        c.score += bonus;
        p.fuel = Math.min(100, p.fuel + 14);
        G.message = { text: `RING ${c.ringsHit}/${c.rings.length}  +${bonus}`, until: G.time + 2.2, tone: 'good' };
        G.sfx.ring();
        // Advance past THIS ring, not just one past wherever the pointer
        // happens to sit: rings can be processed out of order when the
        // plane starts mid-course.
        c.nextRing = Math.max(c.nextRing, ring.index + 1);
        if (c.ringsHit === c.rings.length) finishMission(G, 'All rings flown — beautiful flying!');
      } else if (G.mission !== 'hop') {
        // In Island Hop the rings are bonus pickups on the way to the
        // runway, so flying past one is never a miss. In the ring
        // missions a flown-past ring is missed and the course moves on.
        ring.missed = true;
        G.message = { text: 'RING MISSED — keep flying, the course goes on', until: G.time + 2.2, tone: 'warn' };
        c.nextRing = Math.max(c.nextRing, ring.index + 1);
        if (c.nextRing >= c.rings.length && c.ringsHit < c.rings.length) {
          finishMission(G, `Course complete — ${c.ringsHit} of ${c.rings.length} rings.`);
        }
      }
    }
  }
  // Island Hop: touchdown detection is in main.js (it needs runway geometry);
  // here we only score the landing once it is reported.
  if (G.mission === 'hop' && c.landingsDone.length >= 3 && !c.finished) {
    finishMission(G, 'All three islands visited — the hop is complete!');
  }
}

export function reportLanding(G, island) {
  const c = G.course;
  if (c.landingsDone.includes(island.index)) return;
  c.landingsDone.push(island.index);
  c.landings++;
  const bonus = 250;
  c.score += bonus;
  G.plane.fuel = 100;
  G.message = { text: `TOUCHDOWN on island ${c.landings}/3  +${bonus} — refuelled`, until: G.time + 3, tone: 'good' };
  G.sfx.land();
}

function finishMission(G, text) {
  const c = G.course;
  c.finished = true;
  const timeBonus = G.mission === 'storm' ? Math.round(c.timeLeft) * 2 : 0;
  c.score += timeBonus;
  G.message = { text: `${text}  Final score ${c.score}`, until: G.time + 6, tone: 'good' };
  // The title screen's attract autopilot flies the same course: it must
  // never end the mission, so only a real flight changes the phase.
  if (G.phase === 'flying') G.phase = 'done';
  G.sfx.fanfare();
}

// Draw the rings ahead of the plane, far to near, as glowing golden hoops.
export function drawRings(ctx, G) {
  for (let i = G.course.rings.length - 1; i >= 0; i--) {
    const ring = G.course.rings[i];
    if (ring.passed || ring.missed) continue;
    const rel = ring.z - G.plane.z;
    if (rel < 24 || rel > 2800) continue;
    drawRing(ctx, G, ring, false);
  }
  // The next ring gets a beacon: a light pillar and a distance tag.
  const obj = nextObjective(G);
  if (obj && obj.kind === 'ring') {
    const ring = obj.ring;
    const p = projectPoint(G, ring.x, ring.alt, ring.z);
    if (p) {
      ctx.save();
      ctx.globalAlpha = 0.5 + 0.3 * Math.sin(G.time * 4);
      ctx.strokeStyle = '#ffd23f';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - ring.radius * p.s * 1.15 - 60);
      ctx.lineTo(p.x, p.y - ring.radius * p.s * 1.15 - 14);
      ctx.stroke();
      ctx.restore();
    }
  }
}

export function projectPoint(G, wx, wy, wz) {
  const rel = wz - G.plane.z;
  if (rel < 24) return null;
  const s = 560 / rel;
  return { x: G.cx + (wx - G.plane.x) * s * 1.15, y: G.horizonY + (G.plane.alt - wy) * s * 0.9, s, rel };
}

function drawRing(ctx, G, ring, _ghost) {
  const p = projectPoint(G, ring.x, ring.alt, ring.z);
  if (!p) return;
  const rx = ring.radius * p.s * 1.15;
  const ry = rx * 0.94;
  if (rx < 3) return;
  const isNext = G.course.rings[G.course.nextRing] === ring;
  // Outer glow, gold band, inner shadow: the hoop reads at any distance.
  ctx.save();
  ctx.lineWidth = Math.max(2, rx * 0.16);
  ctx.strokeStyle = isNext ? '#ffd23f' : '#d9a441';
  ctx.shadowColor = '#ffcf3d';
  ctx.shadowBlur = isNext ? 22 : 8;
  ctx.beginPath();
  ctx.ellipse(p.x, p.y, rx, ry, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.lineWidth = Math.max(1, rx * 0.05);
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y, rx * 0.92, ry * 0.92, 0, 0, Math.PI * 2);
  ctx.stroke();
  // Chequered marker tabs top and bottom so the ring's orientation reads.
  ctx.fillStyle = isNext ? '#ff5d3b' : '#b97f24';
  const tab = Math.max(3, rx * 0.12);
  ctx.fillRect(p.x - tab / 2, p.y - ry - tab / 2, tab, tab);
  ctx.fillRect(p.x - tab / 2, p.y + ry - tab / 2, tab, tab);
  ctx.restore();
}

// Storm gusts: a slow sine shove that the pilot (and autopilot) must fight.
export function stormGust(G) {
  if (G.mission !== 'storm') return 0;
  return Math.sin(G.time * 0.9) * 0.55 + Math.sin(G.time * 2.3) * 0.3;
}
