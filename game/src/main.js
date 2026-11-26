// main.js — Aurora Skies: bootstrap, game loop, collisions, phases.
// One job: own the frame (resize, timing, phase machine), wire the
// modules together, and decide crashes, touchdowns and mission flow.

import { createWorld, drawSky, drawSea, drawClouds, drawTerrain, drawRain, PALETTES, terrainHeightAt, runwayUnder } from './terrain.js';
import { createPlane, updatePlane, drawPlane, clamp, STALL_SPEED } from './plane.js';
import { MISSIONS, createCourse, nextObjective, updateCourse, drawRings, reportLanding, stormGust } from './rings.js';
import { drawHUD, drawTitle, drawEndCard } from './hud.js';
import { createAudio, ensureAudio, updateAudio, makeSfx, toggleMute } from './audio.js';
import { createInput, bindInput, readSteering, takePressed } from './input.js';
import { autopilotSteering, applyShot } from './scenes.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

const G = {
  w: 1280, h: 800, cx: 640,
  time: 0, horizonY: 336,
  phase: 'title', // title | flying | done | over | crashed
  mission: 'ring',
  selectedMission: 'ring',
  missionDefs: MISSIONS,
  world: null, course: null, plane: null,
  palette: PALETTES.day,
  message: null,
  nextObjective: null,
  crashReason: '',
  audio: createAudio(),
  sfx: null,
  input: createInput(),
};
G.sfx = makeSfx(G.audio);
window.__game = G; // for play-testing and screenshots

function startMission(missionId) {
  const def = MISSIONS[missionId];
  G.mission = missionId;
  G.selectedMission = missionId;
  G.palette = PALETTES[def.palette];
  G.world = createWorld(def.seed, missionId);
  G.course = createCourse(missionId);
  G.plane = createPlane();
  G.phase = 'flying';
  G.message = { text: def.name + ' — ' + def.subtitle, until: G.time + 4, tone: 'good' };
  G.crashReason = '';
}
G.startMission = startMission;

function startAttract() {
  // The title screen flies itself: an autopilot bush plane over the islands.
  startMission(G.selectedMission);
  G.phase = 'title';
  G.plane.speed = 140;
  G.plane.throttle = 0.7;
  G.plane.alt = 260;
}

function crash(reason) {
  if (G.phase !== 'flying') return;
  G.phase = 'crashed';
  G.crashReason = reason;
  G.course.score = Math.max(0, G.course.score - 50);
  G.message = null;
  G.sfx.crash();
}

function checkTerrainAndLanding(dt) {
  const p = G.plane;
  const ground = terrainHeightAt(G.world, p.x, p.z);
  const strip = runwayUnder(G.world, p.x, p.z);
  if (strip) {
    // Over a runway: a gentle touchdown at low vertical speed lands the plane.
    if (p.alt <= strip.runwayAlt + 2 && Math.abs(p.vspeed) < 620 && p.speed < 100 && p.speed > 35) {
      p.alt = strip.runwayAlt;
      p.onGround = true;
      p.rolling = true;
      p.pitch = 0;
      p.bank *= 0.5;
      if (!G._landedStrip || G._landedStrip !== strip.index) {
        G._landedStrip = strip.index;
        reportLanding(G, strip);
        if (G.mission === 'hop') {
          // Taxi off: lift back into the air for the next leg.
          setTimeout(() => {
            if (G.phase === 'flying') {
              p.onGround = false;
              p.rolling = false;
              p.throttle = 0.8;
              G._landedStrip = null;
            }
          }, 2600);
        }
      }
      return;
    }
    if (p.alt <= strip.runwayAlt + 2 && Math.abs(p.vspeed) >= 620) {
      crash('Hard landing — you came down too fast on the runway.');
      return;
    }
  } else {
    G._landedStrip = null;
  }
  // Water or hillside: any contact below the terrain height is a crash.
  if (!p.onGround && p.alt <= ground + 1.5) {
    crash(ground > 4 ? 'You flew into the hillside.' : 'Ditched in the sea — the floats are not that good.');
  }
}

