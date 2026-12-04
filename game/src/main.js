// KESTREL DEEP — game loop, physics, surveying, docking and the shop.
// The state machine: title -> play <-> paused -> won | lost. Everything the
// player can do is decided here; render.js only draws it.

import { CONFIG } from './config.js';
import { buildWorld, updateWorld, surveyedCount, relicsCount, missionComplete } from './world.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { drawWorld, drawTitle, drawPause, drawEnd } from './render.js';
import { clamp, dist, angleTo, angleDiff, fmtTime } from './random.js';
import { applyShot } from './shots.js';

const params = new URLSearchParams(location.search);
const SEED = Number.parseInt(params.get('seed') || '7', 10) || 7;
const SHOT = params.get('shot') || '';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const input = createInput(canvas);
const audio = createAudio();

const hud = {
  credits: document.getElementById('hud-credits'),
  fuel: document.getElementById('hud-fuel'),
  fuelBar: document.getElementById('hud-fuel-bar'),
  hull: document.getElementById('hud-hull'),
  hullBar: document.getElementById('hud-hull-bar'),
  science: document.getElementById('hud-science'),
  time: document.getElementById('hud-time'),
  log: document.getElementById('log'),
  toast: document.getElementById('toast'),
  shop: document.getElementById('shop'),
  status: document.getElementById('status'),
};

const state = {
  phase: 'title',
  world: buildWorld(SEED),
  ship: null,
  camera: { x: 0, y: 0 },
  autopilot: null,
  scanTarget: null,
  scanProgress: 0,
  nearTarget: null,
  docked: false,
  loseReason: '',
  stats: { time: '00:00', credits: 0, hull: 100, fuel: 100, surveyed: 0, relics: 0 },
  startTime: 0,
  elapsed: 0,
  damageCooldown: 0,
  view: { w: 0, h: 0, scale: 1 },
};

function newShip() {
  const st = state.world.station;
  return {
    x: st.x + 120, y: st.y + 120,
    vx: 0, vy: 0,
    angle: angleTo(st.x + 120, st.y + 120, 0, 0),
    fuel: CONFIG.fuelCapacity,
    hull: CONFIG.hullMax,
    credits: CONFIG.startCredits,
    thrusting: false,
    upgrades: { tank: false, shield: false, scanner: false },
  };
}

state.ship = newShip();

function logLine(text, kind) {
  const li = document.createElement('li');
  if (kind) li.className = kind;
  li.textContent = text;
  hud.log.prepend(li);
  while (hud.log.children.length > 8) hud.log.lastChild.remove();
  hud.status.textContent = text;
}

let toastTimer = null;
function toast(text) {
  hud.toast.textContent = text;
  hud.toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => hud.toast.classList.remove('show'), 2600);
}

function maxFuel() {
  return CONFIG.fuelCapacity + (state.ship.upgrades.tank ? CONFIG.upgradeTankBonus : 0);
}
function scanRange() {
  return CONFIG.scanRange + (state.ship.upgrades.scanner ? CONFIG.upgradeScannerBonus : 0);
}

function nearestInteractable() {
  const s = state.ship;
  const w = state.world;
  let best = null, bestD = Infinity;
  const consider = (obj, kind, range) => {
    const d = dist(s.x, s.y, obj.x, obj.y) - obj.radius;
    if (d < range && d < bestD) { bestD = d; best = { ...obj, kind }; }
  };
  for (const p of w.planets) if (!p.surveyed) consider(p, 'planet', scanRange());
  for (const r of w.relics) if (!r.collected) consider(r, 'relic', CONFIG.relicRange);
  consider(w.station, 'station', CONFIG.dockRange);
  return best;
}

function startSurvey(target) {
  state.scanTarget = target;
  state.scanProgress = 0;
}

function finishSurvey(target) {
  const planet = state.world.planets.find((p) => p.key === target.key);
  if (!planet || planet.surveyed) return;
  planet.surveyed = true;
  state.ship.credits += planet.reward;
  audio.scanDone();
  logLine(`SURVEYED ${planet.name} (+${planet.reward} CR) — ${planet.finding}`, 'good');
  toast(`${planet.name} surveyed — ${planet.finding}`);
  state.scanTarget = null;
  state.scanProgress = 0;
  checkWin();
}

