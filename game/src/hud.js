// hud.js — Aurora Skies: the instruments and the HUD.
// One job: draw everything the pilot reads — the digital ALT/SPD/HDG,
// the compass strip, the fuel gauge, the mission banner, and the lit
// instrument cluster (attitude, altimeter, airspeed, throttle, VSI).

import { clamp, STALL_SPEED } from './plane.js';

function panel(ctx, x, y, w, h, r = 12) {
  ctx.save();
  ctx.fillStyle = 'rgba(8, 20, 30, 0.72)';
  ctx.strokeStyle = 'rgba(255, 210, 63, 0.35)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function label(ctx, text, x, y, color = '#9fc6d8', size = 11) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.font = `600 ${size}px system-ui, sans-serif`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(text, x, y);
  ctx.restore();
}

function bigNum(ctx, text, x, y, color = '#ffffff', size = 30) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.font = `700 ${size}px system-ui, sans-serif`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.shadowColor = 'rgba(0,0,0,0.6)';
  ctx.shadowBlur = 4;
  ctx.fillText(text, x, y);
  ctx.restore();
}

export function drawHUD(ctx, G) {
  const p = G.plane;
  const c = G.course;
  const W = G.w, H = G.h;

  // --- Top-left: the three primary readouts, lit amber on dark glass.
  panel(ctx, 14, 14, 300, 92);
  label(ctx, 'ALTITUDE  FT', 28, 36);
  bigNum(ctx, String(Math.round(p.alt)).padStart(4, '0'), 28, 68, p.alt < 60 ? '#ff6b5e' : '#ffffff');
  label(ctx, 'SPEED  KT', 128, 36);
  bigNum(ctx, String(Math.round(p.speed)), 128, 68, p.speed < STALL_SPEED ? '#ff6b5e' : '#7ee787');
  label(ctx, 'HEADING', 216, 36);
  bigNum(ctx, String(Math.round(((p.heading % 360) + 360) % 360)).padStart(3, '0') + '°', 216, 68);

  // --- Compass strip across the top centre.
  const cw = 340, cx0 = W / 2 - cw / 2;
  panel(ctx, cx0, 14, cw, 46, 10);
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(cx0, 14, cw, 46, 10);
  ctx.clip();
  const hdg = ((p.heading % 360) + 360) % 360;
  ctx.fillStyle = '#9fc6d8';
  ctx.font = '600 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  for (let d = -90; d <= 90; d += 10) {
    const deg = ((Math.round(hdg / 10) * 10 + d) % 360 + 360) % 360;
    const x = cx0 + cw / 2 + d * 1.8;
    const major = deg % 30 === 0;
    ctx.strokeStyle = major ? '#ffffff' : 'rgba(255,255,255,0.4)';
    ctx.beginPath();
    ctx.moveTo(x, 50);
    ctx.lineTo(x, major ? 34 : 42);
    ctx.stroke();
    if (major) {
      const name = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' }[deg] || String(deg).padStart(3, '0');
      ctx.fillText(name, x, 28);
    }
  }
  // Centre caret.
  ctx.fillStyle = '#ffd23f';
  ctx.beginPath();
  ctx.moveTo(W / 2 - 6, 14); ctx.lineTo(W / 2 + 6, 14); ctx.lineTo(W / 2, 24);
  ctx.closePath(); ctx.fill();
  ctx.restore();

  // --- Top-right: mission, score, fuel, time.
  panel(ctx, W - 314, 14, 300, 92);
  label(ctx, c.mission.name + '  ·  ' + c.mission.subtitle.toUpperCase(), W - 300, 36, '#ffd23f', 11);
  bigNum(ctx, 'SCORE ' + c.score, W - 300, 68, '#ffffff', 26);
  const obj = G.nextObjective;
  if (obj) {
    const dist = Math.max(0, Math.round((obj.z - p.z) * 1.6));
    label(ctx, (obj.kind === 'ring' ? 'NEXT RING  ' : 'RUNWAY 27  ') + dist + ' m', W - 300, 90, '#9fc6d8', 11);
  }
  // Fuel gauge under the score box.
  const fw = 300, fx = W - 314, fy = 112;
  panel(ctx, fx, fy, fw, 26, 8);
  const fuelW = (fw - 12) * clamp(p.fuel / 100, 0, 1);
  ctx.fillStyle = p.fuel < 25 ? '#ff6b5e' : p.fuel < 50 ? '#ffb347' : '#7ee787';
  ctx.beginPath();
  ctx.roundRect(fx + 6, fy + 6, Math.max(2, fuelW), 14, 5);
  ctx.fill();
  label(ctx, 'FUEL ' + Math.round(p.fuel) + '%', fx + 10, fy + 17, '#06222e', 10);
  if (p.fuel < 25) {
    ctx.save();
    ctx.fillStyle = Math.sin(G.time * 8) > 0 ? '#ff6b5e' : '#ffffff';
    ctx.font = '700 12px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText('LOW FUEL — FLY A RING', fx + fw - 10, fy + 17);
    ctx.restore();
  }
  if (c.timeLeft > 0) {
    label(ctx, 'TIME  ' + Math.floor(c.timeLeft / 60) + ':' + String(Math.floor(c.timeLeft % 60)).padStart(2, '0'), W - 300, 150, c.timeLeft < 30 ? '#ff6b5e' : '#ffffff', 13);
  }

  // --- Bottom instrument cluster: attitude, altimeter, airspeed, VSI, throttle.
  const iy = H - 118;
  drawAttitude(ctx, G, 86, iy + 52, 52);
  drawDial(ctx, G, 218, iy + 52, 52, 'ALT', p.alt, 0, 1500, (v) => String(Math.round(v)));
  drawDial(ctx, G, 330, iy + 52, 52, 'SPD', p.speed, 0, 220, (v) => String(Math.round(v)));
  drawDial(ctx, G, 442, iy + 52, 52, 'VSI', clamp(p.vspeed / 60, -20, 20), -20, 20, (v) => (v >= 0 ? '+' : '') + Math.round(v));
  // Throttle lever on the right of the cluster.
  panel(ctx, 512, iy + 8, 150, 92);
  label(ctx, 'THROTTLE', 526, iy + 30);
  const tx = 530, ty = iy + 40, th = 52;
  ctx.fillStyle = 'rgba(255,255,255,0.15)';
  ctx.beginPath();
  ctx.roundRect(tx, ty, 12, th, 6);
  ctx.fill();
  ctx.fillStyle = '#ffd23f';
  const thH = th * clamp(p.throttle, 0, 1);
  ctx.beginPath();
  ctx.roundRect(tx, ty + th - thH, 12, thH, 6);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.roundRect(tx - 4, ty + th - thH - 4, 20, 8, 3);
  ctx.fill();
  bigNum(ctx, Math.round(p.throttle * 100) + '%', 556, iy + 62, '#ffffff', 22);
  label(ctx, 'W/S or wheel', 556, iy + 84, '#9fc6d8', 10);

  // --- Centre messages (ring scored, warnings, mission end).
  if (G.message && G.time < G.message.until) {
    const tone = { good: '#7ee787', warn: '#ffb347', bad: '#ff6b5e' }[G.message.tone] || '#ffffff';
    ctx.save();
    ctx.font = '700 26px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.shadowColor = 'rgba(0,0,0,0.7)';
    ctx.shadowBlur = 8;
    ctx.fillStyle = tone;
    ctx.fillText(G.message.text, W / 2, 168);
    ctx.restore();
  }
  // Stall warning.
  if (p.speed < STALL_SPEED && G.phase === 'flying') {
    ctx.save();
    ctx.fillStyle = Math.sin(G.time * 10) > 0 ? '#ff6b5e' : '#ffffff';
    ctx.font = '700 20px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('STALL — NOSE DOWN, THROTTLE UP', W / 2, 200);
    ctx.restore();
  }
  // Flight-path marker at screen centre.
  ctx.save();
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(G.cx, G.h - 250, 9, 0, Math.PI * 2);
  ctx.moveTo(G.cx - 16, G.h - 250); ctx.lineTo(G.cx - 9, G.h - 250);
  ctx.moveTo(G.cx + 9, G.h - 250); ctx.lineTo(G.cx + 16, G.h - 250);
  ctx.moveTo(G.cx, G.h - 266); ctx.lineTo(G.cx, G.h - 259);
  ctx.stroke();
  ctx.restore();
}

