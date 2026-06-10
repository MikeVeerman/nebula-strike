'use strict';
/**
 * smoke.js — headless smoke test for Nebula Strike
 * Loads all game files via eval in a shared context, then drives a full
 * playthrough at simulated 60fps without a browser.
 *
 * Run: node test/smoke.js
 */

const fs   = require('fs');
const path = require('path');
const vm   = require('vm');

// ─── Build stubs BEFORE loading game files ─────────────────────────────────

// Proxy that accepts any property get/set and returns itself for chaining
function makeNoopProxy() {
  const handler = {
    get(target, prop) {
      if (prop === 'then') return undefined; // not a Promise
      if (prop in target) return target[prop];
      return makeNoopProxy();
    },
    set(target, prop, val) { target[prop] = val; return true; },
    apply() { return makeNoopProxy(); },
    construct() { return makeNoopProxy(); }
  };
  const fn = function noopFn() { return makeNoopProxy(); };
  return new Proxy(fn, handler);
}

// Fake canvas context with all used methods
function makeFakeCtx() {
  const noop = () => {};
  const gradient = { addColorStop: noop };
  const ctx = {
    save: noop, restore: noop,
    translate: noop, rotate: noop, scale: noop,
    clearRect: noop, fillRect: noop, strokeRect: noop,
    beginPath: noop, closePath: noop,
    moveTo: noop, lineTo: noop,
    arc: noop, ellipse: noop,
    fill: noop, stroke: noop,
    clip: noop, rect: noop,
    quadraticCurveTo: noop, bezierCurveTo: noop,
    drawImage: noop,
    fillText: noop, strokeText: noop,
    measureText: () => ({ width: 10 }),
    setTransform: noop,
    getImageData: () => ({ data: new Uint8ClampedArray(4) }),
    putImageData: noop,
    createPattern: () => ({}),
    createLinearGradient: () => gradient,
    createRadialGradient: () => gradient,
    // Allow any property assignment (fillStyle, shadowBlur, etc.)
    globalAlpha: 1,
    globalCompositeOperation: 'source-over',
    shadowBlur: 0,
    shadowColor: '',
    fillStyle: '#000',
    strokeStyle: '#000',
    lineWidth: 1,
    font: '',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    lineCap: 'butt',
  };
  return new Proxy(ctx, {
    get(t, p) { return p in t ? t[p] : noop; },
    set(t, p, v) { t[p] = v; return true; }
  });
}

// Fake canvas element
function makeFakeCanvas(w, h) {
  const fakeCtx = makeFakeCtx();
  return {
    width: w || 960,
    height: h || 540,
    style: {},
    getContext: () => fakeCtx,
    addEventListener: () => {},
    removeEventListener: () => {},
  };
}

// localStorage stub
const _lsData = {};
const localStorageStub = {
  getItem:    (k) => _lsData[k] !== undefined ? _lsData[k] : null,
  setItem:    (k, v) => { _lsData[k] = String(v); },
  removeItem: (k) => { delete _lsData[k]; },
};

// requestAnimationFrame: collect callbacks rather than scheduling
const rafCallbacks = [];
function requestAnimationFrame(cb) {
  rafCallbacks.push(cb);
  return rafCallbacks.length;
}
function cancelAnimationFrame() {}

// Fake performance.now
let _perfNow = 0;
const performance = { now: () => _perfNow };

// No AudioContext → AudioSys must no-op when ctx is null (it checks `if (!ctx) return`)
// We do NOT define AudioContext so audio.js guards will fire.
// (audio.js uses `window.AudioContext || window.webkitAudioContext`)

// OffscreenCanvas stub (assets.js prefers it)
function OffscreenCanvas(w, h) {
  return makeFakeCanvas(w, h);
}

// document stub
const documentStub = {
  readyState: 'complete',
  getElementById: (id) => {
    if (id === 'game') return makeFakeCanvas(960, 540);
    return { style: {}, textContent: '', appendChild: () => {} };
  },
  createElement: (tag) => {
    if (tag === 'canvas') return makeFakeCanvas(960, 540);
    return { style: {}, id: '', textContent: '', appendChild: () => {} };
  },
  addEventListener: (ev, cb) => {
    if (ev === 'DOMContentLoaded') cb();
  },
  body: { appendChild: () => {} },
};

// Set up global scope to mimic window
global.window          = global;
global.document        = documentStub;
global.localStorage    = localStorageStub;
global.requestAnimationFrame = requestAnimationFrame;
global.cancelAnimationFrame  = cancelAnimationFrame;
global.performance     = performance;
global.OffscreenCanvas = OffscreenCanvas;
global.Math            = Math;
// No AudioContext — let audio.js degrade gracefully
// global.AudioContext is intentionally absent

// Intercept setInterval/clearInterval for AudioSys scheduler
// (we don't want real timers running)
global.setInterval  = () => 1;
global.clearInterval = () => {};
global.setTimeout   = (cb, ms) => { /* swallow */ return 1; };
global.clearTimeout = () => {};

// ─── Load game files in order ───────────────────────────────────────────────