function collectRelic(target) {
  const relic = state.world.relics.find((r) => r.key === target.key);
  if (!relic || relic.collected) return;
  relic.collected = true;
  state.ship.credits += CONFIG.relicReward;
  audio.pickup();
  logLine(`RELIC RECOVERED: ${relic.name} (+${CONFIG.relicReward} CR) — ${relic.blurb}`, 'good');
  toast(`${relic.name} recovered`);
  checkWin();
}

function checkWin() {
  if (state.phase === 'play' && missionComplete(state.world)) {
    state.phase = 'won';
    state.stats = snapshotStats();
    audio.win();
    audio.stopThrust();
    logLine('SURVEY COMPLETE — the chart of Vela Reach is yours.', 'good');
  }
}

function lose(reason) {
  if (state.phase !== 'play') return;
  state.phase = 'lost';
  state.loseReason = reason;
  state.stats = snapshotStats();
  logLine(reason, 'bad');
  audio.lose();
  audio.stopThrust();
}

function snapshotStats() {
  return {
    time: fmtTime(state.elapsed),
    credits: state.ship.credits,
    hull: Math.max(0, Math.round(state.ship.hull)),
    fuel: Math.max(0, Math.round(state.ship.fuel)),
    surveyed: surveyedCount(state.world),
    relics: relicsCount(state.world),
  };
}

function dock() {
  state.docked = true;
  state.autopilot = null;
  state.ship.vx = 0; state.ship.vy = 0;
  audio.dock();
  logLine('Docked at Wayfarer Anchorage. Fuel, repairs and upgrades available.');
  renderShop();
  hud.shop.classList.add('show');
}

function undock() {
  state.docked = false;
  hud.shop.classList.remove('show');
  logLine('Undocked. The Reach is open.');
}

function buyFuel() {
  const s = state.ship;
  const need = maxFuel() - s.fuel;
  if (need <= 0.5) { toast('Tanks already full.'); return; }
  const cost = Math.ceil(need * CONFIG.refuelCostPerUnit);
  if (s.credits < cost) { audio.denied(); toast(`Not enough credits — refuel costs ${cost} CR.`); return; }
  s.credits -= cost;
  s.fuel = maxFuel();
  audio.buy();
  logLine(`Refuelled to ${Math.round(s.fuel)} (−${cost} CR).`);
  renderShop();
}

function buyRepair() {
  const s = state.ship;
  const need = CONFIG.hullMax - s.hull;
  if (need <= 0.5) { toast('Hull already at 100%.'); return; }
  const cost = Math.ceil(need * CONFIG.repairCostPerUnit);
  if (s.credits < cost) { audio.denied(); toast(`Not enough credits — repairs cost ${cost} CR.`); return; }
  s.credits -= cost;
  s.hull = CONFIG.hullMax;
  audio.buy();
  logLine(`Hull repaired to 100% (−${cost} CR).`);
  renderShop();
}

function buyUpgrade(kind) {
  const s = state.ship;
  const defs = {
    tank: { cost: CONFIG.upgradeTankCost, name: 'Extended Tanks (+50 fuel)' },
    shield: { cost: CONFIG.upgradeShieldCost, name: 'Ablative Shield (half asteroid damage)' },
    scanner: { cost: CONFIG.upgradeScannerCost, name: 'Long-Range Scanner (+90 scan range)' },
  };
  const def = defs[kind];
  if (s.upgrades[kind]) { toast(`${def.name} — already installed.`); return; }
  if (s.credits < def.cost) { audio.denied(); toast(`Not enough credits — ${def.name} costs ${def.cost} CR.`); return; }
  s.credits -= def.cost;
  s.upgrades[kind] = true;
  if (kind === 'tank') s.fuel = maxFuel();
  audio.buy();
  logLine(`Installed: ${def.name} (−${def.cost} CR).`, 'good');
  renderShop();
}