function drawAttitude(ctx, G, x, y, r) {
  const p = G.plane;
  panel(ctx, x - r - 14, y - r - 14, r * 2 + 28, r * 2 + 28);
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.clip();
  // Sky / ground ball, rotated by bank, shifted by pitch.
  ctx.translate(x, y);
  ctx.rotate((-p.bank * Math.PI) / 180);
  const pitchPx = clamp(p.pitch, -20, 20) * 2.2;
  ctx.fillStyle = '#3d9bd6';
  ctx.fillRect(-r - 2, -r - 2 - pitchPx, r * 2 + 4, r + 2 + pitchPx);
  ctx.fillStyle = '#8a5a2b';
  ctx.fillRect(-r - 2, -pitchPx, r * 2 + 4, r + 2 + pitchPx);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-r, -pitchPx);
  ctx.lineTo(r, -pitchPx);
  ctx.stroke();
  ctx.restore();
  // Fixed wings of the symbol.
  ctx.save();
  ctx.strokeStyle = '#ffd23f';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x - r + 4, y); ctx.lineTo(x - 8, y);
  ctx.moveTo(x + 8, y); ctx.lineTo(x + r - 4, y);
  ctx.stroke();
  ctx.fillStyle = '#ffd23f';
  ctx.beginPath();
  ctx.arc(x, y, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  label(ctx, 'ATTITUDE', x - r, y + r + 10, '#9fc6d8', 9);
}