const ROOT = path.join(__dirname, '..');
const FILES = [
  'js/assets.js',
  'js/audio.js',
  'js/effects.js',
  'js/player.js',
  'js/enemies.js',
  'js/levels.js',
  'js/engine.js',
  'js/main.js',
];

for (const f of FILES) {
  const fullPath = path.join(ROOT, f);
  const src = fs.readFileSync(fullPath, 'utf8');
  try {
    // Use vm.runInThisContext so globals (window.*) attach to our process
    vm.runInThisContext(src, { filename: fullPath });
  } catch (e) {
    console.error(`FAIL loading ${f}: ${e.message}`);
    process.exit(1);
  }
}

console.log('Files loaded OK');

// ─── Verify expected globals exist ──────────────────────────────────────────

const required = ['Assets','AudioSys','Effects','Player','PowerUp','POWERUP_TYPES',
                  'POWERUP_INFO','Enemies','LEVELS','Game'];
for (const g of required) {
  if (typeof global[g] === 'undefined') {
    console.error(`FAIL: ${g} not defined after loading`);
    process.exit(1);
  }
}
console.log('All globals present');

// ─── Drive the game ──────────────────────────────────────────────────────────

let errors = [];
const origOnerror = global.onerror;
global.onerror = (msg, src, line, col, err) => {
  errors.push(`${msg} at ${src}:${line}`);
  return false;
};

// Track stats
let totalFrames = 0;
let peakEnemies = 0;
let peakBullets = 0;
let nanDetected = false;
let boss1Spawned = false;
let boss1Died    = false;
let boss2Spawned = false;
let boss2Died    = false;
let reachedLevel2 = false;
let reachedVictory = false;
let level1EventsAllConsumed = false;
let powerupsGranted = new Set();

// The game object is on window._game (set by main.js)
const game = global._game;
if (!game) {
  console.error('FAIL: window._game not set by main.js');
  process.exit(1);
}

// Simulate Enter key to start from title
function pressEnter() {
  game.input._rawEnter = true;
  // Run one tick to consume it
  driveFrame(1/60);
  game.input._rawEnter = false;
}

// Drive one RAF frame with given dt (in seconds)
function driveFrame(dt) {
  _perfNow += dt * 1000;
  // Drain all pending RAF callbacks (the game queues itself each frame)
  const cbs = rafCallbacks.splice(0);
  for (const cb of cbs) {
    try {
      cb(_perfNow);
    } catch(e) {
      errors.push(`Frame error: ${e.message}\n${e.stack}`);
    }
  }
}

// Periodically check for NaN positions
function checkNaN() {
  const lists = [game.enemies, game.playerBullets, game.enemyBullets, game.powerups];
  for (const list of lists) {
    for (const e of list) {
      if (isNaN(e.x) || isNaN(e.y)) {
        nanDetected = true;
        errors.push(`NaN position detected on entity: ${JSON.stringify({x:e.x,y:e.y})}`);
      }
    }
  }
  if (game.player && (isNaN(game.player.x) || isNaN(game.player.y))) {
    nanDetected = true;
    errors.push('NaN on player position');
  }
}

// Grant powerups periodically to exercise those paths
const POWERUP_LETTERS = ['S','L','M','H','D'];
let powerupCycleIdx = 0;

// ─── Run the simulation ──────────────────────────────────────────────────────

const DT = 1/60;
const MAX_FRAMES = 60 * 60 * 6; // 6 minutes sim time max

// First: init audio (simulating first keydown gesture)
AudioSys._ready = true; // signal engine title screen

// Ensure the game loop has queued its first RAF
// (main.js calls game.start() which calls _loop() which queues rAF)
// Drive one title frame
driveFrame(DT);

// Verify title state
if (game.state !== 'title') {
  console.error(`FAIL: Expected state 'title', got '${game.state}'`);
  process.exit(1);
}
console.log('Title screen OK');

// Press Enter to start level 1
pressEnter();

if (game.state !== 'playing') {
  console.error(`FAIL: After Enter, expected state 'playing', got '${game.state}'`);
  process.exit(1);
}
console.log('Game started, state=playing level 1');

// ── Main simulation loop ────────────────────────────────────────────────────
let framesSinceLastPowerup = 0;
const POWERUP_GRANT_INTERVAL = 60 * 3; // every 3 sim-seconds