function renderShop() {
  const s = state.ship;
  const fuelCost = Math.ceil((maxFuel() - s.fuel) * CONFIG.refuelCostPerUnit);
  const repCost = Math.ceil((CONFIG.hullMax - s.hull) * CONFIG.repairCostPerUnit);
  document.getElementById('shop-fuel').textContent = `Refuel — ${fuelCost} CR`;
  document.getElementById('shop-repair').textContent = `Repair hull — ${repCost} CR`;
  document.getElementById('shop-tank').textContent = s.upgrades.tank ? 'Extended Tanks — INSTALLED' : `Extended Tanks (+50 fuel) — ${CONFIG.upgradeTankCost} CR`;
  document.getElementById('shop-shield').textContent = s.upgrades.shield ? 'Ablative Shield — INSTALLED' : `Ablative Shield — ${CONFIG.upgradeShieldCost} CR`;
  document.getElementById('shop-scanner').textContent = s.upgrades.scanner ? 'Long-Range Scanner — INSTALLED' : `Long-Range Scanner — ${CONFIG.upgradeScannerCost} CR`;
  document.getElementById('shop-credits').textContent = `${s.credits} CR`;
}

function restart() {
  state.world = buildWorld(SEED);
  state.ship = newShip();
  state.camera.x = state.ship.x;
  state.camera.y = state.ship.y;
  state.autopilot = null;
  state.scanTarget = null;
  state.scanProgress = 0;
  state.nearTarget = null;
  state.docked = false;
  state.loseReason = '';
  state.elapsed = 0;
  state.startTime = performance.now();
  hud.log.innerHTML = '';
  hud.shop.classList.remove('show');
  state.phase = 'play';
  logLine('Expedition launched. Survey 6 planets, recover 3 relics.');
  logLine('Wayfarer Anchorage sells fuel, repairs and upgrades — dock with E.');
}

function launch() {
  audio.unlock();
  restart();
}

// ---- Input handling per phase ----

function handleTitleInput() {
  if (input.wasPressed('confirm') || input.consumeClick()) launch();
}

function handleEndInput() {
  if (input.wasPressed('restart') || input.consumeClick()) {
    state.phase = 'title';
  }
}

function handlePlayInput(dt) {
  const s = state.ship;
  if (input.wasPressed('pause') || input.wasPressed('escape')) {
    if (state.docked) undock();
    else { state.phase = 'paused'; audio.stopThrust(); }
    return;
  }
  if (input.wasPressed('mute')) {
    const m = audio.toggleMute();
    toast(m ? 'Sound off.' : 'Sound on.');
  }
  if (state.docked) {
    if (input.wasPressed('interact') || input.wasPressed('escape')) undock();
    if (input.wasPressed('buy1')) buyUpgrade('tank');
    if (input.wasPressed('buy2')) buyUpgrade('shield');
    if (input.wasPressed('buy3')) buyUpgrade('scanner');
    return;
  }

  // Steering.
  let turning = 0;
  if (input.isDown('left')) turning -= 1;
  if (input.isDown('right')) turning += 1;
  const thrusting = input.isDown('up');
  if (turning !== 0) {
    s.angle += turning * CONFIG.turnRate * dt;
    state.autopilot = null;
  }
  if (thrusting) state.autopilot = null;
  if (input.isDown('down') || input.isDown('brake')) {
    const sp = Math.hypot(s.vx, s.vy);
    if (sp > 0) {
      const f = Math.min(1, (CONFIG.brakeRate * dt) / sp);
      s.vx -= s.vx * f;
      s.vy -= s.vy * f;
    }
    state.autopilot = null;
  }

  // Autopilot: click anywhere to fly there.
  if (input.consumeClick()) {
    const rect = canvas.getBoundingClientRect();
    const wx = state.camera.x + (input.mouse.x - rect.width / 2) / state.view.scale;
    const wy = state.camera.y + (input.mouse.y - rect.height / 2) / state.view.scale;
    state.autopilot = { x: wx, y: wy };
    toast('Autopilot set — click again or steer to cancel.');
  }

  if (state.autopilot) {
    const ap = state.autopilot;
    const d = dist(s.x, s.y, ap.x, ap.y);
    if (d < 36) {
      state.autopilot = null;
    } else {
      const want = angleTo(s.x, s.y, ap.x, ap.y);
      const diff = angleDiff(s.angle, want);
      s.angle += clamp(diff, -CONFIG.autopilotTurn * dt, CONFIG.autopilotTurn * dt);
      if (Math.abs(diff) < 0.5) {
        s.vx += Math.cos(s.angle) * CONFIG.thrustAccel * CONFIG.autopilotThrust * dt;
        s.vy += Math.sin(s.angle) * CONFIG.thrustAccel * CONFIG.autopilotThrust * dt;
        s.thrusting = true;
      } else s.thrusting = false;
    }
  }

  if (thrusting && s.fuel > 0) {
    s.vx += Math.cos(s.angle) * CONFIG.thrustAccel * dt;
    s.vy += Math.sin(s.angle) * CONFIG.thrustAccel * dt;
    s.thrusting = true;
  } else if (!state.autopilot) {
    s.thrusting = false;
  }

  // Interact: survey / relic / dock. The press is edge-triggered and read
  // once per frame, so a quick tap still lands even if the key is already
  // up by the time this frame runs.
  const interactPressed = input.wasPressed('interact');
  state.nearTarget = nearestInteractable();
  const near = state.nearTarget;
  if (near) {
    if (near.kind === 'planet') {
      if (input.isDown('interact')) {
        if (!state.scanTarget || state.scanTarget.key !== near.key) startSurvey(near);
      }
    } else if (interactPressed) {
      if (near.kind === 'relic') collectRelic(near);
      else if (near.kind === 'station') dock();
    }
  }
  if (state.scanTarget && (!near || near.key !== state.scanTarget.key)) {
    state.scanTarget = null;
    state.scanProgress = 0;
  }
  if (state.scanTarget && input.isDown('interact')) {
    state.scanProgress += dt / CONFIG.scanTime;
    if (Math.floor(state.scanProgress * 10) !== Math.floor((state.scanProgress - dt / CONFIG.scanTime) * 10)) audio.scanTick();
    if (state.scanProgress >= 1) finishSurvey(state.scanTarget);
  }
}

