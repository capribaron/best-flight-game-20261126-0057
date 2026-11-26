// plane.js — Aurora Skies: the aircraft itself.
// One job: the bush plane's flight model (throttle, pitch, bank, stall,
// fuel burn, damage) and drawing it from the chase view, banking and
// pitching with the controls.

import { FOCAL } from './terrain.js';

export const MAX_SPEED = 210; // knots at full throttle
export const CRUISE_SPEED = 150;
export const STALL_SPEED = 58;
export const MAX_ALT = 1500; // feet

export function createPlane() {
  return {
    x: 0, // lateral offset from the course centreline (world units)
    z: 120, // distance flown along the course
    alt: 170, // feet above sea level
    heading: 0, // degrees, 0 = straight down the course
    speed: 0, // knots
    throttle: 0.55,
    pitch: 0, // degrees, + = nose up
    bank: 0, // degrees, + = right wing down
    vspeed: 0, // feet per minute, for the VSI and landing checks
    fuel: 100,
    damage: 0,
    onGround: false,
    rolling: false, // rolling out after a touchdown
    propAngle: 0,
  };
}

// Steering input: { pitch: -1..1 (up positive), roll: -1..1 (right positive),
// throttleDelta: -1..1 }. Autopilot and the keyboard both speak this shape.
export function updatePlane(G, dt, input) {
  const p = G.plane;
  const prevAlt = p.alt;

  // Throttle: the lever moves, the engine follows with a little lag.
  p.throttle = clamp(p.throttle + input.throttleDelta * dt * 0.45, 0, 1);
  const targetSpeed = p.throttle * MAX_SPEED;
  p.speed += (targetSpeed - p.speed) * Math.min(1, dt * 0.55);
  if (p.rolling) p.speed = Math.max(0, p.speed - dt * 55);

  // Bank follows the roll input; heading follows the bank (coordinated turn).
  const targetBank = input.roll * 42;
  p.bank += (targetBank - p.bank) * Math.min(1, dt * 3.2);
  p.heading += p.bank * dt * 0.30;
  p.heading = ((p.heading + 180) % 360 + 360) % 360 - 180;

  // Pitch follows the pitch input, gentler at low speed.
  const authority = clamp(p.speed / 110, 0.25, 1);
  const targetPitch = input.pitch * 13 * authority;
  p.pitch += (targetPitch - p.pitch) * Math.min(1, dt * 2.6);

  // Climb/sink: pitch trades speed for altitude; below stall speed the
  // wing gives up and the plane sinks no matter what the pilot does.
  let climb = Math.sin((p.pitch * Math.PI) / 180) * p.speed * 1.7;
  if (p.speed < STALL_SPEED) {
    climb -= (STALL_SPEED - p.speed) * 2.2;
    p.damage = Math.min(100, p.damage + dt * 0); // stall alone never damages
  }
  p.alt += climb * dt;
  p.vspeed = ((p.alt - prevAlt) / Math.max(dt, 0.001)) * 60;

  // Move along the course, drifting sideways with heading.
  const forward = p.speed * 0.62; // world units per second at 1 kt
  p.z += forward * dt * Math.cos((p.heading * Math.PI) / 180);
  p.x += forward * dt * Math.sin((p.heading * Math.PI) / 180) * 1.4;
  p.x = clamp(p.x, -700, 700);

  // Fuel burns with throttle; running dry leaves the prop windmilling.
  if (!p.onGround) {
    p.fuel -= dt * (0.16 + p.throttle * 0.5);
    if (p.fuel <= 0) {
      p.fuel = 0;
      p.throttle = Math.max(0, p.throttle - dt * 0.4);
    }
  }
  p.propAngle += dt * (4 + p.throttle * 42);

  // Ceiling and sea floor clamps; the sea itself is a crash (see main.js).
  if (p.alt > MAX_ALT) {
    p.alt = MAX_ALT;
    p.pitch = Math.min(p.pitch, 0);
  }
  if (p.alt < 0) p.alt = 0;
}

export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

