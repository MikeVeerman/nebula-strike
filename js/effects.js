// effects.js — window.Effects
// Particle system: explosion, sparks, trail, floatText
// Additive blending for glow effects. Particle pool cap ~600.

(function () {
  'use strict';

  var MAX_PARTICLES = 600;
  var particles = [];
  var texts = [];

  // ── Particle pool ──────────────────────────────────────────────────────────
  function Particle(x, y, vx, vy, life, r, color, kind) {
    this.x = x;
    this.y = y;
    this.vx = vx;
    this.vy = vy;
    this.life = life;
    this.maxLife = life;
    this.r = r;
    this.color = color;
    this.kind = kind; // 'spark' | 'trail' | 'flash'
    this.dead = false;
  }

  function getParticle(x, y, vx, vy, life, r, color, kind) {
    if (particles.length >= MAX_PARTICLES) {
      // Recycle the oldest (first) particle
      var p = particles.shift();
      p.x = x; p.y = y;
      p.vx = vx; p.vy = vy;
      p.life = life; p.maxLife = life;
      p.r = r; p.color = color; p.kind = kind;
      p.dead = false;
      particles.push(p);
    } else {
      particles.push(new Particle(x, y, vx, vy, life, r, color, kind));
    }
  }

  // ── FloatText ──────────────────────────────────────────────────────────────
  function FloatText(x, y, str, color) {
    this.x = x;
    this.y = y;
    this.str = str;
    this.color = color || '#ffe066';
    this.life = 1.1;
    this.maxLife = 1.1;
    this.dead = false;
  }

  // ── Public API ─────────────────────────────────────────────────────────────
  var Effects = {

    reset: function () {
      particles.length = 0;
      texts.length = 0;
    },

    update: function (dt) {
      var i;
      for (i = particles.length - 1; i >= 0; i--) {
        var p = particles[i];
        p.life -= dt;
        if (p.life <= 0) {
          p.dead = true;
          particles.splice(i, 1);
          continue;
        }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        // Drag on sparks
        if (p.kind === 'spark') {
          p.vx *= 1 - dt * 3;
          p.vy *= 1 - dt * 3;
        }
        if (p.kind === 'trail') {
          p.vx *= 1 - dt * 5;
          p.vy *= 1 - dt * 5;
        }
      }

      for (i = texts.length - 1; i >= 0; i--) {
        var t = texts[i];
        t.life -= dt;
        t.y -= 28 * dt;
        if (t.life <= 0) {
          texts.splice(i, 1);
        }
      }
    },

    draw: function (ctx) {
      if (particles.length === 0 && texts.length === 0) return;

      ctx.save();

      // Additive blending for sparks/explosions
      ctx.globalCompositeOperation = 'lighter';

      for (var i = 0; i < particles.length; i++) {
        var p = particles[i];
        var frac = p.life / p.maxLife; // 1→0
        var alpha;

        if (p.kind === 'flash') {
          alpha = frac * 0.7;
        } else if (p.kind === 'trail') {
          alpha = frac * 0.55;
        } else {
          // spark — bright head, fades tail
          alpha = frac * 0.9;
        }

        if (alpha <= 0) continue;

        ctx.globalAlpha = alpha;
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(0.5, p.r * frac), 0, Math.PI * 2);
        ctx.fillStyle = p.color;
        ctx.fill();

        // Inner bright core for sparks
        if (p.kind === 'spark' && frac > 0.3) {
          ctx.globalAlpha = alpha * 0.6;
          ctx.beginPath();
          ctx.arc(p.x, p.y, Math.max(0.3, p.r * frac * 0.35), 0, Math.PI * 2);
          ctx.fillStyle = '#ffffff';
          ctx.fill();
        }
      }

      // Reset composite for text
      ctx.globalCompositeOperation = 'source-over';

      for (var j = 0; j < texts.length; j++) {
        var ft = texts[j];
        var tfrac = ft.life / ft.maxLife;
        ctx.globalAlpha = Math.min(1, tfrac * 2.5);
        ctx.font = 'bold 15px "Courier New", monospace';
        ctx.textAlign = 'center';
        ctx.shadowColor = ft.color;
        ctx.shadowBlur = 8;
        ctx.fillStyle = ft.color;
        ctx.fillText(ft.str, ft.x, ft.y);
      }

      ctx.shadowBlur = 0;
      ctx.globalAlpha = 1;
      ctx.textAlign = 'left';
      ctx.restore();
    },

    // ── explosion(x, y, scale) ───────────────────────────────────────────────
    // Spawns a burst of sparks + a flash circle.
    // Assets sprite animation is handled by the engine spawning an anim entity;
    // here we produce the particle effects that accompany it.
    explosion: function (x, y, scale) {
      scale = scale || 1;
      var n = Math.min(Math.floor(20 * scale), 60);
      var colors = ['#ff8800', '#ffcc00', '#ff4400', '#ffee88', '#ff6622'];

      // Flash circle
      getParticle(x, y, 0, 0, 0.18 * scale, 38 * scale, '#ffffff', 'flash');
      getParticle(x, y, 0, 0, 0.28 * scale, 28 * scale, '#ffaa44', 'flash');

      // Sparks burst
      for (var i = 0; i < n; i++) {
        var angle = Math.random() * Math.PI * 2;
        var speed = (80 + Math.random() * 220) * scale;
        var life = 0.35 + Math.random() * 0.45 * scale;
        var r = 1.5 + Math.random() * 3.5 * scale;
        var color = colors[Math.floor(Math.random() * colors.length)];
        getParticle(
          x + (Math.random() - 0.5) * 10,
          y + (Math.random() - 0.5) * 10,
          Math.cos(angle) * speed,
          Math.sin(angle) * speed,
          life, r, color, 'spark'
        );
      }

      // Try to spawn sprite animation entity if Assets available
      // (done via _spawnAnim, but we avoid a hard dep — engine or caller handles it)
      // The spec says explosion() uses Assets 'explosion'/'explosionBig' — we emit a
      // helper event that engine can pick up, but since Effects has no direct entity
      // management we store anim entities internally.
      var spriteName = scale >= 2.5 ? 'explosionBig' : 'explosion';
      _spawnAnimEntity(x, y, spriteName);
    },

    // ── sparks(x, y, n, color) ──────────────────────────────────────────────
    sparks: function (x, y, n, color) {
      color = color || '#ff8844';
      n = Math.min(n || 8, 40);
      for (var i = 0; i < n; i++) {
        var angle = Math.random() * Math.PI * 2;
        var speed = 40 + Math.random() * 180;
        var life = 0.2 + Math.random() * 0.35;
        var r = 1 + Math.random() * 2.5;
        getParticle(
          x + (Math.random() - 0.5) * 6,
          y + (Math.random() - 0.5) * 6,
          Math.cos(angle) * speed,
          Math.sin(angle) * speed,
          life, r, color, 'spark'
        );
      }
    },

    // ── trail(x, y, color) ──────────────────────────────────────────────────
    trail: function (x, y, color) {
      color = color || '#4488ff';
      var vx = -20 + (Math.random() - 0.5) * 30;
      var vy = (Math.random() - 0.5) * 30;
      getParticle(x, y, vx, vy, 0.18 + Math.random() * 0.12, 2.5 + Math.random() * 2, color, 'trail');
    },

    // ── floatText(x, y, str, color) ─────────────────────────────────────────
    floatText: function (x, y, str, color) {
      texts.push(new FloatText(x, y, str, color));
    }

  };

  // ── Internal animated sprite entities ────────────────────────────────────
  // Store explosion anim entities so Effects.draw can render them.
  var animEntities = [];

  function _spawnAnimEntity(x, y, spriteName) {
    animEntities.push({ x: x, y: y, sprite: spriteName, t: 0, done: false });
  }

  // Patch Effects.draw to also render anim entities
  var _origDraw = Effects.draw;
  Effects.draw = function (ctx) {
    // Update & draw anim entities (requires Assets)
    if (typeof Assets !== 'undefined') {
      var dt_est = 0.016; // will be updated by update()
      for (var i = animEntities.length - 1; i >= 0; i--) {
        var ae = animEntities[i];
        if (ae.done) { animEntities.splice(i, 1); continue; }
        var sp = Assets.sprites[ae.sprite];
        if (sp) {
          var frameIdx = Math.floor(ae.t * sp.fps);
          if (frameIdx >= sp.frames.length) {
            ae.done = true;
            animEntities.splice(i, 1);
            continue;
          }
          ctx.save();
          ctx.globalAlpha = 1;
          ctx.globalCompositeOperation = 'source-over';
          var fr = sp.frames[frameIdx];
          ctx.drawImage(fr, ae.x - fr.width / 2, ae.y - fr.height / 2);
          ctx.restore();
        }
      }
    }
    _origDraw.call(this, ctx);
  };

  // Patch Effects.update to advance anim entity timers
  var _origUpdate = Effects.update;
  Effects.update = function (dt) {
    for (var i = 0; i < animEntities.length; i++) {
      animEntities[i].t += dt;
    }
    _origUpdate.call(this, dt);
  };

  // Patch Effects.reset to clear anim entities too
  var _origReset = Effects.reset;
  Effects.reset = function () {
    animEntities.length = 0;
    _origReset.call(this);
  };

  window.Effects = Effects;

}());