while (totalFrames < MAX_FRAMES) {
  totalFrames++;
  const simSecs = totalFrames * DT;

  // Keep player immortal for smoke test purposes
  if (game.player) {
    game.player.lives  = 3;
    game.player.invuln = 99;
    // random movement
    game.input.up    = (totalFrames % 113) < 56;
    game.input.down  = (totalFrames % 97)  < 48;
    game.input.left  = (totalFrames % 73)  < 20;
    game.input.right = false;
    // fire ~50% of frames
    game.input.fire  = (totalFrames % 2 === 0);
  }

  // Damage boss directly to trigger natural death path quickly
  if (game.boss && !game.boss.dead) {
    if (!boss1Spawned && game.level === 1) {
      boss1Spawned = true;
      console.log(`Frame ${totalFrames}: boss1 spawned at sim t=${simSecs.toFixed(1)}s`);
    }
    if (!boss2Spawned && game.level === 2) {
      boss2Spawned = true;
      console.log(`Frame ${totalFrames}: boss2 spawned at sim t=${simSecs.toFixed(1)}s`);
    }
    game.boss.hp -= 20;
    if (game.boss.hp < 0) game.boss.hp = 0;
  }

  // After boss dies (game.boss becomes null after death cinematic)
  if (boss1Spawned && !boss1Died && game.level === 1 &&
      (game.state === 'interlude' || game.state === 'playing' && game.level === 2)) {
    boss1Died = true;
    console.log(`Frame ${totalFrames}: boss1 died, state=${game.state}`);
  }
  if (boss2Spawned && !boss2Died && game.level === 2 && game.state === 'victory') {
    boss2Died = true;
    console.log(`Frame ${totalFrames}: boss2 died → victory`);
  }

  // Track state transitions
  if (game.state === 'playing' && game.level === 2 && !reachedLevel2) {
    reachedLevel2 = true;
    console.log(`Frame ${totalFrames}: reached level 2`);
  }
  if (game.state === 'victory' && !reachedVictory) {
    reachedVictory = true;
    console.log(`Frame ${totalFrames}: VICTORY state reached!`);
  }

  // Auto-advance interlude
  if (game.state === 'interlude') {
    // Press enter to go to level 2
    game.input._rawEnter = true;
    driveFrame(DT);
    game.input._rawEnter = false;
    totalFrames++;
    // make sure we got to level2
    if (game.state === 'playing' && game.level === 2 && !reachedLevel2) {
      reachedLevel2 = true;
      console.log(`Frame ${totalFrames}: reached level 2`);
    }
    continue;
  }

  // Grant powerups periodically to exercise those code paths
  framesSinceLastPowerup++;
  if (framesSinceLastPowerup >= POWERUP_GRANT_INTERVAL && game.player && game.state === 'playing') {
    framesSinceLastPowerup = 0;
    const letter = POWERUP_LETTERS[powerupCycleIdx % POWERUP_LETTERS.length];
    powerupCycleIdx++;
    game.player.applyPowerup(letter, game);
    powerupsGranted.add(letter);
    // Also spawn one powerup to test pickup drift
    if (powerupCycleIdx === 1) {
      game.spawnPowerup(letter, 400, 270);
    }
  }

  // Check level1 event consumption
  if (game.level === 1 && game.levelDef && !level1EventsAllConsumed) {
    if (game._eventIdx >= game.levelDef.events.length) {
      level1EventsAllConsumed = true;
      console.log(`Frame ${totalFrames}: all level1 events consumed`);
    }
  }

  // Peak entity counts
  const enemyCount  = game.enemies.length;
  const bulletCount = game.playerBullets.length + game.enemyBullets.length;
  if (enemyCount  > peakEnemies) peakEnemies = enemyCount;
  if (bulletCount > peakBullets) peakBullets = bulletCount;

  // NaN check every 60 frames
  if (totalFrames % 60 === 0) checkNaN();

  // Drive the frame
  driveFrame(DT);

  // Early exit on victory
  if (reachedVictory) {
    // Drive a few more frames to confirm stability
    for (let i = 0; i < 60; i++) {
      driveFrame(DT);
      totalFrames++;
    }
    break;
  }

  // If game errors out
  if (errors.length > 10) {
    console.error(`Too many errors, aborting after frame ${totalFrames}`);
    break;
  }
}

// ─── Final assertions and report ────────────────────────────────────────────

console.log('\n=== SMOKE TEST RESULTS ===');
console.log(`Total frames simulated : ${totalFrames}`);
console.log(`Peak enemy count       : ${peakEnemies}`);
console.log(`Peak bullet count      : ${peakBullets}`);
console.log(`NaN positions detected : ${nanDetected}`);
console.log(`Powerups exercised     : ${[...powerupsGranted].join(',')}`);
console.log(`Boss1 spawned          : ${boss1Spawned}`);
console.log(`Boss1 died             : ${boss1Died}`);
console.log(`Boss2 spawned          : ${boss2Spawned}`);
console.log(`Boss2 died             : ${boss2Died}`);
console.log(`Level1 events consumed : ${level1EventsAllConsumed}`);
console.log(`Reached level 2        : ${reachedLevel2}`);
console.log(`Reached victory        : ${reachedVictory}`);
console.log(`Errors collected       : ${errors.length}`);
if (errors.length > 0) {
  console.log('\nErrors:');
  errors.slice(0, 20).forEach(e => console.log('  ' + e));
}

const PASS =
  !nanDetected &&
  boss1Spawned && boss1Died &&
  boss2Spawned && boss2Died &&
  level1EventsAllConsumed &&
  reachedLevel2 &&
  reachedVictory &&
  errors.length === 0;

console.log('\n' + (PASS ? 'PASS' : 'FAIL'));
process.exit(PASS ? 0 : 1);
