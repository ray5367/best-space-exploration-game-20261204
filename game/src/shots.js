// Screenshot scenes for ?shot=start|play|planet|end.
// Each scene configures a REAL game state — a surveyed planet, a ship in
// flight, a finished survey — and the normal render path draws it, so the
// screenshots are genuine renders of the game's own code, not mock-ups.

import { CONFIG } from './config.js';
import { surveyedCount, relicsCount, missionComplete } from './world.js';
import { dist, angleTo, fmtTime } from './random.js';

function surveyPlanet(state, key, silent) {
  const planet = state.world.planets.find((p) => p.key === key);
  if (!planet || planet.surveyed) return;
  planet.surveyed = true;
  state.ship.credits += planet.reward;
  if (!silent) state.logLine(`SURVEYED ${planet.name} (+${planet.reward} CR) — ${planet.finding}`, 'good');
}

function collectRelic(state, key, silent) {
  const relic = state.world.relics.find((r) => r.key === key);
  if (!relic || relic.collected) return;
  relic.collected = true;
  state.ship.credits += CONFIG.relicReward;
  if (!silent) state.logLine(`RELIC RECOVERED: ${relic.name} (+${CONFIG.relicReward} CR) — ${relic.blurb}`, 'good');
}

function placeShipNear(state, x, y, angle) {
  const s = state.ship;
  s.x = x; s.y = y;
  s.vx = 0; s.vy = 0;
  s.angle = angle;
  s.thrusting = true;
}

export function applyShot(state, shot, api) {
  // api: { logLine, toast, snapshotStats, restart, launch } from main.js.
  // shots.js borrows logLine so the log panel shows real entries.
  state.logLine = api.logLine;
  const s = state.ship;
  const w = state.world;

  if (shot === 'start') {
    // Title screen over the live system; the ship waits by the Anchorage.
    state.phase = 'title';
    api.logLine('KESTREL DEEP — survey ship of the Second Charting Expedition.');
    api.logLine('Press ENTER to launch. Survey 6 planets, recover 3 relics.');
    return;
  }

  if (shot === 'play') {
    // Mid-expedition: two planets surveyed, one relic aboard, the ship
    // cruising past Tethys with the log telling the story so far.
    state.phase = 'play';
    state.startTime = performance.now();
    surveyPlanet(state, 'cinder');
    surveyPlanet(state, 'tethys');
    collectRelic(state, 'beacon');
    api.logLine('Autopilot off — manual control. Tethys dead ahead.');
    const tethys = w.planets.find((p) => p.key === 'tethys');
    placeShipNear(state, tethys.x - 260, tethys.y + 150, angleTo(tethys.x - 260, tethys.y + 150, tethys.x, tethys.y));
    s.fuel = 71;
    s.hull = 88;
    state.elapsed = 312;
    return;
  }

  if (shot === 'planet') {
    // The survey moment itself: parked at Verdant's edge, scan ring at 65%,
    // three worlds already charted behind us.
    state.phase = 'play';
    state.startTime = performance.now();
    surveyPlanet(state, 'cinder');
    surveyPlanet(state, 'tethys');
    surveyPlanet(state, 'rust');
    const verdant = w.planets.find((p) => p.key === 'verdant');
    placeShipNear(state, verdant.x - (verdant.radius + 120), verdant.y + 40, 0);
    s.fuel = 58;
    s.hull = 100;
    state.elapsed = 742;
    state.scanTarget = { ...verdant, kind: 'planet' };
    state.scanProgress = 0.65;
    state.nearTarget = state.scanTarget;
    api.logLine('Holding survey lock on VERDANT… 65%. Stand by.');
    return;
  }

  if (shot === 'end') {
    // Mission complete: every world surveyed, every relic home.
    state.phase = 'won';
    for (const p of w.planets) surveyPlanet(state, p.key, true);
    for (const r of w.relics) collectRelic(state, r.key, true);
    api.logLine('SURVEY COMPLETE — the chart of Vela Reach is yours.', 'good');
    api.logLine(`Final tally: 6 worlds · 3 relics · ${s.credits} CR banked.`, 'good');
    s.fuel = 22;
    s.hull = 76;
    state.elapsed = 1487;
    state.stats = {
      time: fmtTime(state.elapsed),
      credits: s.credits,
      hull: Math.round(s.hull),
      fuel: Math.round(s.fuel),
      surveyed: surveyedCount(w),
      relics: relicsCount(w),
    };
    const umbra = w.planets.find((p) => p.key === 'umbra');
    placeShipNear(state, umbra.x - 200, umbra.y + 120, angleTo(umbra.x - 200, umbra.y + 120, 0, 0));
    return;
  }

  if (shot === 'lost') {
    // Mission lost: the belt took the ship. Same end screen, other side.
    state.phase = 'lost';
    state.loseReason = 'Hull breached — the Kestrel broke apart in the asteroid belt.';
    surveyPlanet(state, 'cinder');
    surveyPlanet(state, 'tethys');
    api.logLine('Hull strike in the belt (−14). Hull 0%.', 'bad');
    api.logLine('Hull breached — the Kestrel broke apart in the asteroid belt.', 'bad');
    s.fuel = 41;
    s.hull = 0;
    state.elapsed = 689;
    state.stats = {
      time: fmtTime(state.elapsed),
      credits: s.credits,
      hull: 0,
      fuel: Math.round(s.fuel),
      surveyed: surveyedCount(w),
      relics: relicsCount(w),
    };
    const beltA = 1975;
    placeShipNear(state, Math.cos(0.9) * beltA, Math.sin(0.9) * beltA, 0);
    return;
  }

  // Unknown ?shot=: fall back to the title screen.
  state.phase = 'title';
}