function drawDial(ctx, G, x, y, r, name, value, min, max, fmt) {
  const frac = clamp((value - min) / (max - min), 0, 1);
  panel(ctx, x - r - 14, y - r - 14, r * 2 + 28, r * 2 + 28);
  ctx.save();
  // Lit dial face.
  const face = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, 4, x, y, r);
  face.addColorStop(0, '#1c323f');
  face.addColorStop(1, '#0a1a24');
  ctx.fillStyle = face;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#ffd23f';
  ctx.lineWidth = 2;
  ctx.stroke();
  // Ticks.
  for (let i = 0; i <= 10; i++) {
    const a = (-225 + i * 27) * (Math.PI / 180);
    const major = i % 5 === 0;
    ctx.strokeStyle = major ? '#ffffff' : 'rgba(255,255,255,0.45)';
    ctx.lineWidth = major ? 2 : 1;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * (r - (major ? 10 : 6)), y + Math.sin(a) * (r - (major ? 10 : 6)));
    ctx.lineTo(x + Math.cos(a) * (r - 2), y + Math.sin(a) * (r - 2));
    ctx.stroke();
  }
  // Needle.
  const na = (-225 + frac * 270) * (Math.PI / 180);
  ctx.strokeStyle = '#ff6b5e';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + Math.cos(na) * (r - 8), y + Math.sin(na) * (r - 8));
  ctx.stroke();
  ctx.fillStyle = '#ffd23f';
  ctx.beginPath();
  ctx.arc(x, y, 4, 0, Math.PI * 2);
  ctx.fill();
  // Digital readout under the needle.
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(fmt(value), x, y + r * 0.62);
  ctx.restore();
  label(ctx, name, x - r, y + r + 10, '#9fc6d8', 9);
}

