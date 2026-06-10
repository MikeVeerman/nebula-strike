// enemies.js — window.Enemies
// All enemy types per NEBULA STRIKE spec.
// Entity protocol: { x, y, w, h, hp, score, drop, dead, update(dt,game), draw(ctx,game) }

(function () {
  'use strict';

  // ── Bullet factory ─────────────────────────────────────────────────────────
  function makeBullet(x, y, vx, vy, dmg) {
    return {
      x: x, y: y, w: 10, h: 10,
      vx: vx, vy: vy,
      dmg: dmg || 1,
      dead: false,
      update: function (dt) {
        this.x += this.vx * dt;
        this.y += this.vy * dt;
        if (this.x < -60 || this.x > 1060 || this.y < -60 || this.y > 600) {
          this.dead = true;
        }
      },
      draw: function (ctx) {
        if (typeof Assets !== 'undefined' && Assets.sprites['enemyBullet']) {
          Assets.draw(ctx, 'enemyBullet', this.x, this.y, this._t || 0);
          this._t = (this._t || 0) + 0.016;
        } else {
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = 0.95;
          ctx.beginPath();
          ctx.arc(this.x, this.y, 5, 0, Math.PI * 2);
          ctx.fillStyle = '#ff4400';
          ctx.shadowColor = '#ff8800';
          ctx.shadowBlur = 10;
          ctx.fill();
          ctx.restore();
        }
      }
    };
  }

  // ── Aim helper ─────────────────────────────────────────────────────────────
  function aimAngle(e, game) {
    if (!game.player || game.player.dead) return null;
    var dx = game.player.x - e.x;
    var dy = game.player.y - e.y;
    return Math.atan2(dy, dx);
  }

  // ── Hit-flash draw helper ──────────────────────────────────────────────────
  // Draws sprite, then if flash>0 overlays a white-tinted copy.
  function drawWithFlash(ctx, spriteName, e) {
    var t = e._t || 0;
    if (typeof Assets !== 'undefined') {
      Assets.draw(ctx, spriteName, e.x, e.y, t);
      if (e.flash > 0) {
        ctx.save();
        // Draw sprite again at reduced opacity white overlay
        var alpha = Math.min(1, e.flash * 8);
        Assets.draw(ctx, spriteName, e.x, e.y, t, { alpha: alpha });
        // White glow
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = alpha * 0.5;
        ctx.beginPath();
        ctx.arc(e.x, e.y, (e.w + e.h) * 0.35, 0, Math.PI * 2);
        ctx.fillStyle = '#ffffff';
        ctx.fill();
        ctx.restore();
      }
    } else {
      // Fallback colored rect
      ctx.save();
      ctx.fillStyle = e.flash > 0 ? '#ffffff' : (e._color || '#ff4444');
      ctx.fillRect(e.x - e.w / 2, e.y - e.h / 2, e.w, e.h);
      ctx.restore();
    }
  }

  // ══════════════════════════════════════════════════════════════════════════
  //  ENEMY TYPES
  // ══════════════════════════════════════════════════════════════════════════

  function createDrone(x, y, opts) {
    opts = opts || {};
    var e = {
      x: x, y: y, w: 28, h: 22,
      hp: opts.hp || 2,
      score: 80, drop: opts.drop || null,
      dead: false,
      _t: 0,
      _speed: opts.speed || 120,
      _amp: opts.amp || 55,
      _phase: opts.phase || 0,
      _baseY: y,
      flash: 0,
      _color: '#ff6600',
      update: function (dt, game) {
        this._t += dt;
        this.x -= this._speed * dt;
        this.y = this._baseY + Math.sin(this._t * 2.2 + this._phase) * this._amp;
        if (this.x < -100) this.dead = true;
        if (this.flash > 0) this.flash -= dt;
      },
      draw: function (ctx) {
        drawWithFlash(ctx, 'drone', this);
      }
    };
    return e;
  }

  function createWaver(x, y, opts) {
    opts = opts || {};
    var e = {
      x: x, y: y, w: 38, h: 30,
      hp: opts.hp || 5,
      score: 150, drop: opts.drop || null,
      dead: false,
      _t: 0,
      _speed: opts.speed || 65,
      _amp: opts.amp || 100,
      _phase: opts.phase || 0,
      _baseY: y,
      _fireTimer: 1.2 + Math.random() * 0.8,
      flash: 0,
      _color: '#cc44ff',
      update: function (dt, game) {
        this._t += dt;
        this.x -= this._speed * dt;
        this.y = this._baseY + Math.sin(this._t * 1.4 + this._phase) * this._amp;
        this._fireTimer -= dt;
        if (this._fireTimer <= 0) {
          this._fireTimer = 2.0 + Math.random() * 1.2;
          var ang = aimAngle(this, game);
          if (ang !== null) {
            var spd = 220;
            game.addEnemyBullet(makeBullet(this.x, this.y, Math.cos(ang) * spd, Math.sin(ang) * spd, 1));
          }
        }
        if (this.x < -100) this.dead = true;
        if (this.flash > 0) this.flash -= dt;
      },
      draw: function (ctx) {
        drawWithFlash(ctx, 'waver', this);
      }
    };
    return e;
  }

  function createTurret(x, y, opts) {
    opts = opts || {};
    var edge = opts.edge || 'top';
    var targetY = (edge === 'top') ? 40 : 500;
    var e = {
      x: x, y: y, w: 34, h: 28,
      hp: opts.hp || 8,
      score: 200, drop: opts.drop || null,
      dead: false,
      _t: 0,
      _speed: opts.speed || 50,
      _targetY: targetY,
      _edge: edge,
      _fireTimer: 1.8,
      _burstCount: 0,
      _burstTimer: 0,
      flash: 0,
      _color: '#ff8800',
      update: function (dt, game) {
        this._t += dt;
        this.x -= this._speed * dt;
        // Crawl toward edge
        var dy = this._targetY - this.y;
        this.y += Math.sign(dy) * Math.min(Math.abs(dy), 90 * dt);

        // Burst fire
        if (this._burstCount > 0) {
          this._burstTimer -= dt;
          if (this._burstTimer <= 0) {
            this._burstTimer = 0.18;
            this._burstCount--;
            var ang = aimAngle(this, game);
            if (ang !== null) {
              var spd = 240;
              game.addEnemyBullet(makeBullet(this.x, this.y, Math.cos(ang) * spd, Math.sin(ang) * spd, 1));
            }
          }
        } else {
          this._fireTimer -= dt;
          if (this._fireTimer <= 0) {
            this._fireTimer = 2.0 + Math.random() * 0.8;
            this._burstCount = 3;
            this._burstTimer = 0;
          }
        }
        if (this.x < -100) this.dead = true;
        if (this.flash > 0) this.flash -= dt;
      },
      draw: function (ctx) {
        drawWithFlash(ctx, 'turret', this);
      }
    };
    return e;
  }

  function createZigzag(x, y, opts) {
    opts = opts || {};
    var initDir = (y < 270) ? 1 : -1;
    var e = {
      x: x, y: y, w: 26, h: 20,
      hp: opts.hp || 3,
      score: 120, drop: opts.drop || null,
      dead: false,
      _t: 0,
      _speed: opts.speed || 200,
      _vy: 180 * initDir,
      flash: 0,
      _color: '#ff2266',
      update: function (dt) {
        this._t += dt;
        this.x -= this._speed * dt;
        this.y += this._vy * dt;
        if (this.y < 20) { this.y = 20; this._vy = Math.abs(this._vy); }
        if (this.y > 520) { this.y = 520; this._vy = -Math.abs(this._vy); }
        if (this.x < -100) this.dead = true;
        if (this.flash > 0) this.flash -= dt;
      },
      draw: function (ctx) {
        drawWithFlash(ctx, 'zigzag', this);
      }
    };
    return e;
  }

  function createShooter(x, y, opts) {
    opts = opts || {};
    var e = {
      x: x, y: y, w: 40, h: 30,
      hp: opts.hp || 10,
      score: 250, drop: opts.drop || null,
      dead: false,
      _t: 0,
      _speed: opts.speed || 90,
      _stopX: opts.stopX || 680,
      _stopped: false,
      _stopTimer: 0,
      _fireTimer: 0.6,
      _volleyCount: 0,
      _leaving: false,
      flash: 0,
      _color: '#ff6600',
      update: function (dt, game) {
        this._t += dt;
        if (!this._leaving) {
          if (!this._stopped) {
            this.x -= this._speed * dt;
            if (this.x <= this._stopX) {
              this.x = this._stopX;
              this._stopped = true;
              this._stopTimer = 3.5;
            }
          } else {
            this._stopTimer -= dt;
            this._fireTimer -= dt;
            if (this._fireTimer <= 0 && this._volleyCount < 4) {
              this._fireTimer = 0.5;
              this._volleyCount++;
              // 3-bullet spread
              var speeds = [280, 280, 280];
              var angles = [-0.2, 0, 0.2];
              var baseAng = aimAngle(this, game);
              if (baseAng === null) baseAng = Math.PI;
              for (var i = 0; i < 3; i++) {
                var a = baseAng + angles[i];
                game.addEnemyBullet(makeBullet(this.x, this.y, Math.cos(a) * speeds[i], Math.sin(a) * speeds[i], 1));
              }
            }
            if (this._stopTimer <= 0 || this._volleyCount >= 4) {
              this._leaving = true;
            }
          }
        } else {
          this.x -= this._speed * 1.3 * dt;
        }
        if (this.x < -100) this.dead = true;
        if (this.flash > 0) this.flash -= dt;
      },
      draw: function (ctx) {
        drawWithFlash(ctx, 'shooter', this);
      }
    };
    return e;
  }

  function createKamikaze(x, y, opts) {
    opts = opts || {};
    var e = {
      x: x, y: y, w: 22, h: 18,
      hp: opts.hp || 2,
      score: 100, drop: opts.drop || null,
      dead: false,
      _t: 0,
      _speed: opts.speed || 80,
      _maxSpeed: 380,
      _accel: opts.accel || 260,
      _lockedY: null,
      flash: 0,
      _color: '#ff2200',
      update: function (dt, game) {
        this._t += dt;
        // Lock onto player Y after short delay
        if (this._lockedY === null && this._t > 0.3) {
          this._lockedY = (game.player && !game.player.dead) ? game.player.y : y;
        }
        if (this._lockedY !== null) {
          var dy = this._lockedY - this.y;
          this.y += Math.sign(dy) * Math.min(Math.abs(dy), 200 * dt);
        }
        this._speed = Math.min(this._maxSpeed, this._speed + this._accel * dt);
        this.x -= this._speed * dt;
        if (this.x < -100) this.dead = true;
        if (this.flash > 0) this.flash -= dt;
      },
      draw: function (ctx) {
        drawWithFlash(ctx, 'kamikaze', this);
      }
    };
    return e;
  }

  // ── BOSS 1: Dreadnought ────────────────────────────────────────────────────
  function createBoss1(x, y, opts) {
    opts = opts || {};
    var e = {
      x: x, y: y, w: 170, h: 110,
      hp: opts.hp || 600,
      maxHp: opts.hp || 600,
      score: 5000, drop: null,
      dead: false,
      _t: 0,
      _phase: 0,          // 0=entering, 1=combat
      _targetX: 790,
      _baseY: y,
      _sineT: 0,
      _attackPhase: 0,    // 0=fanSpread, 1=aimedBurst, 2=summon
      _attackTimer: 0,
      _burstCount: 0,
      _burstTimer: 0,
      _telegraphTimer: 0,
      _droneSummoned: false,
      flash: 0,
      update: function (dt, game) {
        this._t += dt;
        this.flash = Math.max(0, this.flash - dt);

        if (this._phase === 0) {
          // Enter from right
          var dx = this._targetX - this.x;
          this.x += Math.sign(dx) * Math.min(Math.abs(dx), 120 * dt);
          if (Math.abs(dx) < 2) {
            this.x = this._targetX;
            this._phase = 1;
            this._attackTimer = 1.5;
          }
          return;
        }

        // Sine drift
        this._sineT += dt;
        this.y = this._baseY + Math.sin(this._sineT * 0.7) * 80;
        this.y = Math.max(80, Math.min(460, this.y));

        // Telegraph
        if (this._telegraphTimer > 0) {
          this._telegraphTimer -= dt;
          if (this._telegraphTimer <= 0) {
            this._executeAttack(game);
          }
          return;
        }

        // Burst sub-sequence
        if (this._burstCount > 0) {
          this._burstTimer -= dt;
          if (this._burstTimer <= 0) {
            this._burstTimer = 0.18;
            this._burstCount--;
            var ang = aimAngle(this, game);
            if (ang !== null) {
              var spd = 290;
              game.addEnemyBullet(makeBullet(this.x - 50, this.y, Math.cos(ang) * spd, Math.sin(ang) * spd, 1));
            }
            if (this._burstCount <= 0) {
              this._attackTimer = 1.0;
              this._advanceAttackPhase();
            }
          }
          return;
        }

        this._attackTimer -= dt;
        if (this._attackTimer <= 0) {
          this._attackTimer = 99;
          this._telegraphTimer = 0.4;
        }
      },

      _executeAttack: function (game) {
        var i, ang, spd;
        if (this._attackPhase === 0) {
          // 5-bullet fan spread
          ang = aimAngle(this, game) || Math.PI;
          spd = 240;
          var spread = 0.30;
          for (i = -2; i <= 2; i++) {
            var a = ang + i * spread;
            game.addEnemyBullet(makeBullet(this.x - 60, this.y, Math.cos(a) * spd, Math.sin(a) * spd, 1));
          }
          this._attackTimer = 1.2;
          this._advanceAttackPhase();
        } else if (this._attackPhase === 1) {
          // 3-burst aimed shots
          this._burstCount = 3;
          this._burstTimer = 0;
        } else if (this._attackPhase === 2) {
          // Summon 3 drones
          for (i = 0; i < 3; i++) {
            var drone = createDrone(this.x - 40, this.y + (i - 1) * 70, { speed: 130, amp: 40, phase: i * 1.2 });
            game.spawnEnemy(drone);
          }
          if (typeof Effects !== 'undefined') {
            Effects.sparks(this.x, this.y, 14, '#88aaff');
          }
          if (typeof AudioSys !== 'undefined') AudioSys.sfx('shoot');
          this._attackTimer = 2.5;
          this._advanceAttackPhase();
        }
      },

      _advanceAttackPhase: function () {
        this._attackPhase = (this._attackPhase + 1) % 3;
      },

      draw: function (ctx) {
        drawWithFlash(ctx, 'boss1', this);
        // Health bar
        var bw = this.w;
        var bx = this.x - bw / 2;
        var by = this.y - this.h / 2 - 14;
        ctx.save();
        ctx.fillStyle = '#330000';
        ctx.fillRect(bx, by, bw, 6);
        ctx.fillStyle = '#ff3300';
        ctx.fillRect(bx, by, bw * (this.hp / this.maxHp), 6);
        ctx.restore();
      }
    };
    return e;
  }

  // ── BOSS 2: Bio-Core ──────────────────────────────────────────────────────
  function createBoss2(x, y, opts) {
    opts = opts || {};
    var e = {
      x: x, y: y, w: 150, h: 140,
      hp: opts.hp || 900,
      maxHp: opts.hp || 900,
      score: 8000, drop: null,
      dead: false,
      _t: 0,
      _phase: 0,          // 0=entering, 1=combat phase1, 2=enraged phase2
      _targetX: 800,
      _vy: 70,
      _ringTimer: 2.5,
      _kamikazeTimer: 4.0,
      _spiralAngle: 0,
      _spiralTimer: 0,
      _burstTimer: 0,
      _aimBurstTimer: 3.5,
      _enrageTriggered: false,
      flash: 0,
      update: function (dt, game) {
        this._t += dt;
        this.flash = Math.max(0, this.flash - dt);

        if (this._phase === 0) {
          var dx = this._targetX - this.x;
          this.x += Math.sign(dx) * Math.min(Math.abs(dx), 100 * dt);
          if (Math.abs(dx) < 2) {
            this.x = this._targetX;
            this._phase = 1;
          }
          return;
        }

        // Check phase transition
        if (this._phase === 1 && this.hp < this.maxHp * 0.4 && !this._enrageTriggered) {
          this._enrageTriggered = true;
          this._phase = 2;
          this._vy *= 1.7;
          // Visual enrage signal
          if (typeof Effects !== 'undefined') {
            Effects.sparks(this.x, this.y, 40, '#00ff88');
            Effects.sparks(this.x, this.y, 30, '#ff4400');
            Effects.explosion(this.x, this.y, 1.5);
          }
          if (typeof game.shake === 'function') game.shake(12);
          if (typeof AudioSys !== 'undefined') AudioSys.sfx('bigExplode');
        }

        // Vertical patrol
        this.y += this._vy * dt;
        if (this.y < 80) { this.y = 80; this._vy = Math.abs(this._vy); }
        if (this.y > 460) { this.y = 460; this._vy = -Math.abs(this._vy); }

        if (this._phase === 1) {
          this._updatePhase1(dt, game);
        } else {
          this._updatePhase2(dt, game);
        }
      },

      _updatePhase1: function (dt, game) {
        // Ring of 10 bullets every 2.5s
        this._ringTimer -= dt;
        if (this._ringTimer <= 0) {
          this._ringTimer = 2.5;
          for (var i = 0; i < 10; i++) {
            var ang = (i / 10) * Math.PI * 2;
            var spd = 180;
            game.addEnemyBullet(makeBullet(this.x, this.y, Math.cos(ang) * spd, Math.sin(ang) * spd, 1));
          }
        }
        // Spawn kamikazes
        this._kamikazeTimer -= dt;
        if (this._kamikazeTimer <= 0) {
          this._kamikazeTimer = 5.5;
          for (var j = 0; j < 2; j++) {
            var ky = 80 + Math.random() * 380;
            game.spawnEnemy(createKamikaze(1020, ky, { speed: 100, accel: 220 }));
          }
        }
      },

      _updatePhase2: function (dt, game) {
        // Spiral barrage: emitter angle advances each shot, every 0.12s
        this._spiralTimer -= dt;
        if (this._spiralTimer <= 0) {
          this._spiralTimer = 0.12;
          this._spiralAngle += 0.32;
          var spd = 220;
          // Two arms of spiral
          for (var arm = 0; arm < 2; arm++) {
            var a = this._spiralAngle + arm * Math.PI;
            game.addEnemyBullet(makeBullet(this.x, this.y, Math.cos(a) * spd, Math.sin(a) * spd, 1));
          }
        }
        // Occasional aimed burst
        this._aimBurstTimer -= dt;
        if (this._aimBurstTimer <= 0) {
          this._aimBurstTimer = 2.2 + Math.random() * 1.0;
          var baseAng = aimAngle(this, game);
          if (baseAng !== null) {
            for (var i = -1; i <= 1; i++) {
              var ba = baseAng + i * 0.22;
              game.addEnemyBullet(makeBullet(this.x, this.y, Math.cos(ba) * 300, Math.sin(ba) * 300, 1));
            }
          }
        }
        // Also keep spawning kamikazes faster
        this._kamikazeTimer -= dt;
        if (this._kamikazeTimer <= 0) {
          this._kamikazeTimer = 3.5;
          var ky2 = 80 + Math.random() * 380;
          game.spawnEnemy(createKamikaze(1020, ky2, { speed: 140, accel: 300 }));
        }
      },

      draw: function (ctx) {
        drawWithFlash(ctx, 'boss2', this);
        // Phase 2: green pulsing aura
        if (this._phase === 2) {
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = 0.18 + Math.sin(this._t * 8) * 0.07;
          ctx.beginPath();
          ctx.arc(this.x, this.y, this.w * 0.72, 0, Math.PI * 2);
          ctx.fillStyle = '#00ff66';
          ctx.fill();
          ctx.restore();
        }
        // Health bar
        var bw = this.w;
        var bx = this.x - bw / 2;
        var by2 = this.y - this.h / 2 - 14;
        ctx.save();
        ctx.fillStyle = '#002200';
        ctx.fillRect(bx, by2, bw, 6);
        var hpFrac = this.hp / this.maxHp;
        ctx.fillStyle = this._phase === 2 ? '#00ff44' : '#44ff88';
        ctx.fillRect(bx, by2, bw * hpFrac, 6);
        ctx.restore();
      }
    };
    return e;
  }

  // ══════════════════════════════════════════════════════════════════════════
  //  PUBLIC API
  // ══════════════════════════════════════════════════════════════════════════

  var Enemies = {
    create: function (type, x, y, opts) {
      switch (type) {
        case 'drone':    return createDrone(x, y, opts);
        case 'waver':    return createWaver(x, y, opts);
        case 'turret':   return createTurret(x, y, opts);
        case 'zigzag':   return createZigzag(x, y, opts);
        case 'shooter':  return createShooter(x, y, opts);
        case 'kamikaze': return createKamikaze(x, y, opts);
        case 'boss1':    return createBoss1(x, y, opts);
        case 'boss2':    return createBoss2(x, y, opts);
        default:
          console.warn('Enemies.create: unknown type', type);
          return createDrone(x, y, opts);
      }
    }
  };

  window.Enemies = Enemies;

}());
