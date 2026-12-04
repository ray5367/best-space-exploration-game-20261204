// World generation and live state for Vela Reach.
// buildWorld(seed) returns a fresh world; updateWorld(world, dt) advances
// orbits, spins the belt and drifts the starfield parallax layers.

import { CONFIG, PLANETS, RELICS, STATION, BELT } from './config.js';
import { makeRng, pick, range } from './random.js';

export function buildWorld(seed) {
  const rng = makeRng(seed);
  const planets = PLANETS.map((def) => ({
    ...def,
    finding: pick(rng, def.findings),
    surveyed: false,
    angleNow: def.angle,
    x: Math.cos(def.angle) * def.orbit,
    y: Math.sin(def.angle) * def.orbit,
    spin: rng() * Math.PI * 2,
  }));
  const station = {
    name: STATION.name,
    orbit: STATION.orbit,
    angleNow: STATION.angle,
    radius: STATION.radius,
    x: Math.cos(STATION.angle) * STATION.orbit,
    y: Math.sin(STATION.angle) * STATION.orbit,
  };
  const relics = RELICS.map((def, i) => {
    const a = range(rng, 0, Math.PI * 2);
    const r = range(rng, BELT.inner + 40, BELT.outer - 40);
    return {
      ...def,
      index: i,
      radius: 16,
      x: Math.cos(a) * r,
      y: Math.sin(a) * r,
      collected: false,
      pulse: rng() * Math.PI * 2,
    };
  });
  const asteroids = [];
  for (let i = 0; i < BELT.count; i++) {
    const a = range(rng, 0, Math.PI * 2);
    const r = range(rng, BELT.inner, BELT.outer);
    const size = range(rng, 10, 30);
    asteroids.push({
      x: Math.cos(a) * r,
      y: Math.sin(a) * r,
      radius: size,
      angle: a,
      orbit: r,
      speed: 0.008 + rng() * 0.01,
      spin: range(rng, -0.6, 0.6),
      rot: range(rng, 0, Math.PI * 2),
      shade: range(rng, 0.55, 1),
      craters: Array.from({ length: 3 }, () => ({
        dx: range(rng, -0.5, 0.5), dy: range(rng, -0.5, 0.5), r: range(rng, 0.12, 0.3),
      })),
    });
  }
  // Three parallax star layers, fixed in world space so the camera moves
  // through them at different rates.
  const stars = [];
  for (let layer = 0; layer < 3; layer++) {
    const count = [260, 170, 90][layer];
    const layerStars = [];
    for (let i = 0; i < count; i++) {
      layerStars.push({
        x: range(rng, -CONFIG.worldRadius, CONFIG.worldRadius),
        y: range(rng, -CONFIG.worldRadius, CONFIG.worldRadius),
        r: range(rng, 0.5, 1.4 + layer * 0.5),
        tw: range(rng, 0, Math.PI * 2),
        warm: rng() < 0.22,
      });
    }
    stars.push(layerStars);
  }
  return {
    seed,
    time: 0,
    star: { x: 0, y: 0, radius: 130 },
    planets,
    station,
    relics,
    asteroids,
    stars,
  };
}

export function updateWorld(world, dt) {
  world.time += dt;
  for (const p of world.planets) {
    p.angleNow += p.speed * dt;
    p.x = Math.cos(p.angleNow) * p.orbit;
    p.y = Math.sin(p.angleNow) * p.orbit;
    p.spin += dt * 0.05;
  }
  world.station.angleNow += 0.038 * dt;
  world.station.x = Math.cos(world.station.angleNow) * world.station.orbit;
  world.station.y = Math.sin(world.station.angleNow) * world.station.orbit;
  for (const a of world.asteroids) {
    a.angle += a.speed * dt;
    a.x = Math.cos(a.angle) * a.orbit;
    a.y = Math.sin(a.angle) * a.orbit;
    a.rot += a.spin * dt;
  }
  for (const r of world.relics) r.pulse += dt * 2;
}

export function surveyedCount(world) {
  return world.planets.filter((p) => p.surveyed).length;
}

export function relicsCount(world) {
  return world.relics.filter((r) => r.collected).length;
}

export function missionComplete(world) {
  return surveyedCount(world) >= CONFIG.winScience && relicsCount(world) >= CONFIG.winRelics;
}
