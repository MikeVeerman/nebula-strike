// player.js  — window.Player, window.PowerUp, window.POWERUP_TYPES, window.POWERUP_INFO
// No ES modules; plain script. Requires: Assets, Effects (from other agents).

(function (window) {
  'use strict';

  // ─── Constants ───────────────────────────────────────────────────────────────
  var CANVAS_W = 960;
  var CANVAS_H = 540;
  var MARGIN   = 18;          // px clamp margin from edge

  var BASE_SPEED      = 260;  // px/s
  var SPEED_STACK_INC = 70;   // added per 'S' pickup
  var MAX_SPEED_STACKS = 3;

  var FIRE_COOLDOWN   = 0.14; // s between tap shots
  var CHARGE_GRACE    = 0.4;  // s hold before charge starts accumulating
  var CHARGE_FULL     = 1.2;  // s to fill charge from 0→1 after grace
  var CHARGE_THRESHOLD = 0.35;

  var BULLET_SPEED    = 600;  // px/s  (cyan bolt)
  var LASER_SPEED     = 820;  // px/s  (laser bolt)
  var MISSILE_SPEED   = 420;  // px/s  (missile, then homes)
  var CHARGE_SPEED    = 900;  // px/s  (charge beam)

  var BULLET_DMG      = 1;
  var LASER_DMG       = 2;
  var MISSILE_DMG     = 3;

  var MISSILE_EVERY   = 3;    // every 3rd shot fires a missile
  var DRONE_RADIUS    = 34;
  var DRONE_ORBIT_SPEED = 1.8; // rad/s

  var RESPAWN_X = 80;
  var RESPAWN_Y = 270;
  var INVULN_AFTER_HIT  = 1.0;  // s
  var INVULN_AFTER_SPAWN = 2.0; // s
  var RESPAWN_DELAY      = 2.0; // s

  // ─── Exports ─────────────────────────────────────────────────────────────────
  var POWERUP_TYPES = ['S', 'L', 'M', 'H', 'D'];
  var POWERUP_INFO  = { S: 'Speed', L: 'Laser', M: 'Missiles', H: 'Shield', D: 'Drone' };

  // ─── Helper: safe Assets.draw (won't crash if Assets not yet loaded) ──────────
  function adraw(ctx, name, x, y, t, opts) {
    if (window.Assets && window.Assets.draw) {
      window.Assets.draw(ctx, name, x, y, t, opts);
    }
  }

  // ─── Helper: safe Effects calls ───────────────────────────────────────────────
  function fx_trail(x, y, color)       { if (window.Effects) Effects.trail(x, y, color); }
  function fx_sparks(x, y, n, color)   { if (window.Effects) Effects.sparks(x, y, n, color); }
  function fx_explosion(x, y, scale)   { if (window.Effects) Effects.explosion(x, y, scale); }

  // ─── Bullet factories ─────────────────────────────────────────────────────────

  /**
   * Standard cyan bolt or laser bolt
   * @param {number} x  @param {number} y
   * @param {'bullet'|'laser'} kind
   * @param {number} vx  @param {number} vy  (velocity)
   * @param {number} dmg
   * @param {boolean} pierce
   */
  function makeBolt(x, y, kind, vx, vy, dmg, pierce) {
    var spriteName = (kind === 'laser') ? 'playerLaser' : 'playerBullet';
    var w = (kind === 'laser') ? 28 : 14;
    var h = (kind === 'laser') ? 6  : 5;
    var t = 0;
    return {
      x: x, y: y,
      w: w, h: h,
      dmg: dmg,
      dead: false,
      pierce: !!pierce,
      _vx: vx, _vy: vy,
      _t: 0,
      update: function (dt /*, game */) {
        this._t += dt;
        this.x += this._vx * dt;
        this.y += this._vy * dt;
        if (this.x > CANVAS_W + 100 || this.x < -100 ||
            this.y < -100 || this.y > CANVAS_H + 100) {
          this.dead = true;
        }
      },
      draw: function (ctx /*, game */) {
        adraw(ctx, spriteName, this.x, this.y, this._t);
      }
    };
  }

  /**
   * Homing missile
   */
  function makeMissile(x, y, game) {
    var missile = {
      x: x, y: y,
      w: 16, h: 8,
      dmg: MISSILE_DMG,
      dead: false,
      pierce: false,
      _vx: MISSILE_SPEED,
      _vy: 0,
      _t: 0,
      _turnRate: 2.2, // rad/s
      update: function (dt, g) {
        this._t += dt;
        // Find nearest enemy
        var target = null;
        var minDist = Infinity;
        if (g && g.enemies) {
          for (var i = 0; i < g.enemies.length; i++) {
            var e = g.enemies[i];
            if (!e.dead && e.x > this.x) {
              var dx = e.x - this.x;
              var dy = e.y - this.y;
              var dist = Math.sqrt(dx * dx + dy * dy);
              if (dist < minDist) { minDist = dist; target = e; }
            }
          }
          // also check boss
          if (g.boss && !g.boss.dead) {
            var dx = g.boss.x - this.x;
            var dy = g.boss.y - this.y;
            var dist = Math.sqrt(dx * dx + dy * dy);
            if (dist < minDist) { target = g.boss; }
          }
        }
        if (target) {
          var tx = target.x - this.x;
          var ty = target.y - this.y;
          var tAngle = Math.atan2(ty, tx);
          var curAngle = Math.atan2(this._vy, this._vx);
          var diff = tAngle - curAngle;
          // Wrap diff to [-π, π]
          while (diff >  Math.PI) diff -= 2 * Math.PI;
          while (diff < -Math.PI) diff += 2 * Math.PI;
          var maxTurn = this._turnRate * dt;
          var turn = Math.max(-maxTurn, Math.min(maxTurn, diff));
          curAngle += turn;
          this._vx = Math.cos(curAngle) * MISSILE_SPEED;
          this._vy = Math.sin(curAngle) * MISSILE_SPEED;
        }
        this.x += this._vx * dt;
        this.y += this._vy * dt;
        if (this.x > CANVAS_W + 100 || this.x < -100 ||
            this.y < -100 || this.y > CANVAS_H + 100) {
          this.dead = true;
        }
      },
      draw: function (ctx /*, game */) {
        var angle = Math.atan2(this._vy, this._vx);
        adraw(ctx, 'playerMissile', this.x, this.y, this._t, { rot: angle });
      }
    };
    return missile;
  }

  /**
   * Charge beam
   */
  function makeChargeBeam(x, y, charge) {
    var dmg = Math.max(3, Math.ceil(8 * charge));
    var h   = 24 + 56 * charge;
    var w   = 80 + 120 * charge;
    return {
      x: x, y: y,
      w: w, h: h,
      dmg: dmg,
      dead: false,
      pierce: true,
      _vx: CHARGE_SPEED,
      _charge: charge,
      _t: 0,
      update: function (dt /*, game */) {
        this._t += dt;
        this.x += this._vx * dt;
        if (this.x > CANVAS_W + 200) { this.dead = true; }
      },
      draw: function (ctx /*, game */) {
        adraw(ctx, 'chargeBeam', this.x, this.y, this._t, { scale: 0.5 + this._charge * 0.8 });
      }
    };
  }

  // ─── Player ───────────────────────────────────────────────────────────────────

  function Player(game) {
    // Position & size
    this.x = RESPAWN_X;
    this.y = RESPAWN_Y;
    this.w = 48;
    this.h = 28;

    // Status
    this.lives        = 3;
    this.dead         = false;
    this.respawnTimer = 0;
    this.invuln       = 0; // seconds of invulnerability remaining

    // Movement
    this._speedStacks = 0;

    // Weapons
    this.powerLevel   = 1;   // 1..3
    this._hasLaser    = false;
    this._hasMissiles = false;
    this._shotCounter = 0;   // tracks every-Nth for missiles
    this._fireCooldown = 0;

    // Charge
    this.charge       = 0;   // 0..1
    this.charging     = false;
    this._fireHeld    = 0;   // seconds button has been held
    this._chargeActive = false; // past grace period?

    // Shield
    this.shield = 0; // 0..3

    // Drones
    this.drones = [];  // [{angle}]

    // Communication
    this.justFired = null; // 'shoot'|'laser'|'missile'|'beam'|null

    // Internal timer for animation
    this._t = 0;

    // Trail timer
    this._trailTimer = 0;
  }

  Player.prototype.update = function (dt, game, input) {
    // Clear justFired at start of frame
    this.justFired = null;

    // ── Dead / respawn handling ──────────────────────────────────────────────
    if (this.dead) {
      if (this.respawnTimer > 0) {
        this.respawnTimer -= dt;
        if (this.respawnTimer <= 0 && this.lives > 0) {
          this._respawn();
        }
      }
      return; // don't process movement/fire while dead
    }

    this._t += dt;

    // ── Invulnerability countdown ────────────────────────────────────────────
    if (this.invuln > 0) { this.invuln -= dt; }

    // ── Movement ────────────────────────────────────────────────────────────
    var speed = BASE_SPEED + this._speedStacks * SPEED_STACK_INC;
    var dx = 0, dy = 0;
    if (input.left)  dx -= 1;
    if (input.right) dx += 1;
    if (input.up)    dy -= 1;
    if (input.down)  dy += 1;

    // Normalise diagonal
    if (dx !== 0 && dy !== 0) {
      var len = Math.SQRT2;
      dx /= len;
      dy /= len;
    }

    this.x += dx * speed * dt;
    this.y += dy * speed * dt;

    // Clamp to canvas
    this.x = Math.max(MARGIN + this.w / 2, Math.min(CANVAS_W - MARGIN - this.w / 2, this.x));
    this.y = Math.max(MARGIN + this.h / 2, Math.min(CANVAS_H - MARGIN - this.h / 2, this.y));

    // Engine trail effect when moving
    this._trailTimer -= dt;
    if ((dx !== 0 || dy !== 0) && this._trailTimer <= 0) {
      fx_trail(this.x - 30, this.y + (Math.random() - 0.5) * 8, '#4af');
      this._trailTimer = 0.04;
    }

    // ── Update drone angles ──────────────────────────────────────────────────
    for (var i = 0; i < this.drones.length; i++) {
      this.drones[i].angle += DRONE_ORBIT_SPEED * dt;
    }

    // ── Fire cooldown ────────────────────────────────────────────────────────
    if (this._fireCooldown > 0) { this._fireCooldown -= dt; }

    // ── Fire / charge logic ──────────────────────────────────────────────────
    if (input.fire) {
      this._fireHeld += dt;

      // Start charge after grace period
      if (this._fireHeld >= CHARGE_GRACE && !this._chargeActive) {
        this._chargeActive = true;
      }
      if (this._chargeActive) {
        this.charge = Math.min(1, this.charge + dt / CHARGE_FULL);
        this.charging = this.charge > 0;
      } else {
        // Still in tap-fire window — fire if cooldown ready
        if (this._fireCooldown <= 0) {
          this._fireTap(game);
        }
      }
    } else {
      // Fire button released
      if (this._chargeActive && this.charge >= CHARGE_THRESHOLD) {
        // Release charge beam
        this._releaseChargeBeam(game);
      } else if (!this._chargeActive && this._fireHeld > 0 && this._fireCooldown <= 0) {
        // Short tap that didn't reach charge — fire once
        this._fireTap(game);
      }
      // Reset charge state
      this._fireHeld     = 0;
      this._chargeActive = false;
      this.charge        = 0;
      this.charging      = false;
    }
  };

  // ── Firing helpers ────────────────────────────────────────────────────────────

  Player.prototype._fireTap = function (game) {
    this._fireCooldown = FIRE_COOLDOWN;
    this._shotCounter++;

    var firedMissile = false;
    if (this._hasMissiles && this._shotCounter % MISSILE_EVERY === 0) {
      // Fire missile from player center
      var m = makeMissile(this.x + this.w / 2, this.y, game);
      game.addPlayerBullet(m);
      // Also drones fire missiles
      for (var d = 0; d < this.drones.length; d++) {
        var dp = this._dronePos(d);
        var dm = makeMissile(dp.x + this.w / 2, dp.y, game);
        dm.dmg = Math.max(1, Math.ceil(dm.dmg / 2));
        game.addPlayerBullet(dm);
      }
      this.justFired = 'missile';
      firedMissile = true;
    }

    // Always also fire primary (bolts/lasers)
    this._firePrimary(game);
    if (!firedMissile) {
      this.justFired = this._hasLaser ? 'laser' : 'shoot';
    }
  };

  Player.prototype._firePrimary = function (game) {
    var isLaser = this._hasLaser;
    var spd  = isLaser ? LASER_SPEED  : BULLET_SPEED;
    var dmg  = isLaser ? LASER_DMG    : BULLET_DMG;
    var kind = isLaser ? 'laser'      : 'bullet';
    var pierce = isLaser;

    // Spread offsets based on powerLevel
    var offsets = this._spreadOffsets();

    for (var i = 0; i < offsets.length; i++) {
      var oy = offsets[i];
      var b = makeBolt(this.x + this.w / 2, this.y + oy, kind, spd, 0, dmg, pierce);
      game.addPlayerBullet(b);
    }

    // Drone mirror fire (half damage)
    for (var d = 0; d < this.drones.length; d++) {
      var dp = this._dronePos(d);
      for (var i = 0; i < offsets.length; i++) {
        var b2 = makeBolt(dp.x + this.w / 2, dp.y + offsets[i], kind, spd, 0,
                          Math.max(1, Math.ceil(dmg / 2)), pierce);
        game.addPlayerBullet(b2);
      }
    }
  };

  /**
   * Returns array of y-offsets for shot spread based on powerLevel.
   */
  Player.prototype._spreadOffsets = function () {
    switch (this.powerLevel) {
      case 1: return [-6, 6];         // twin
      case 2: return [-10, 0, 10];    // triple
      case 3: return [-14, -5, 5, 14]; // quad
      default: return [-6, 6];
    }
  };

  Player.prototype._releaseChargeBeam = function (game) {
    var beam = makeChargeBeam(this.x + this.w / 2, this.y, this.charge);
    game.addPlayerBullet(beam);
    this.justFired = 'beam';
    // Also small screen shake
    if (game.shake) { game.shake(6 + Math.round(this.charge * 8)); }
  };

  Player.prototype._dronePos = function (i) {
    var angle = this.drones[i].angle + (i * Math.PI); // opposite phases
    return {
      x: this.x + Math.cos(angle) * DRONE_RADIUS,
      y: this.y + Math.sin(angle) * DRONE_RADIUS
    };
  };

  // ── Respawn ───────────────────────────────────────────────────────────────────

  Player.prototype._respawn = function () {
    this.dead         = false;
    this.x            = RESPAWN_X;
    this.y            = RESPAWN_Y;
    this.invuln       = INVULN_AFTER_SPAWN;
    this.charge       = 0;
    this.charging     = false;
    this._fireHeld    = 0;
    this._chargeActive = false;
    this._fireCooldown = 0;
  };

  // ── Hit / death ───────────────────────────────────────────────────────────────

  Player.prototype.hit = function (game) {
    if (this.dead) return;
    if (this.invuln > 0) return; // still invulnerable

    if (this.shield > 0) {
      this.shield--;
      fx_sparks(this.x, this.y, 10, '#0ff');
      this.invuln = INVULN_AFTER_HIT;
      return;
    }

    // Death
    fx_explosion(this.x, this.y, 3);
    // AudioSys.sfx('playerDeath') — engine handles this per spec
    this.lives--;

    // Drop weapon one tier
    this.powerLevel = Math.max(1, this.powerLevel - 1);
    if (this.drones.length > 0) { this.drones.pop(); }

    this.dead         = true;
    this.respawnTimer = RESPAWN_DELAY;
    this.charge       = 0;
    this.charging     = false;
    this._chargeActive = false;
  };

  // ── Apply powerup ─────────────────────────────────────────────────────────────

  Player.prototype.applyPowerup = function (letter, game) {
    switch (letter) {
      case 'S':
        this._speedStacks = Math.min(this._speedStacks + 1, MAX_SPEED_STACKS);
        break;
      case 'L':
        this._hasLaser = true;
        this.powerLevel = Math.min(3, this.powerLevel + 1);
        break;
      case 'M':
        this._hasMissiles = true;
        this.powerLevel = Math.min(3, this.powerLevel + 1);
        break;
      case 'H':
        this.shield = Math.min(this.shield + 1, 3);
        break;
      case 'D':
        if (this.drones.length < 2) {
          this.drones.push({ angle: Math.PI * this.drones.length });
        }
        break;
    }
    if (game && game.addScore) { game.addScore(500); }
  };

  // ── Draw ──────────────────────────────────────────────────────────────────────

  Player.prototype.draw = function (ctx, game) {
    if (this.dead) return;

    // Invulnerability blink (alternate every 0.1s)
    if (this.invuln > 0) {
      var blinkOn = (Math.floor(this._t / 0.08) % 2 === 0);
      if (!blinkOn) return;
    }

    ctx.save();

    // Draw shield bubble if active
    if (this.shield > 0) {
      ctx.save();
      ctx.strokeStyle = 'rgba(0,255,255,' + (0.4 + 0.2 * Math.sin(this._t * 6)) + ')';
      ctx.lineWidth   = 3 + this.shield;
      ctx.shadowColor = '#0ff';
      ctx.shadowBlur  = 12 + this.shield * 4;
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.w * 0.7 + 4, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Slight banking: y-offset on the engine-flame portion — achieved by a gentle skew
    // The actual banking is subtle; we just shift the draw anchor slightly
    var bankOffset = 0;
    // (banking via flame y-offset is internal to sprite; we use the plain draw call)

    // Main ship body
    adraw(ctx, 'player', this.x, this.y, this._t);

    // Drone pods
    for (var i = 0; i < this.drones.length; i++) {
      var dp = this._dronePos(i);
      adraw(ctx, 'drone_option', dp.x, dp.y, this._t);
    }

    // Charge glow at the nose while charging
    if (this.charging && this.charge > 0) {
      var noseX = this.x + this.w / 2;
      var noseY = this.y;
      adraw(ctx, 'chargeGlow', noseX, noseY, this._t,
            { scale: 0.3 + this.charge * 1.2, alpha: 0.4 + this.charge * 0.6 });
    }

    ctx.restore();
  };

  // ─── PowerUp ──────────────────────────────────────────────────────────────────

  function PowerUp(letter, x, y) {
    this.letter = letter;
    this.x      = x;
    this.y      = y;
    this.w      = 26;
    this.h      = 26;
    this.dead   = false;
    this._t     = 0;
    this._baseY = y;
  }

  PowerUp.prototype.update = function (dt /*, game */) {
    this._t += dt;
    this.x -= 60 * dt;                                    // drift left
    this.y  = this._baseY + Math.sin(this._t * 2.2) * 8; // gentle bob

    if (this.x < -100) { this.dead = true; }
  };

  PowerUp.prototype.draw = function (ctx /*, game */) {
    adraw(ctx, 'powerup_' + this.letter, this.x, this.y, this._t);
  };

  // ─── Attach to window ────────────────────────────────────────────────────────
  window.POWERUP_TYPES = POWERUP_TYPES;
  window.POWERUP_INFO  = POWERUP_INFO;
  window.Player        = Player;
  window.PowerUp       = PowerUp;

}(window));
