// levels.js — window.LEVELS
// Hand-authored escalating wave scripts for NEBULA STRIKE.
// All events sorted by t (seconds). Spawn x ~1000-1040 (offscreen right).
// Powerup drops: 6-8 per level, sensible order: early S, then L/M, H before boss, D mid.

(function () {
  'use strict';

  // ── Helpers ────────────────────────────────────────────────────────────────
  // Build a staggered drone chain: n drones, starting at t, staggered by dt_step.
  // Shared sine phase base; each drone offset by i*phaseStep.
  function droneChain(tStart, n, yBase, opts, dtStep, phaseStep) {
    dtStep = dtStep || 0.35;
    phaseStep = phaseStep || 0.9;
    var events = [];
    for (var i = 0; i < n; i++) {
      var o = {};
      for (var k in opts) if (opts.hasOwnProperty(k)) o[k] = opts[k];
      o.phase = (opts.phase || 0) + i * phaseStep;
      // Only first drone in chain may carry a drop
      if (i > 0) o.drop = null;
      events.push({ t: tStart + i * dtStep, spawn: 'drone', x: 1000 + Math.floor(i * 8), y: yBase, opts: o });
    }
    return events;
  }

  // Waver pair
  function waverPair(t, y1, y2, opts) {
    return [
      { t: t,        spawn: 'waver', x: 1010, y: y1, opts: opts || {} },
      { t: t + 0.5,  spawn: 'waver', x: 1030, y: y2, opts: opts || {} }
    ];
  }

  // Turrets on both edges
  function edgeTurrets(t, opts) {
    return [
      { t: t,       spawn: 'turret', x: 1010, y: 40,  opts: Object.assign({}, opts || {}, { edge: 'top' }) },
      { t: t + 0.4, spawn: 'turret', x: 1030, y: 500, opts: Object.assign({}, opts || {}, { edge: 'bottom' }) }
    ];
  }

  // Zigzag swarm
  function zigzagSwarm(t, n, opts) {
    var evts = [];
    for (var i = 0; i < n; i++) {
      var ys = [80, 160, 270, 380, 460];
      var o = {};
      for (var k in opts) if (opts.hasOwnProperty(k)) o[k] = opts[k];
      if (i > 0) o.drop = null;
      evts.push({ t: t + i * 0.28, spawn: 'zigzag', x: 1000 + i * 6, y: ys[i % ys.length], opts: o });
    }
    return evts;
  }

  // Kamikaze ambush
  function kamikazeAmbush(t, n, opts) {
    var evts = [];
    var ys = [100, 200, 270, 340, 440];
    for (var i = 0; i < n; i++) {
      var o = {};
      for (var k in opts) if (opts.hasOwnProperty(k)) o[k] = opts[k];
      if (i > 0) o.drop = null;
      evts.push({ t: t + i * 0.22, spawn: 'kamikaze', x: 1020, y: ys[i % ys.length], opts: o });
    }
    return evts;
  }

  // Flatten array of event arrays + individual events, sort by t
  function buildEvents(parts) {
    var all = [];
    for (var i = 0; i < parts.length; i++) {
      var p = parts[i];
      if (Array.isArray(p)) {
        for (var j = 0; j < p.length; j++) all.push(p[j]);
      } else {
        all.push(p);
      }
    }
    all.sort(function (a, b) { return a.t - b.t; });
    return all;
  }

  // ══════════════════════════════════════════════════════════════════════════
  //  LEVEL 1 — Nebula Approach
  //  Total: ~88s of waves, boss at t=90
  //  Powerups (6): S@t≈8, L@t≈22, M@t≈38, S@t≈52, H@t≈72, D@t≈62
  // ══════════════════════════════════════════════════════════════════════════

  var level1Events = buildEvents([

    // ── 0-15s: Opening — drone chains ──────────────────────────────────────
    { t: 1.5, text: 'SECTOR 7 — NEBULA APPROACH' },

    // Wave 1: 5-drone chain top half
    droneChain(2.0, 5, 180, { speed: 115, amp: 50, phase: 0.0 }, 0.35, 0.8),

    // Wave 2: 5-drone chain low half, staggered
    droneChain(5.5, 5, 340, { speed: 120, amp: 55, phase: 1.2, drop: null }, 0.35, 0.9),

    // Wave 3: 6-drone chain center with S powerup on 3rd
    droneChain(9.5, 6, 260, { speed: 125, amp: 60, phase: 0.5 }, 0.38, 1.0),
    // Override drop on 3rd drone (index 2) — injected directly
    { t: 9.5 + 2 * 0.38, spawn: 'drone', x: 1016, y: 260, opts: { speed: 125, amp: 60, phase: 2.5, drop: 'S' } },

    // ── 15-28s: Wavers + Turrets ──────────────────────────────────────────
    { t: 15.0, text: 'INCOMING WAVE' },

    // Waver pair
    waverPair(15.5, 150, 390),

    // Top turret
    edgeTurrets(18.0),

    // 5-drone chain during turret
    droneChain(20.0, 5, 200, { speed: 130, amp: 45, phase: 0.3 }, 0.36, 0.85),

    // Waver pair — one carries L powerup
    [
      { t: 22.5, spawn: 'waver', x: 1010, y: 130, opts: { drop: 'L' } },
      { t: 23.0, spawn: 'waver', x: 1030, y: 410, opts: {} }
    ],

    // More drones + second edge turret pair
    droneChain(25.0, 5, 270, { speed: 118, amp: 58, phase: 0.7 }, 0.35, 0.9),
    edgeTurrets(27.5),

    // ── 28-42s: Zigzags arrive ────────────────────────────────────────────
    { t: 28.5, text: 'WARNING: FAST BOGEYS' },

    // First zigzag swarm (4)
    zigzagSwarm(29.0, 4, { speed: 195 }),

    // Shooters appear
    { t: 32.0, spawn: 'shooter', x: 1020, y: 200, opts: {} },
    { t: 33.5, spawn: 'shooter', x: 1030, y: 340, opts: {} },

    // Waver + drone mix
    waverPair(35.0, 160, 380, { speed: 60 }),
    droneChain(36.5, 5, 220, { speed: 135, amp: 50, phase: 0.2 }, 0.35, 1.0),

    // Zigzag swarm (4) + M powerup on first
    zigzagSwarm(39.0, 4, { speed: 210, drop: 'M' }),

    // ── 42-55s: Kamikazes + combos ────────────────────────────────────────
    { t: 43.0, text: 'KAMIKAZE ASSAULT' },

    // Kamikaze ambush (4)
    kamikazeAmbush(43.5, 4, { speed: 90 }),

    // Drone chains + turret
    droneChain(46.0, 6, 240, { speed: 130, amp: 55, phase: 1.4 }, 0.36, 0.9),
    edgeTurrets(48.0, { hp: 10 }),

    // Shooter mini-wall
    { t: 49.5, spawn: 'shooter', x: 1010, y: 150, opts: {} },
    { t: 50.0, spawn: 'shooter', x: 1020, y: 270, opts: {} },
    { t: 50.5, spawn: 'shooter', x: 1030, y: 390, opts: {} },

    // S powerup on a waver
    { t: 52.0, spawn: 'waver', x: 1010, y: 260, opts: { drop: 'S', speed: 65 } },

    // Zigzag swarm
    zigzagSwarm(54.0, 4, { speed: 220 }),

    // ── 55-70s: Escalation — mixed waves ─────────────────────────────────
    { t: 55.5, text: 'THEY KEEP COMING' },

    // Heavy drone chains x2
    droneChain(56.0, 6, 160, { speed: 140, amp: 60, phase: 0.0 }, 0.34, 0.85),
    droneChain(57.5, 6, 380, { speed: 140, amp: 60, phase: 1.8 }, 0.34, 0.85),

    // Kamikaze ambush
    kamikazeAmbush(59.5, 5, { speed: 110, accel: 280 }),

    // D powerup on a kamikaze
    { t: 62.0, spawn: 'kamikaze', x: 1020, y: 270, opts: { drop: 'D', speed: 100 } },

    // Waver + turret combo
    waverPair(63.5, 140, 400, { speed: 58 }),
    edgeTurrets(65.0, { hp: 12 }),

    // Zigzag swarm
    zigzagSwarm(67.0, 5, { speed: 225 }),

    // Shooter + drone mix
    { t: 68.5, spawn: 'shooter', x: 1020, y: 180, opts: { hp: 12 } },
    droneChain(69.5, 5, 320, { speed: 145, amp: 50, phase: 0.6 }, 0.36, 1.0),

    // ── 70-88s: Final gauntlet ────────────────────────────────────────────
    { t: 72.0, text: 'WARNING: HEAVY ESCORTS' },

    // H powerup on a waver (before boss)
    { t: 72.5, spawn: 'waver', x: 1010, y: 270, opts: { drop: 'H', hp: 8, speed: 55 } },

    // Turrets x2 + shooters
    edgeTurrets(73.5, { hp: 14, speed: 45 }),
    { t: 74.5, spawn: 'shooter', x: 1020, y: 200, opts: { hp: 14 } },
    { t: 75.0, spawn: 'shooter', x: 1030, y: 340, opts: { hp: 14 } },

    // Kamikaze swarm
    kamikazeAmbush(77.0, 5, { speed: 120, accel: 300 }),

    // Waver pair + zigzags
    waverPair(79.5, 150, 400, { hp: 7, speed: 60 }),
    zigzagSwarm(81.0, 5, { speed: 235, hp: 4 }),

    // Dense drone chains
    droneChain(83.0, 6, 200, { speed: 150, amp: 55, phase: 0.0 }, 0.32, 0.8),
    droneChain(84.5, 6, 340, { speed: 150, amp: 55, phase: 1.6 }, 0.32, 0.8),

    // Final kamikaze burst
    kamikazeAmbush(86.5, 4, { speed: 130, accel: 320 }),

    // ── Boss sequence ──────────────────────────────────────────────────────
    { t: 88.0, text: 'WARNING: DREADNOUGHT APPROACHING' },
    { t: 90.0, boss: 'boss1' }

  ]);

  // ══════════════════════════════════════════════════════════════════════════
  //  LEVEL 2 — The Bio-Core
  //  Total: ~93s of waves, boss at t=96
  //  Powerups (7): S@t≈6, L@t≈17, M@t≈30, S@t≈44, D@t≈55, H@t≈77, M@t≈66
  //  Higher hp/speed throughout; combos of types; kamikazes appear earlier.
  // ══════════════════════════════════════════════════════════════════════════

  var level2Events = buildEvents([

    // ── 0-14s: Fast opening — drones + kamikazes ─────────────────────────
    { t: 1.5, text: 'ENTERING BIO-MECHANICAL SECTOR' },

    // Dense drone chains
    droneChain(2.0, 6, 200, { speed: 145, amp: 60, phase: 0.0 }, 0.33, 0.9),
    droneChain(4.5, 6, 340, { speed: 150, amp: 60, phase: 1.4 }, 0.33, 0.9),

    // S powerup early
    { t: 6.0, spawn: 'drone', x: 1010, y: 270, opts: { drop: 'S', speed: 140 } },

    // Kamikazes immediately
    kamikazeAmbush(8.0, 4, { speed: 110, accel: 270 }),

    // Waver pair
    waverPair(10.5, 140, 400, { hp: 7, speed: 58 }),

    // Zigzag swarm
    zigzagSwarm(12.5, 4, { speed: 220, hp: 4 }),

    // ── 14-26s: Turrets + shooters intro ─────────────────────────────────
    { t: 14.0, text: 'WARNING: DEFENSIVE FORMATIONS' },

    // Turrets both edges
    edgeTurrets(14.5, { hp: 12, speed: 48 }),

    // Drone chains overlapping
    droneChain(15.5, 5, 180, { speed: 148, amp: 55, phase: 0.4 }, 0.35, 0.9),

    // L powerup on waver
    { t: 17.0, spawn: 'waver', x: 1010, y: 260, opts: { drop: 'L', hp: 7, speed: 62 } },

    // Shooters
    { t: 18.5, spawn: 'shooter', x: 1020, y: 180, opts: { hp: 14 } },
    { t: 19.0, spawn: 'shooter', x: 1030, y: 360, opts: { hp: 14 } },

    // Kamikaze ambush during shooters
    kamikazeAmbush(20.5, 4, { speed: 120, accel: 280 }),

    // Mixed wave: waver pair + zigzag
    waverPair(22.5, 160, 380, { hp: 7, speed: 60 }),
    zigzagSwarm(24.0, 5, { speed: 230, hp: 4 }),

    // ── 26-40s: Escalating combos ─────────────────────────────────────────
    { t: 26.5, text: 'SWARM INCOMING' },

    // Drone + kamikaze interleaved
    droneChain(27.0, 6, 220, { speed: 155, amp: 58, phase: 0.6 }, 0.34, 1.0),
    kamikazeAmbush(29.0, 3, { speed: 115, accel: 290 }),

    // M powerup on shooter
    { t: 30.0, spawn: 'shooter', x: 1020, y: 270, opts: { drop: 'M', hp: 16 } },

    // Zigzag + turret
    zigzagSwarm(32.0, 5, { speed: 240, hp: 5 }),
    edgeTurrets(33.5, { hp: 14, speed: 46 }),

    // Waver wall (3 wavers)
    { t: 35.5, spawn: 'waver', x: 1010, y: 130, opts: { hp: 8, speed: 62 } },
    { t: 36.0, spawn: 'waver', x: 1020, y: 270, opts: { hp: 8, speed: 62 } },
    { t: 36.5, spawn: 'waver', x: 1030, y: 410, opts: { hp: 8, speed: 62 } },

    // Kamikaze ambush
    kamikazeAmbush(38.0, 5, { speed: 125, accel: 300 }),

    // ── 40-55s: Heavy phase — shooters + kamikazes ────────────────────────
    { t: 40.5, text: 'WARNING: ELITE UNITS' },

    // Shooter mini-wall
    { t: 41.0, spawn: 'shooter', x: 1010, y: 140, opts: { hp: 16 } },
    { t: 41.5, spawn: 'shooter', x: 1020, y: 270, opts: { hp: 16 } },
    { t: 42.0, spawn: 'shooter', x: 1030, y: 400, opts: { hp: 16 } },

    // S powerup mid-level
    { t: 44.0, spawn: 'drone', x: 1010, y: 270, opts: { drop: 'S', speed: 148, amp: 55 } },

    // Dense drone chains
    droneChain(44.5, 6, 170, { speed: 158, amp: 58, phase: 0.0 }, 0.32, 0.85),
    droneChain(46.0, 6, 370, { speed: 158, amp: 58, phase: 1.9 }, 0.32, 0.85),

    // Zigzag + kamikaze simultaneous
    zigzagSwarm(48.5, 5, { speed: 245, hp: 5 }),
    kamikazeAmbush(49.0, 4, { speed: 130, accel: 310 }),

    // Waver pair + turrets
    waverPair(51.0, 150, 390, { hp: 9, speed: 58 }),
    edgeTurrets(52.0, { hp: 16, speed: 44 }),

    // D powerup on waver
    { t: 55.0, spawn: 'waver', x: 1020, y: 270, opts: { drop: 'D', hp: 9, speed: 60 } },

    // ── 55-72s: Relentless assault ────────────────────────────────────────
    { t: 56.5, text: 'SECTOR OVERRUN' },

    // Double drone chains + kamikazes
    droneChain(57.0, 6, 200, { speed: 162, amp: 60, phase: 0.5 }, 0.32, 0.9),
    droneChain(58.5, 6, 340, { speed: 162, amp: 60, phase: 2.1 }, 0.32, 0.9),
    kamikazeAmbush(60.0, 5, { speed: 135, accel: 320 }),

    // Shooter + waver combo
    { t: 62.0, spawn: 'shooter', x: 1010, y: 200, opts: { hp: 18 } },
    { t: 62.5, spawn: 'shooter', x: 1020, y: 340, opts: { hp: 18 } },
    waverPair(63.5, 130, 410, { hp: 10, speed: 56 }),

    // Zigzag swarm
    zigzagSwarm(65.5, 5, { speed: 250, hp: 6 }),

    // M powerup mid-late
    { t: 66.0, spawn: 'waver', x: 1020, y: 270, opts: { drop: 'M', hp: 10, speed: 58 } },

    // Turret pair + drone
    edgeTurrets(68.0, { hp: 18, speed: 42 }),
    droneChain(69.0, 5, 250, { speed: 165, amp: 55, phase: 0.3 }, 0.33, 0.9),

    // Kamikaze surge
    kamikazeAmbush(71.0, 6, { speed: 140, accel: 330 }),

    // ── 72-90s: Final brutal gauntlet ────────────────────────────────────
    { t: 73.0, text: 'WARNING: FINAL DEFENSES' },

    // H powerup before boss (critical)
    { t: 77.0, spawn: 'waver', x: 1020, y: 270, opts: { drop: 'H', hp: 10, speed: 56 } },

    // Mixed mega-wave: shooters + turrets
    { t: 73.5, spawn: 'shooter', x: 1010, y: 150, opts: { hp: 20 } },
    { t: 74.0, spawn: 'shooter', x: 1020, y: 270, opts: { hp: 20 } },
    { t: 74.5, spawn: 'shooter', x: 1030, y: 390, opts: { hp: 20 } },
    edgeTurrets(76.0, { hp: 20, speed: 40 }),

    // Drone + zigzag + kamikaze mix
    droneChain(78.0, 6, 200, { speed: 165, amp: 58, phase: 0.0 }, 0.31, 0.85),
    zigzagSwarm(79.5, 5, { speed: 255, hp: 6 }),
    kamikazeAmbush(81.0, 5, { speed: 145, accel: 340 }),

    // Waver trio
    { t: 82.5, spawn: 'waver', x: 1010, y: 130, opts: { hp: 11, speed: 56 } },
    { t: 83.0, spawn: 'waver', x: 1020, y: 270, opts: { hp: 11, speed: 56 } },
    { t: 83.5, spawn: 'waver', x: 1030, y: 410, opts: { hp: 11, speed: 56 } },

    // Final drone surge
    droneChain(85.0, 6, 170, { speed: 168, amp: 60, phase: 0.8 }, 0.31, 0.9),
    droneChain(86.5, 6, 370, { speed: 168, amp: 60, phase: 2.3 }, 0.31, 0.9),

    // Final kamikaze ambush
    kamikazeAmbush(88.5, 6, { speed: 150, accel: 350 }),

    // Zigzag last wave
    zigzagSwarm(90.5, 5, { speed: 260, hp: 7 }),

    // ── Boss sequence ──────────────────────────────────────────────────────
    { t: 94.0, text: 'WARNING: BIO-CORE DETECTED' },
    { t: 96.0, boss: 'boss2' }

  ]);

  // ══════════════════════════════════════════════════════════════════════════
  //  Export
  // ══════════════════════════════════════════════════════════════════════════

  var LEVELS = {};

  LEVELS[1] = {
    name: 'Nebula Approach',
    music: 'level1',
    bossMusic: 'boss',
    events: level1Events
  };

  LEVELS[2] = {
    name: 'The Bio-Core',
    music: 'level2',
    bossMusic: 'boss',
    events: level2Events
  };

  window.LEVELS = LEVELS;

}());