// Title screen: the game name, mission cards, and how to fly.
export function drawTitle(ctx, G) {
  const W = G.w, H = G.h;
  ctx.save();
  ctx.fillStyle = 'rgba(4, 18, 28, 0.45)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.shadowColor = 'rgba(0,0,0,0.8)';
  ctx.shadowBlur = 12;
  ctx.font = '800 64px system-ui, sans-serif';
  ctx.fillText('AURORA SKIES', W / 2, 150);
  ctx.font = '600 24px system-ui, sans-serif';
  ctx.fillStyle = '#ffd23f';
  ctx.fillText('— Island Hopper · a bush-plane flight game —', W / 2, 190);
  ctx.shadowBlur = 0;
  // Mission cards.
  const cards = ['ring', 'hop', 'storm'];
  const cw = 300, gap = 24;
  const x0 = W / 2 - (cw * 3 + gap * 2) / 2;
  cards.forEach((id, i) => {
    const m = G.missionDefs[id];
    const x = x0 + i * (cw + gap);
    const y = 250;
    const sel = G.selectedMission === id;
    ctx.fillStyle = sel ? 'rgba(255,210,63,0.92)' : 'rgba(8,20,30,0.78)';
    ctx.strokeStyle = sel ? '#ffffff' : 'rgba(255,210,63,0.5)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(x, y, cw, 150, 14);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = sel ? '#1a2a12' : '#ffffff';
    ctx.font = '800 22px system-ui, sans-serif';
    ctx.fillText((i + 1) + ' · ' + m.name, W / 2 + (x + cw / 2 - W / 2), y + 38);
    ctx.font = '600 15px system-ui, sans-serif';
    ctx.fillStyle = sel ? '#3a4a1a' : '#ffd23f';
    ctx.fillText(m.subtitle, x + cw / 2, y + 66);
    ctx.font = '400 13px system-ui, sans-serif';
    ctx.fillStyle = sel ? '#2c3a20' : '#cfe6ef';
    wrapText(ctx, m.brief, x + cw / 2, y + 92, cw - 28, 18);
  });
  ctx.fillStyle = '#ffffff';
  ctx.font = '600 18px system-ui, sans-serif';
  ctx.fillText('Press 1 / 2 / 3 to choose, ENTER to fly', W / 2, 448);
  ctx.font = '400 16px system-ui, sans-serif';
  ctx.fillStyle = '#cfe6ef';
  ctx.fillText('↑ ↓ pitch      ← → bank & turn      W / S throttle      mouse steers too', W / 2, 480);
  ctx.fillText('Fly the rings, mind your fuel, land gently on runway 27.', W / 2, 508);
  ctx.restore();
}

function wrapText(ctx, text, x, y, maxW, lh) {
  const words = text.split(' ');
  let line = '';
  let yy = y;
  for (const w of words) {
    const test = line ? line + ' ' + w : w;
    if (ctx.measureText(test).width > maxW && line) {
      ctx.fillText(line, x, yy);
      line = w;
      yy += lh;
    } else line = test;
  }
  if (line) ctx.fillText(line, x, yy);
}

// End screens: mission done, crashed, or out of time.
export function drawEndCard(ctx, G, title, lines) {
  const W = G.w, H = G.h;
  ctx.save();
  ctx.fillStyle = 'rgba(4, 18, 28, 0.55)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.shadowColor = 'rgba(0,0,0,0.8)';
  ctx.shadowBlur = 10;
  ctx.font = '800 52px system-ui, sans-serif';
  ctx.fillText(title, W / 2, H / 2 - 60);
  ctx.shadowBlur = 0;
  ctx.font = '600 22px system-ui, sans-serif';
  ctx.fillStyle = '#ffd23f';
  lines.forEach((ln, i) => ctx.fillText(ln, W / 2, H / 2 - 10 + i * 34));
  ctx.font = '400 17px system-ui, sans-serif';
  ctx.fillStyle = '#cfe6ef';
  ctx.fillText('Press ENTER to fly again · 1 / 2 / 3 to change mission', W / 2, H / 2 + 110);
  ctx.restore();
}
