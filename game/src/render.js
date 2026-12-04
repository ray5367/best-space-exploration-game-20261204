// All canvas drawing for Kestrel Deep: the starfield, the system, the ship,
// the minimap and the full-screen overlays (title, pause, victory, defeat).
// The HUD's text (credits, fuel, log) lives in the DOM; this file draws only
// what belongs on the canvas.

import { CONFIG } from './config.js';
import { clamp, dist } from './random.js';

function circle(ctx, x, y, r) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

function ring(ctx, x, y, r, width, color) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.lineWidth = width;
  ctx.strokeStyle = color;
  ctx.stroke();
}

function label(ctx, text, x, y, color, size, weight) {
  ctx.font = `${weight || 600} ${size || 12}px "Segoe UI", system-ui, sans-serif`;
  ctx.fillStyle = color || '#cfe3ff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y);
}

export function drawWorld(ctx, state, view) {
  const { world, ship, phase } = state;
  const { w, h } = view;
  const cam = state.camera;
  const scale = view.scale;

  ctx.save();
  ctx.fillStyle = '#04060f';
  ctx.fillRect(0, 0, w, h);

  // Parallax starfield: three layers drifting at different rates.
  const layers = [0.15, 0.35, 0.6];
  for (let li = 0; li < 3; li++) {
    const par = layers[li];
    ctx.save();
    ctx.translate(w / 2 - cam.x * par * scale, h / 2 - cam.y * par * scale);
    for (const s of world.stars[li]) {
      const tw = 0.55 + 0.45 * Math.sin(world.time * 1.5 + s.tw);
      ctx.globalAlpha = tw * (0.5 + li * 0.2);
      ctx.fillStyle = s.warm ? '#ffd9a0' : '#dfe9ff';
      circle(ctx, s.x * scale, s.y * scale, s.r * scale);
    }
    ctx.restore();
  }
  ctx.globalAlpha = 1;

  // World space.
  ctx.save();
  ctx.translate(w / 2 - cam.x * scale, h / 2 - cam.y * scale);
  ctx.scale(scale, scale);

  // Orbit guides.
  ctx.lineWidth = 1 / scale;
  for (const p of world.planets) {
    ctx.beginPath();
    ctx.arc(0, 0, p.orbit, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(120,150,210,0.16)';
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.arc(0, 0, 1975, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(160,140,110,0.14)';
  ctx.stroke();

  drawStar(ctx, world);
  for (const p of world.planets) drawPlanet(ctx, p, world.time);
  drawStation(ctx, world.station, world.time);
  for (const r of world.relics) drawRelic(ctx, r, world.time);
  for (const a of world.asteroids) drawAsteroid(ctx, a);
  drawAutopilot(ctx, state);
  drawShip(ctx, ship, state);

  // Scan ring around the current target.
  if (state.scanTarget && state.scanProgress > 0) {
    const t = state.scanTarget;
    const R = t.radius + 26;
    ctx.beginPath();
    ctx.arc(t.x, t.y, R, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * state.scanProgress);
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#7ce0ff';
    ctx.stroke();
    ring(ctx, t.x, t.y, R + 8, 1.5, 'rgba(124,224,255,0.35)');
    label(ctx, 'SURVEYING…', t.x, t.y - R - 36, '#7ce0ff', 13);
  }

  // Interaction hint ring on the nearest scannable body.
  if (state.nearTarget && phase === 'play' && !state.scanTarget) {
    const t = state.nearTarget;
    ring(ctx, t.x, t.y, t.radius + 14, 1.5, 'rgba(124,224,255,0.8)');
    label(ctx, '[E] ' + (t.kind === 'relic' ? 'RECOVER RELIC' : t.kind === 'station' ? 'DOCK' : 'SURVEY'), t.x, t.y - t.radius - 22, '#aee9ff', 12);
  }

  ctx.restore();

  drawMinimap(ctx, state, view);
  drawVignette(ctx, w, h);
}

function drawStar(ctx, world) {
  const s = world.star;
  const glow = ctx.createRadialGradient(s.x, s.y, 10, s.x, s.y, 320);
  glow.addColorStop(0, 'rgba(255,236,180,0.9)');
  glow.addColorStop(0.35, 'rgba(255,190,90,0.45)');
  glow.addColorStop(1, 'rgba(255,150,40,0)');
  ctx.fillStyle = glow;
  circle(ctx, s.x, s.y, 320);
  const body = ctx.createRadialGradient(s.x - 30, s.y - 30, 10, s.x, s.y, s.radius);
  body.addColorStop(0, '#fff7d6');
  body.addColorStop(0.6, '#ffc85e');
  body.addColorStop(1, '#ff8c2e');
  ctx.fillStyle = body;
  circle(ctx, s.x, s.y, s.radius);
  label(ctx, 'VELA PRIME', s.x, s.y + s.radius + 20, '#ffd9a0', 13);
}

function drawPlanet(ctx, p, time) {
  // Atmosphere halo.
  const halo = ctx.createRadialGradient(p.x, p.y, p.radius * 0.8, p.x, p.y, p.radius * 1.5);
  halo.addColorStop(0, p.color + '44');
  halo.addColorStop(1, p.color + '00');
  ctx.fillStyle = halo;
  circle(ctx, p.x, p.y, p.radius * 1.5);
  // Body with a light-side gradient.
  const g = ctx.createRadialGradient(p.x - p.radius * 0.4, p.y - p.radius * 0.4, p.radius * 0.1, p.x, p.y, p.radius);
  g.addColorStop(0, p.color);
  g.addColorStop(0.75, p.dark);
  g.addColorStop(1, '#0a0d18');
  ctx.fillStyle = g;
  circle(ctx, p.x, p.y, p.radius);
  // Surface bands, slowly rotating.
  ctx.save();
  ctx.beginPath();
  ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
  ctx.clip();
  ctx.strokeStyle = 'rgba(255,255,255,0.10)';
  ctx.lineWidth = 3;
  for (let i = -2; i <= 2; i++) {
    const y = p.y + i * p.radius * 0.42 + Math.sin(p.spin + i) * 4;
    ctx.beginPath();
    ctx.moveTo(p.x - p.radius, y);
    ctx.quadraticCurveTo(p.x, y + Math.sin(p.spin * 2 + i * 2) * 8, p.x + p.radius, y);
    ctx.stroke();
  }
  ctx.restore();
  ring(ctx, p.x, p.y, p.radius, 1.5, 'rgba(255,255,255,0.25)');
  label(ctx, p.name, p.x, p.y - p.radius - 16, '#e8f1ff', 13);
  label(ctx, p.surveyed ? '✓ SURVEYED' : p.kind.toUpperCase(), p.x, p.y - p.radius - 32, p.surveyed ? '#7ce0a0' : 'rgba(207,227,255,0.6)', 10);
}

function drawStation(ctx, st, time) {
  ctx.save();
  ctx.translate(st.x, st.y);
  ctx.rotate(time * 0.25);
  ctx.strokeStyle = '#9fb6d8';
  ctx.lineWidth = 3;
  ctx.strokeRect(-26, -8, 52, 16);
  ctx.beginPath();
  ctx.moveTo(-34, 0); ctx.lineTo(-26, 0); ctx.moveTo(26, 0); ctx.lineTo(34, 0);
  ctx.stroke();
  ctx.fillStyle = '#c8d8ee';
  circle(ctx, 0, 0, 9);
  ctx.fillStyle = '#5f7ea8';
  circle(ctx, -30, 0, 4);
  circle(ctx, 30, 0, 4);
  ctx.restore();
  const blink = 0.5 + 0.5 * Math.sin(time * 3);
  ctx.fillStyle = `rgba(124,224,255,${0.5 + blink * 0.5})`;
  circle(ctx, st.x, st.y - 30, 3);
  label(ctx, st.name, st.x, st.y + st.radius + 14, '#cfe3ff', 12);
  label(ctx, 'DOCK · REFUEL · UPGRADES', st.x, st.y + st.radius + 28, 'rgba(207,227,255,0.55)', 10);
}

function drawRelic(ctx, r, time) {
  if (r.collected) return;
  const pulse = 0.6 + 0.4 * Math.sin(r.pulse);
  const glow = ctx.createRadialGradient(r.x, r.y, 2, r.x, r.y, 46 + pulse * 14);
  glow.addColorStop(0, `rgba(255,214,120,${0.5 * pulse})`);
  glow.addColorStop(1, 'rgba(255,214,120,0)');
  ctx.fillStyle = glow;
  circle(ctx, r.x, r.y, 46 + pulse * 14);
  ctx.save();
  ctx.translate(r.x, r.y);
  ctx.rotate(Math.sin(r.pulse * 0.5) * 0.4);
  ctx.fillStyle = '#ffd678';
  ctx.beginPath();
  ctx.moveTo(0, -12); ctx.lineTo(9, 0); ctx.lineTo(0, 12); ctx.lineTo(-9, 0);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#7a5a10';
  circle(ctx, 0, 0, 3.5);
  ctx.restore();
  label(ctx, '◆ ANOMALY', r.x, r.y - 26, '#ffd678', 11);
}

function drawAsteroid(ctx, a) {
  ctx.save();
  ctx.translate(a.x, a.y);
  ctx.rotate(a.rot);
  ctx.fillStyle = `rgb(${Math.floor(96 * a.shade)},${Math.floor(88 * a.shade)},${Math.floor(80 * a.shade)})`;
  ctx.beginPath();
  const pts = 9;
  for (let i = 0; i <= pts; i++) {
    const ang = (i / pts) * Math.PI * 2;
    const rr = a.radius * (0.82 + 0.18 * Math.sin(i * 2.7 + a.orbit));
    const px = Math.cos(ang) * rr, py = Math.sin(ang) * rr;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  for (const c of a.craters) circle(ctx, c.dx * a.radius, c.dy * a.radius, c.r * a.radius);
  ctx.restore();
}

function drawAutopilot(ctx, state) {
  const ap = state.autopilot;
  if (!ap || state.phase !== 'play') return;
  ctx.save();
  ctx.setLineDash([8, 8]);
  ctx.beginPath();
  ctx.moveTo(state.ship.x, state.ship.y);
  ctx.lineTo(ap.x, ap.y);
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = 'rgba(124,224,255,0.55)';
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.strokeStyle = '#7ce0ff';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(ap.x, ap.y, 10, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(ap.x - 16, ap.y); ctx.lineTo(ap.x + 16, ap.y);
  ctx.moveTo(ap.x, ap.y - 16); ctx.lineTo(ap.x, ap.y + 16);
  ctx.stroke();
  ctx.restore();
}

function drawShip(ctx, ship, state) {
  ctx.save();
  ctx.translate(ship.x, ship.y);
  ctx.rotate(ship.angle);
  if (ship.thrusting && state.phase === 'play') {
    const flick = 14 + Math.random() * 10;
    const flame = ctx.createLinearGradient(-14, 0, -14 - flick, 0);
    flame.addColorStop(0, 'rgba(255,220,120,0.95)');
    flame.addColorStop(1, 'rgba(255,110,40,0)');
    ctx.fillStyle = flame;
    ctx.beginPath();
    ctx.moveTo(-12, -6); ctx.lineTo(-14 - flick, 0); ctx.lineTo(-12, 6);
    ctx.closePath(); ctx.fill();
  }
  // Hull: a survey cutter with swept wings and a sensor spine.
  ctx.fillStyle = '#d7e4f5';
  ctx.beginPath();
  ctx.moveTo(20, 0); ctx.lineTo(-8, -11); ctx.lineTo(-14, -16); ctx.lineTo(-10, -4);
  ctx.lineTo(-14, 0); ctx.lineTo(-10, 4); ctx.lineTo(-14, 16); ctx.lineTo(-8, 11);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#7ce0ff';
  ctx.beginPath();
  ctx.moveTo(12, 0); ctx.lineTo(2, -5); ctx.lineTo(2, 5);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#274b73';
  circle(ctx, -4, 0, 3);
  ctx.restore();
  // Damage smoke when the hull is low.
  if (ship.hull < 35 && state.phase === 'play' && Math.random() < 0.4) {
    ctx.fillStyle = 'rgba(160,160,170,0.5)';
    circle(ctx, ship.x - 10 + Math.random() * 6, ship.y - 8 + Math.random() * 16, 3 + Math.random() * 3);
  }
}

function drawMinimap(ctx, state, view) {
  const size = 148;
  const x0 = view.w - size - 16;
  const y0 = view.h - size - 16;
  const R = CONFIG.worldRadius;
  const mx = (wx) => x0 + size / 2 + (wx / R) * (size / 2 - 6);
  const my = (wy) => y0 + size / 2 + (wy / R) * (size / 2 - 6);
  ctx.save();
  ctx.fillStyle = 'rgba(6,12,26,0.72)';
  ctx.strokeStyle = 'rgba(140,170,220,0.5)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.rect(x0, y0, size, size);
  ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#ffcf6e';
  circle(ctx, mx(0), my(0), 3.5);
  for (const p of state.world.planets) {
    ctx.fillStyle = p.surveyed ? '#7ce0a0' : p.color;
    circle(ctx, mx(p.x), my(p.y), p.surveyed ? 3 : 2.5);
  }
  for (const r of state.world.relics) {
    if (r.collected) continue;
    ctx.fillStyle = '#ffd678';
    circle(ctx, mx(r.x), my(r.y), 2.5);
  }
  ctx.fillStyle = '#c8d8ee';
  circle(ctx, mx(state.world.station.x), my(state.world.station.y), 3);
  // Viewport box.
  const vw = (view.w / view.scale / R) * (size / 2 - 6);
  const vh = (view.h / view.scale / R) * (size / 2 - 6);
  ctx.strokeStyle = 'rgba(124,224,255,0.45)';
  ctx.strokeRect(mx(state.camera.x) - vw, my(state.camera.y) - vh, vw * 2, vh * 2);
  // The ship.
  ctx.fillStyle = '#ffffff';
  circle(ctx, mx(state.ship.x), my(state.ship.y), 3);
  ctx.restore();
  label(ctx, 'VELA REACH', x0 + size / 2, y0 - 10, 'rgba(207,227,255,0.7)', 10);
}

function drawVignette(ctx, w, h) {
  const g = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.45, w / 2, h / 2, Math.max(w, h) * 0.75);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, 'rgba(0,0,10,0.35)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
}

// ---- Full-screen overlays (canvas text, same font stack as the labels) ----

function overlayPanel(ctx, w, h, title, lines, accent, footer) {
  ctx.save();
  ctx.fillStyle = 'rgba(3,6,16,0.72)';
  ctx.fillRect(0, 0, w, h);
  const pw = Math.min(640, w - 60);
  const ph = 150 + lines.length * 30;
  const px = (w - pw) / 2;
  const py = (h - ph) / 2;
  ctx.fillStyle = 'rgba(8,14,30,0.92)';
  ctx.strokeStyle = accent;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.rect(px, py, pw, ph);
  ctx.fill(); ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = accent;
  ctx.font = '700 34px "Segoe UI", system-ui, sans-serif';
  ctx.fillText(title, w / 2, py + 58);
  ctx.font = '400 15px "Segoe UI", system-ui, sans-serif';
  lines.forEach((line, i) => {
    ctx.fillStyle = line.dim ? 'rgba(207,227,255,0.65)' : '#dbe8ff';
    ctx.fillText(line.text, w / 2, py + 104 + i * 30);
  });
  if (footer) {
    ctx.fillStyle = '#7ce0ff';
    ctx.font = '600 14px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(footer, w / 2, py + ph - 22);
  }
  ctx.restore();
}

export function drawTitle(ctx, w, h) {
  overlayPanel(ctx, w, h, 'KESTREL DEEP', [
    { text: 'A star-chart expedition across Vela Reach' },
    { text: 'Survey 6 planets · recover 3 lost relics · bring the chart home', dim: true },
    { text: 'WASD / arrows — fly · E — survey / dock · click — autopilot · Space — brake', dim: true },
    { text: 'Fuel burns. Asteroids bite. The Anchorage sells fuel, repairs and upgrades.', dim: true },
  ], '#7ce0ff', 'Press ENTER or click to launch');
}

export function drawPause(ctx, w, h) {
  overlayPanel(ctx, w, h, 'PAUSED', [
    { text: 'The Kestrel holds position. The Reach waits.' },
    { text: 'P or Esc — resume · M — sound · R — restart the expedition', dim: true },
  ], '#cfe3ff', '');
}

export function drawEnd(ctx, w, h, state) {
  const won = state.phase === 'won';
  const s = state.stats;
  const lines = won ? [
    { text: 'All six worlds surveyed. All three relics recovered.' },
    { text: `Survey time ${s.time} · Credits ${s.credits} · Hull ${s.hull}% · Fuel ${s.fuel}%`, dim: true },
    { text: 'The chart of Vela Reach is complete — and it is yours.', dim: true },
  ] : [
    { text: state.loseReason || 'The Kestrel is lost.' },
    { text: `Surveyed ${s.surveyed}/6 planets · Relics ${s.relics}/3 · Time ${s.time}`, dim: true },
    { text: 'The Reach keeps its secrets. For now.', dim: true },
  ];
  overlayPanel(ctx, w, h, won ? 'SURVEY COMPLETE' : 'MISSION LOST', lines, won ? '#7ce0a0' : '#ff9a7a', 'Press R to fly again');
}

export { clamp, dist };