// ---- Simulation step ----

function step(dt) {
  updateWorld(state.world, dt);
  if (state.phase !== 'play') return;
  const s = state.ship;
  state.elapsed += dt;

  // Fuel burn.
  const burn = (s.thrusting ? CONFIG.fuelBurnThrust : 0) + CONFIG.fuelBurnIdle;
  if (!state.docked) s.fuel = Math.max(0, s.fuel - burn * dt);

  // Motion + drag + speed cap.
  s.x += s.vx * dt;
  s.y += s.vy * dt;
  const damp = Math.max(0, 1 - CONFIG.drag * dt);
  s.vx *= damp;
  s.vy *= damp;
  const sp = Math.hypot(s.vx, s.vy);
  if (sp > CONFIG.maxSpeed) {
    s.vx = (s.vx / sp) * CONFIG.maxSpeed;
    s.vy = (s.vy / sp) * CONFIG.maxSpeed;
  }
  // Soft world edge.
  const r = Math.hypot(s.x, s.y);
  if (r > CONFIG.worldRadius) {
    const nx = s.x / r, ny = s.y / r;
    s.x = nx * CONFIG.worldRadius;
    s.y = ny * CONFIG.worldRadius;
    const dot = s.vx * nx + s.vy * ny;
    if (dot > 0) { s.vx -= dot * nx * 1.6; s.vy -= dot * ny * 1.6; }
    toast('Edge of the charted Reach — turn back.');
  }

  // Asteroid collisions.
  state.damageCooldown = Math.max(0, state.damageCooldown - dt);
  for (const a of state.world.asteroids) {
    const d = dist(s.x, s.y, a.x, a.y);
    if (d < a.radius + CONFIG.shipRadius && state.damageCooldown <= 0) {
      const dmg = CONFIG.asteroidDamage * (s.upgrades.shield ? CONFIG.upgradeShieldFactor : 1);
      s.hull = Math.max(0, s.hull - dmg);
      state.damageCooldown = CONFIG.asteroidDamageCooldown;
      audio.damage();
      const push = angleTo(a.x, a.y, s.x, s.y);
      s.vx += Math.cos(push) * 180;
      s.vy += Math.sin(push) * 180;
      logLine(`Hull strike in the belt (−${Math.round(dmg)}). Hull ${Math.round(s.hull)}%.`, 'bad');
      if (s.hull <= 0) { lose('Hull breached — the Kestrel broke apart in the asteroid belt.'); return; }
    }
  }

  // Star heat: flying into the star is fatal.
  if (dist(s.x, s.y, 0, 0) < state.world.star.radius + 30) {
    lose('Too close to Vela Prime — the Kestrel burned in the corona.');
    return;
  }

  if (s.fuel <= 0 && !state.docked) {
    lose('Out of fuel, adrift between the stars. The Anchorage was so close.');
    return;
  }

  // Thrust hum follows the ship.
  if (s.thrusting) audio.startThrust(); else audio.stopThrust();

  // Camera follows.
  state.camera.x += (s.x - state.camera.x) * Math.min(1, dt * 4);
  state.camera.y += (s.y - state.camera.y) * Math.min(1, dt * 4);
}