function update(dt) {
  G.time += dt;
  const p = G.plane;
  // Horizon follows pitch; the world banks with the plane.
  G.horizonY = G.h * 0.42 + p.pitch * 5;
  if (G.phase === 'title') {
    const steer = autopilotSteering(G);
    updatePlane(G, dt, steer);
    updateCourse(G, dt);
    // The attract plane never crashes: keep it over the sea, mid-course.
    if (p.alt < 120) p.alt = 120;
    if (p.z > G.world.courseLength - 400) { p.z = 200; p.x = 0; }
    if (p.fuel < 40) p.fuel = 100;
    // A finished attract course restarts so the title screen keeps flying.
    if (G.course.finished) G.course = createCourse(G.mission);
    G.nextObjective = nextObjective(G);
    return;
  }
  if (G.phase !== 'flying') return;
  const gust = stormGust(G);
  let steer = readSteering(G.input);
  if (G.autoPilot) steer = autopilotSteering(G);
  steer.roll = clamp(steer.roll + gust * 0.35, -1, 1);
  updatePlane(G, dt, steer);
  updateCourse(G, dt);
  checkTerrainAndLanding(dt);
  if (p.damage >= 100) crash('The airframe gave up.');
  if (p.fuel <= 0 && p.alt <= 2 && p.speed < 30) {
    crash('Out of fuel — a forced landing in the sea.');
  }
  G.nextObjective = nextObjective(G);
  updateAudio(G.audio, G);
}

function draw() {
  const p = G.plane;
  ctx.clearRect(0, 0, G.w, G.h);
  ctx.save();
  // The world rolls with the bank (half strength so the pilot keeps
  // their bearings), the plane rolls fully.
  ctx.translate(G.cx, G.h * 0.42);
  ctx.rotate((-p.bank * 0.35 * Math.PI) / 180);
  ctx.translate(-G.cx, -G.h * 0.42);
  drawSky(ctx, G);
  drawClouds(ctx, G);
  drawSea(ctx, G);
  drawTerrain(ctx, G);
  drawRings(ctx, G);
  ctx.restore();
  drawRain(ctx, G);
  drawPlane(ctx, G);
  if (G.phase === 'title') {
    drawTitle(ctx, G);
  } else {
    drawHUD(ctx, G);
    if (G.phase === 'done') {
      drawEndCard(ctx, G, 'MISSION COMPLETE', [
        `Score ${G.course.score}  ·  Rings ${G.course.ringsHit}/${G.course.rings.length}  ·  Landings ${G.course.landings}`,
        G.course.mission.brief,
      ]);
    } else if (G.phase === 'crashed') {
      drawEndCard(ctx, G, 'CRASHED', [
        G.crashReason,
        `Score ${G.course.score}  ·  Rings ${G.course.ringsHit}/${G.course.rings.length}`,
      ]);
    } else if (G.phase === 'over') {
      drawEndCard(ctx, G, 'OUT OF TIME', [
        `Score ${G.course.score}  ·  Rings ${G.course.ringsHit}/${G.course.rings.length}`,
        'The storm courier run is timed — fly the rings faster.',
      ]);
    }
  }
}

function handleKeys() {
  for (const key of takePressed(G.input)) {
    const k = key.length === 1 ? key.toLowerCase() : key;
    if (k === 'm') toggleMute(G.audio);
    if (k === 'p' && G.phase === 'flying') { G.phase = 'paused'; continue; }
    if (k === 'p' && G.phase === 'paused') { G.phase = 'flying'; continue; }
    if (k === '1' || k === '2' || k === '3') {
      const id = ['ring', 'hop', 'storm'][Number(k) - 1];
      G.selectedMission = id;
      if (G.phase === 'title') startAttract();
      continue;
    }
    if (k === 'Enter' || k === ' ') {
      ensureAudio(G.audio);
      if (G.phase === 'title' || G.phase === 'done' || G.phase === 'over' || G.phase === 'crashed' || G.phase === 'paused') {
        startMission(G.selectedMission);
      }
      continue;
    }
    if (k === 'r' && (G.phase === 'flying' || G.phase === 'crashed')) {
      startMission(G.mission);
    }
  }
}

function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = G.w * dpr;
  canvas.height = G.h * dpr;
  canvas.style.width = G.w + 'px';
  canvas.style.height = G.h + 'px';
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  handleKeys();
  if (G.phase !== 'paused' && !G.frozen) update(dt);
  draw();
  requestAnimationFrame(frame);
}

function boot() {
  resize();
  window.addEventListener('resize', resize);
  bindInput(G.input, canvas);
  canvas.addEventListener('pointerdown', () => ensureAudio(G.audio), { once: true });
  const params = new URLSearchParams(location.search);
  const shot = params.get('shot');
  if (shot) {
    // Screenshot mode: start flying at once, autopilot on, fast-forward
    // the simulation so the frame catches the game mid-action. With
    // &still=1 the simulation freezes after the fast-forward, so the shot
    // is a composed, deterministic frame of real gameplay.
    const ff = applyShot(G, shot) || 0;
    G.autoPilot = true;
    G.phase = 'flying';
    const step = 1 / 60;
    for (let t = 0; t < ff; t += step) update(step);
    if (params.has('still')) G.frozen = true;
  } else {
    startAttract();
  }
  requestAnimationFrame(frame);
}

boot();