// Draw the plane from behind and slightly above: fuselage, high wing with
// struts, tailplane, fin, floats, and a spinning prop disc at the nose.
// The whole sprite banks with p.bank and bobs gently with the air.
export function drawPlane(ctx, G) {
  const p = G.plane;
  const cx = G.cx;
  const cy = G.h - 250 + Math.sin(G.time * 1.4) * 2 - p.pitch * 1.1;
  // Soft shadow on the water far below (only when low).
  if (p.alt < 260) {
    const sh = projectShadow(G);
    if (sh) {
      ctx.save();
      ctx.globalAlpha = clamp(0.30 - p.alt / 900, 0.05, 0.30);
      ctx.fillStyle = '#06222e';
      ctx.beginPath();
      ctx.ellipse(sh.x, sh.y, 52 * sh.s + 8, 12 * sh.s + 3, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate((p.bank * Math.PI) / 180);

  const body = ctx.createLinearGradient(0, -26, 0, 26);
  body.addColorStop(0, '#fff6da');
  body.addColorStop(0.55, '#f3e2b3');
  body.addColorStop(1, '#d9b96f');

  // Tailplane (far, so drawn first) and fin.
  ctx.fillStyle = '#0f766e';
  ctx.beginPath();
  ctx.moveTo(-64, -6); ctx.lineTo(-96, -2); ctx.lineTo(-96, 6); ctx.lineTo(-64, 10);
  ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(64, -6); ctx.lineTo(96, -2); ctx.lineTo(96, 6); ctx.lineTo(64, 10);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#f97316';
  ctx.beginPath();
  ctx.moveTo(-6, -52); ctx.lineTo(6, -52); ctx.lineTo(10, -8); ctx.lineTo(-10, -8);
  ctx.closePath(); ctx.fill();
  // Main wing, high on the fuselage, with teal tips.
  ctx.fillStyle = '#0f766e';
  ctx.beginPath();
  ctx.moveTo(-150, -14); ctx.lineTo(-118, -4); ctx.lineTo(118, -4); ctx.lineTo(150, -14);
  ctx.lineTo(146, -2); ctx.lineTo(-146, -2);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#f97316';
  ctx.beginPath();
  ctx.moveTo(-150, -14); ctx.lineTo(-128, -14); ctx.lineTo(-132, -2); ctx.lineTo(-146, -2);
  ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(150, -14); ctx.lineTo(128, -14); ctx.lineTo(132, -2); ctx.lineTo(146, -2);
  ctx.closePath(); ctx.fill();
  // Wing struts.
  ctx.strokeStyle = '#8a6d2f';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-52, -4); ctx.lineTo(-20, 18);
  ctx.moveTo(52, -4); ctx.lineTo(20, 18);
  ctx.stroke();
  // Fuselage: a rounded body, nose toward the top of the screen.
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(0, -58);
  ctx.bezierCurveTo(20, -52, 24, -26, 22, 0);
  ctx.bezierCurveTo(20, 26, 12, 44, 0, 48);
  ctx.bezierCurveTo(-12, 44, -20, 26, -22, 0);
  ctx.bezierCurveTo(-24, -26, -20, -52, 0, -58);
  ctx.fill();
  ctx.strokeStyle = '#8a6d2f';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  // Teal cheatline along the fuselage.
  ctx.fillStyle = '#0f766e';
  ctx.beginPath();
  ctx.moveTo(-21, -6); ctx.quadraticCurveTo(0, 2, 21, -6);
  ctx.lineTo(20, 2); ctx.quadraticCurveTo(0, 9, -20, 2);
  ctx.closePath(); ctx.fill();
  // Cockpit windows, lit amber.
  ctx.fillStyle = '#ffd97a';
  ctx.beginPath();
  ctx.moveTo(-11, -46); ctx.quadraticCurveTo(0, -52, 11, -46);
  ctx.lineTo(9, -32); ctx.quadraticCurveTo(0, -36, -9, -32);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(60,40,10,0.55)';
  ctx.beginPath();
  ctx.moveTo(0, -47); ctx.lineTo(0, -33);
  ctx.stroke();
  // Spinning prop disc at the nose, with a spinner cone.
  ctx.save();
  ctx.globalAlpha = 0.35 + 0.15 * Math.sin(p.propAngle);
  ctx.fillStyle = '#e8e2d0';
  ctx.beginPath();
  ctx.ellipse(0, -58, 34, 7 + 3 * Math.abs(Math.sin(p.propAngle * 0.5)), 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#f97316';
  ctx.beginPath();
  ctx.arc(0, -58, 7, 0, Math.PI * 2);
  ctx.fill();
  // Navigation lights: red left, green right, blinking white tail strobe.
  ctx.fillStyle = '#ff3b30';
  ctx.beginPath(); ctx.arc(-150, -8, 4, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#34d17b';
  ctx.beginPath(); ctx.arc(150, -8, 4, 0, Math.PI * 2); ctx.fill();
  if (Math.sin(G.time * 6) > 0.2) {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(0, 48, 3.5, 0, Math.PI * 2); ctx.fill();
  }
  // Floats under the fuselage — this is a seaplane at heart.
  ctx.fillStyle = '#3f6d7a';
  ctx.beginPath();
  ctx.roundRect(-26, 34, 18, 12, 5); ctx.roundRect(8, 34, 18, 12, 5);
  ctx.fill();
  ctx.restore();
}

function projectShadow(G) {
  // The plane's shadow on the sea: straight down, scaled by altitude.
  const rel = 260;
  const s = FOCAL / rel;
  return { x: G.cx + (0 - G.plane.x) * 0.0, y: G.h - 40, s: Math.max(0.2, 1 - G.plane.alt / 320) };
}