// ---- HUD ----

function updateHud() {
  const s = state.ship;
  hud.credits.textContent = `${s.credits} CR`;
  hud.fuel.textContent = `${Math.round(s.fuel)} / ${maxFuel()}`;
  hud.fuelBar.style.width = `${clamp((s.fuel / maxFuel()) * 100, 0, 100)}%`;
  hud.fuelBar.classList.toggle('low', s.fuel < 25);
  hud.hull.textContent = `${Math.round(s.hull)}%`;
  hud.hullBar.style.width = `${clamp(s.hull, 0, 100)}%`;
  hud.hullBar.classList.toggle('low', s.hull < 35);
  hud.science.textContent = `◈ ${surveyedCount(state.world)}/6  ◆ ${relicsCount(state.world)}/3`;
  hud.time.textContent = fmtTime(state.elapsed);
}

// ---- Main loop ----

function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = window.innerWidth, h = window.innerHeight;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  canvas.style.width = `${w}px`;
  canvas.style.height = `${h}px`;
  state.view.w = w;
  state.view.h = h;
  state.view.scale = Math.max(0.55, Math.min(1.15, Math.min(w / 1280, h / 720)));
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', resize);
resize();

state.camera.x = state.ship.x;
state.camera.y = state.ship.y;

let last = performance.now();
function frame(now) {
  const dt = clamp((now - last) / 1000, 0, 0.05);
  last = now;
  if (state.phase === 'title') handleTitleInput();
  else if (state.phase === 'paused') {
    if (input.wasPressed('pause') || input.wasPressed('escape') || input.wasPressed('confirm')) state.phase = 'play';
    if (input.wasPressed('restart')) restart();
  } else if (state.phase === 'won' || state.phase === 'lost') handleEndInput();
  else if (state.phase === 'play') handlePlayInput(dt);

  step(dt);
  drawWorld(ctx, state, state.view);
  if (state.phase === 'title') drawTitle(ctx, state.view.w, state.view.h);
  else if (state.phase === 'paused') drawPause(ctx, state.view.w, state.view.h);
  else if (state.phase === 'won' || state.phase === 'lost') drawEnd(ctx, state.view.w, state.view.h, state);
  updateHud();
  requestAnimationFrame(frame);
}

// Shop buttons (mouse users).
document.getElementById('shop-fuel').addEventListener('click', buyFuel);
document.getElementById('shop-repair').addEventListener('click', buyRepair);
document.getElementById('shop-tank').addEventListener('click', () => buyUpgrade('tank'));
document.getElementById('shop-shield').addEventListener('click', () => buyUpgrade('shield'));
document.getElementById('shop-scanner').addEventListener('click', () => buyUpgrade('scanner'));
document.getElementById('shop-undock').addEventListener('click', undock);

// Screenshot scenes (?shot=start|play|planet|end) render a real game state
// through the same code path as play; see shots.js.
if (SHOT) {
  applyShot(state, SHOT, { logLine, toast, snapshotStats, restart, launch });
  state.camera.x = state.ship.x;
  state.camera.y = state.ship.y;
} else {
  logLine('KESTREL DEEP — survey ship of the Second Charting Expedition.');
  logLine('Press ENTER to launch. Survey 6 planets, recover 3 relics.');
}

window.__kestrel = state;
requestAnimationFrame(frame);
