// scenes.js — Aurora Skies: the autopilot and the staged scenes.
// One job: fly the plane hands-free (the title-screen attract mode and
// the screenshot scenes), and place the plane for a composed shot when
// the page is opened with ?shot=cover|rings|runway|storm.

// Steer toward the next objective with PD control: pick the bank that
// turns the nose toward the target and ease off as it lines up, so the
// plane converges instead of seesawing. Same for pitch vs altitude.
export function autopilotSteering(G) {
  const p = G.plane;
  const obj = G.nextObjective;
  if (!obj) return { pitch: 0, roll: 0, throttleDelta: 0.2 };
  const dx = obj.x - p.x;
  const dz = Math.max(60, obj.z - p.z);
  const wantHeading = Math.atan2(dx, dz) * (180 / Math.PI);
  let dh = wantHeading - p.heading;
  dh = ((dh + 180) % 360 + 360) % 360 - 180;
  const desiredBank = Math.max(-42, Math.min(42, dh * 2.0));
  const roll = Math.max(-1, Math.min(1, (desiredBank - p.bank) / 24));
  const wantAlt = obj.kind === 'runway' ? Math.max(28, 40 + dz * 0.16) : obj.alt;
  const altErr = wantAlt - p.alt;
  const desiredPitch = Math.max(-13, Math.min(13, altErr / 12));
  const pitch = Math.max(-1, Math.min(1, (desiredPitch - p.pitch) / 7));
  const wantSpeed = obj.kind === 'runway' && dz < 260 ? 82 : 145;
  const throttleDelta = p.speed < wantSpeed ? 0.5 : p.speed > wantSpeed + 12 ? -0.5 : 0;
  return { pitch, roll, throttleDelta };
}

// Screenshot scenes. Each names a mission, a starting offset along the
// course, and how many seconds of autopilot to fast-forward before the
// first painted frame, so the shot catches the game mid-action.
export const SHOTS = {
  cover: { mission: 'ring', ringIndex: 1, ahead: 520, alt: 210, ff: 2.8 },
  rings: { mission: 'ring', ringIndex: 3, ahead: 620, alt: 300, ff: 3.2 },
  runway: { mission: 'hop', runwayLeg: 0, ahead: 460, alt: 100, ff: 3.0 },
  storm: { mission: 'storm', ringIndex: 2, ahead: 560, alt: 260, ff: 3.0 },
};

export function applyShot(G, name) {
  const shot = SHOTS[name];
  if (!shot) return false;
  G.startMission(shot.mission);
  const p = G.plane;
  if (shot.ringIndex !== undefined) {
    const ring = G.course.rings[shot.ringIndex];
    // Rings behind the starting line can never be crossed: count them as
    // flown past (silently) so the course and the autopilot start clean.
    for (let i = 0; i < shot.ringIndex; i++) G.course.rings[i].missed = true;
    G.course.nextRing = shot.ringIndex;
    p.z = ring.z - shot.ahead;
    p.x = ring.x * 0.35;
    p.alt = shot.alt;
    p.speed = 150;
    p.throttle = 0.72;
  } else if (shot.runwayLeg !== undefined) {
    const isl = G.world.islands.filter((i) => i.runway)[shot.runwayLeg];
    p.z = isl.z - 420 - shot.ahead;
    p.x = isl.x * 0.4;
    p.alt = shot.alt;
    p.speed = 120;
    p.throttle = 0.55;
  }
  return shot.ff;
}
