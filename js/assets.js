// assets.js — Nebula Strike procedural sprite & background generator
// Attaches to window.Assets. No ES modules. No external files.

(function () {
  'use strict';

  // ─── Seeded PRNG (mulberry32) ───────────────────────────────────────────────
  function mulberry32(seed) {
    return function () {
      seed |= 0; seed = seed + 0x6D2B79F5 | 0;
      var t = Math.imul(seed ^ seed >>> 15, 1 | seed);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  // ─── Offscreen canvas helper ────────────────────────────────────────────────
  function makeCanvas(w, h) {
    var c = (typeof OffscreenCanvas !== 'undefined')
      ? new OffscreenCanvas(w, h)
      : (function () {
          var el = document.createElement('canvas');
          el.width = w; el.height = h; return el;
        }());
    return c;
  }

  function ctx2d(canvas) {
    return canvas.getContext('2d');
  }

  // ─── Math helpers ──────────────────────────────────────────────────────────
  var TAU = Math.PI * 2;

  // ─── Assets namespace ──────────────────────────────────────────────────────
  var Assets = {
    sprites: {},
    backgrounds: {},
    init: init,
    draw: drawSprite
  };

  // =========================================================================
  // DRAW HELPER
  // =========================================================================
  function drawSprite(ctx, name, x, y, t, opts) {
    var sprite = Assets.sprites[name];
    if (!sprite) return;
    var frames = sprite.frames;
    var fps = sprite.fps || 10;
    var fi = Math.floor(t * fps) % frames.length;
    var frame = frames[fi];
    if (!frame) return;

    var rot   = (opts && opts.rot   != null) ? opts.rot   : 0;
    var scale = (opts && opts.scale != null) ? opts.scale : 1;
    var alpha = (opts && opts.alpha != null) ? opts.alpha : 1;

    var prevAlpha = ctx.globalAlpha;
    ctx.globalAlpha = prevAlpha * alpha;
    ctx.save();
    ctx.translate(x, y);
    if (rot)   ctx.rotate(rot);
    if (scale !== 1) ctx.scale(scale, scale);
    ctx.drawImage(frame, -frame.width / 2, -frame.height / 2);
    ctx.restore();
    ctx.globalAlpha = prevAlpha;
  }

  // =========================================================================
  // INIT — build everything
  // =========================================================================
  function init() {
    buildPlayerSprite();
    buildPlayerBullet();
    buildPlayerLaser();
    buildPlayerMissile();
    buildChargeBeam();
    buildChargeGlow();
    buildDrone();
    buildWaver();
    buildTurret();
    buildZigzag();
    buildShooter();
    buildKamikaze();
    buildBoss1();
    buildBoss2();
    buildEnemyBullet();
    buildExplosion();
    buildExplosionBig();
    buildPowerups();
    buildDroneOption();
    buildBackground1();
    buildBackground2();
  }

  // =========================================================================
  // PLAYER SHIP  (4 frames — engine flame varies)
  // =========================================================================
  function buildPlayerSprite() {
    var W = 64, H = 36;
    var frames = [];
    // flame lengths/widths for 4 frames
    var flameLengths = [18, 22, 26, 20];
    var flameWidths  = [7,  9,  11, 8 ];

    for (var f = 0; f < 4; f++) {
      var c = makeCanvas(W, H);
      var ctx = ctx2d(c);
      var cx = W * 0.55, cy = H / 2;

      // ── Engine flame (behind ship) ──
      var fl = flameLengths[f], fw = flameWidths[f];
      var flameGrad = ctx.createLinearGradient(cx - 8, cy, cx - 8 - fl, cy);
      flameGrad.addColorStop(0,   'rgba(255,255,255,0.95)');
      flameGrad.addColorStop(0.15,'rgba(0,220,255,0.95)');
      flameGrad.addColorStop(0.5, 'rgba(0,120,255,0.8)');
      flameGrad.addColorStop(1,   'rgba(0,60,200,0)');
      ctx.save();
      ctx.shadowColor = '#00ccff';
      ctx.shadowBlur  = 12;
      ctx.beginPath();
      ctx.moveTo(cx - 6, cy - fw * 0.45);
      ctx.quadraticCurveTo(cx - 8 - fl * 0.6, cy - fw * 0.6, cx - 8 - fl, cy);
      ctx.quadraticCurveTo(cx - 8 - fl * 0.6, cy + fw * 0.6, cx - 6, cy + fw * 0.45);
      ctx.closePath();
      ctx.fillStyle = flameGrad;
      ctx.fill();
      // Inner hot core
      ctx.beginPath();
      ctx.moveTo(cx - 6, cy - fw * 0.2);
      ctx.quadraticCurveTo(cx - 8 - fl * 0.3, cy - fw * 0.2, cx - 8 - fl * 0.6, cy);
      ctx.quadraticCurveTo(cx - 8 - fl * 0.3, cy + fw * 0.2, cx - 6, cy + fw * 0.2);
      ctx.closePath();
      ctx.fillStyle = 'rgba(200,240,255,0.9)';
      ctx.fill();
      ctx.restore();

      // ── Main hull body ──
      var hullGrad = ctx.createLinearGradient(cx - 22, cy - 12, cx - 22, cy + 12);
      hullGrad.addColorStop(0,   '#b0d8ff');
      hullGrad.addColorStop(0.3, '#4090e0');
      hullGrad.addColorStop(0.7, '#1050b0');
      hullGrad.addColorStop(1,   '#0a2060');
      ctx.save();
      ctx.shadowColor = '#40aaff';
      ctx.shadowBlur  = 8;
      // Main body
      ctx.beginPath();
      ctx.moveTo(cx + 22, cy);             // nose
      ctx.lineTo(cx + 10, cy - 8);
      ctx.lineTo(cx - 16, cy - 10);
      ctx.lineTo(cx - 22, cy - 7);
      ctx.lineTo(cx - 22, cy + 7);
      ctx.lineTo(cx - 16, cy + 10);
      ctx.lineTo(cx + 10, cy + 8);
      ctx.closePath();
      ctx.fillStyle = hullGrad;
      ctx.fill();
      ctx.strokeStyle = '#80ccff';
      ctx.lineWidth = 0.8;
      ctx.stroke();
      ctx.restore();

      // ── Top wing ──
      ctx.save();
      ctx.shadowColor = '#2080ff';
      ctx.shadowBlur  = 6;
      var wingGrad = ctx.createLinearGradient(cx - 10, cy - 8, cx - 10, cy - 20);
      wingGrad.addColorStop(0, '#2060c0');
      wingGrad.addColorStop(1, '#80ccff');
      ctx.beginPath();
      ctx.moveTo(cx - 2,  cy - 8);
      ctx.lineTo(cx + 8,  cy - 9);
      ctx.lineTo(cx + 2,  cy - 18);
      ctx.lineTo(cx - 12, cy - 16);
      ctx.lineTo(cx - 14, cy - 8);
      ctx.closePath();
      ctx.fillStyle = wingGrad;
      ctx.fill();
      ctx.strokeStyle = '#60aaff';
      ctx.lineWidth = 0.6;
      ctx.stroke();
      ctx.restore();

      // ── Bottom wing ──
      ctx.save();
      ctx.shadowColor = '#2080ff';
      ctx.shadowBlur  = 6;
      ctx.beginPath();
      ctx.moveTo(cx - 2,  cy + 8);
      ctx.lineTo(cx + 8,  cy + 9);
      ctx.lineTo(cx + 2,  cy + 18);
      ctx.lineTo(cx - 12, cy + 16);
      ctx.lineTo(cx - 14, cy + 8);
      ctx.closePath();
      ctx.fillStyle = wingGrad;
      ctx.fill();
      ctx.strokeStyle = '#60aaff';
      ctx.lineWidth = 0.6;
      ctx.stroke();
      ctx.restore();

      // ── Cockpit ──
      ctx.save();
      ctx.shadowColor = '#ffffff';
      ctx.shadowBlur  = 10;
      var cockpitGrad = ctx.createRadialGradient(cx + 12, cy - 2, 1, cx + 10, cy, 7);
      cockpitGrad.addColorStop(0,   '#e0f8ff');
      cockpitGrad.addColorStop(0.4, '#80d8ff');
      cockpitGrad.addColorStop(1,   'rgba(0,80,160,0.5)');
      ctx.beginPath();
      ctx.ellipse(cx + 10, cy, 7, 5, 0, 0, TAU);
      ctx.fillStyle = cockpitGrad;
      ctx.fill();
      ctx.restore();

      // ── Gun barrel tip ──
      ctx.save();
      ctx.shadowColor = '#00ffff';
      ctx.shadowBlur  = 8;
      ctx.beginPath();
      ctx.rect(cx + 18, cy - 1.5, 6, 3);
      ctx.fillStyle = '#c0eeff';
      ctx.fill();
      ctx.restore();

      frames.push(c);
    }
    Assets.sprites['player'] = { frames: frames, fps: 8 };
  }

  // =========================================================================
  // PLAYER BULLET  (1 frame — bright cyan bolt)
  // =========================================================================
  function buildPlayerBullet() {
    var W = 18, H = 7;
    var c = makeCanvas(W, H);
    var ctx = ctx2d(c);
    var grad = ctx.createLinearGradient(0, H/2, W, H/2);
    grad.addColorStop(0,   'rgba(0,200,255,0)');
    grad.addColorStop(0.3, 'rgba(0,220,255,0.9)');
    grad.addColorStop(1,   'rgba(255,255,255,1)');
    ctx.save();
    ctx.shadowColor = '#00ffff';
    ctx.shadowBlur  = 8;
    ctx.beginPath();
    ctx.ellipse(W * 0.6, H / 2, W * 0.42, H * 0.4, 0, 0, TAU);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.restore();
    Assets.sprites['playerBullet'] = { frames: [c], fps: 10 };
  }

  // =========================================================================
  // PLAYER LASER  (1 frame — long thin green laser bolt)
  // =========================================================================
  function buildPlayerLaser() {
    var W = 48, H = 8;
    var c = makeCanvas(W, H);
    var ctx = ctx2d(c);
    ctx.save();
    ctx.shadowColor = '#00ff80';
    ctx.shadowBlur  = 12;
    var grad = ctx.createLinearGradient(0, 0, W, 0);
    grad.addColorStop(0,   'rgba(0,255,120,0)');
    grad.addColorStop(0.2, 'rgba(0,255,120,0.9)');
    grad.addColorStop(0.8, 'rgba(200,255,200,1)');
    grad.addColorStop(1,   'rgba(255,255,255,1)');
    ctx.beginPath();
    ctx.rect(0, H * 0.3, W, H * 0.4);
    ctx.fillStyle = 'rgba(0,255,100,0.3)';
    ctx.fill();
    ctx.beginPath();
    ctx.rect(0, H * 0.35, W, H * 0.3);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.restore();
    Assets.sprites['playerLaser'] = { frames: [c], fps: 10 };
  }

  // =========================================================================
  // PLAYER MISSILE  (1 frame — white/orange rocket)
  // =========================================================================
  function buildPlayerMissile() {
    var W = 22, H = 8;
    var c = makeCanvas(W, H);
    var ctx = ctx2d(c);
    var cy = H / 2;
    ctx.save();
    ctx.shadowColor = '#ff8800';
    ctx.shadowBlur  = 8;
    // Body
    ctx.beginPath();
    ctx.moveTo(W - 2, cy);
    ctx.lineTo(W - 8, cy - 3);
    ctx.lineTo(2, cy - 3);
    ctx.lineTo(0, cy);
    ctx.lineTo(2, cy + 3);
    ctx.lineTo(W - 8, cy + 3);
    ctx.closePath();
    var bg = ctx.createLinearGradient(0, cy - 3, 0, cy + 3);
    bg.addColorStop(0, '#ffe0a0');
    bg.addColorStop(0.5, '#ffffff');
    bg.addColorStop(1, '#ffa040');
    ctx.fillStyle = bg;
    ctx.fill();
    // Flame
    ctx.beginPath();
    ctx.moveTo(2, cy - 2);
    ctx.lineTo(-6, cy);
    ctx.lineTo(2, cy + 2);
    ctx.closePath();
    ctx.fillStyle = 'rgba(255,160,0,0.8)';
    ctx.fill();
    ctx.restore();
    Assets.sprites['playerMissile'] = { frames: [c], fps: 10 };
  }

  // =========================================================================
  // CHARGE BEAM  (3 frames — thick horizontal beam with animated core)
  // =========================================================================
  function buildChargeBeam() {
    var W = 400, H = 28;
    var coreWidths = [8, 10, 12];
    var frames = [];
    for (var f = 0; f < 3; f++) {
      var c = makeCanvas(W, H);
      var ctx = ctx2d(c);
      var cy = H / 2;
      ctx.save();
      // Outer glow halo
      ctx.shadowColor = '#00ffff';
      ctx.shadowBlur  = 18;
      var outerGrad = ctx.createLinearGradient(0, cy - H/2, 0, cy + H/2);
      outerGrad.addColorStop(0,   'rgba(0,120,255,0)');
      outerGrad.addColorStop(0.3, 'rgba(0,200,255,0.4)');
      outerGrad.addColorStop(0.5, 'rgba(0,220,255,0.7)');
      outerGrad.addColorStop(0.7, 'rgba(0,200,255,0.4)');
      outerGrad.addColorStop(1,   'rgba(0,120,255,0)');
      ctx.beginPath();
      ctx.rect(0, 1, W, H - 2);
      ctx.fillStyle = outerGrad;
      ctx.fill();
      ctx.restore();

      ctx.save();
      // Middle beam
      ctx.shadowColor = '#80ffff';
      ctx.shadowBlur  = 10;
      var midGrad = ctx.createLinearGradient(0, cy - 6, 0, cy + 6);
      midGrad.addColorStop(0,   'rgba(0,220,255,0.5)');
      midGrad.addColorStop(0.5, 'rgba(120,255,255,0.9)');
      midGrad.addColorStop(1,   'rgba(0,220,255,0.5)');
      ctx.beginPath();
      ctx.rect(0, cy - 6, W, 12);
      ctx.fillStyle = midGrad;
      ctx.fill();
      ctx.restore();

      ctx.save();
      // Core hot line
      var cw = coreWidths[f];
      ctx.shadowColor = '#ffffff';
      ctx.shadowBlur  = 14;
      var coreGrad = ctx.createLinearGradient(0, cy - cw/2, 0, cy + cw/2);
      coreGrad.addColorStop(0,   'rgba(200,255,255,0.7)');
      coreGrad.addColorStop(0.5, 'rgba(255,255,255,1)');
      coreGrad.addColorStop(1,   'rgba(200,255,255,0.7)');
      ctx.beginPath();
      ctx.rect(0, cy - cw/2, W, cw);
      ctx.fillStyle = coreGrad;
      ctx.fill();
      ctx.restore();

      frames.push(c);
    }
    Assets.sprites['chargeBeam'] = { frames: frames, fps: 12 };
  }

  // =========================================================================
  // CHARGE GLOW  (4 frames — pulsing orb at ship nose)
  // =========================================================================
  function buildChargeGlow() {
    var radii = [8, 11, 14, 11];
    var frames = [];
    for (var f = 0; f < 4; f++) {
      var r = radii[f];
      var S = r * 2 + 16;
      var c = makeCanvas(S, S);
      var ctx = ctx2d(c);
      var cx = S / 2, cy = S / 2;
      ctx.save();
      ctx.shadowColor = '#00ffff';
      ctx.shadowBlur  = 16;
      var grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
      grad.addColorStop(0,   'rgba(255,255,255,0.95)');
      grad.addColorStop(0.3, 'rgba(0,220,255,0.8)');
      grad.addColorStop(0.7, 'rgba(0,100,255,0.4)');
      grad.addColorStop(1,   'rgba(0,60,200,0)');
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, TAU);
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.restore();
      frames.push(c);
    }
    Assets.sprites['chargeGlow'] = { frames: frames, fps: 8 };
  }

  // =========================================================================
  // DRONE ENEMY  (4 frames — small red saucer, spinning ring)
  // =========================================================================
  function buildDrone() {
    var W = 28, H = 18;
    var frames = [];
    for (var f = 0; f < 4; f++) {
      var c = makeCanvas(W, H);
      var ctx = ctx2d(c);
      var cx = W/2, cy = H/2;
      var angle = f * Math.PI / 4;
      ctx.save();
      ctx.shadowColor = '#ff2020';
      ctx.shadowBlur  = 10;
      // Body saucer
      var grad = ctx.createRadialGradient(cx, cy - 1, 1, cx, cy, 9);
      grad.addColorStop(0,   '#ff8080');
      grad.addColorStop(0.4, '#cc2020');
      grad.addColorStop(1,   '#660000');
      ctx.beginPath();
      ctx.ellipse(cx, cy, 12, 7, 0, 0, TAU);
      ctx.fillStyle = grad;
      ctx.fill();
      // Spinning ring detail
      ctx.strokeStyle = 'rgba(255,120,80,0.7)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(cx, cy, 10, 4.5, angle, 0, TAU);
      ctx.stroke();
      // Glowing core
      var core = ctx.createRadialGradient(cx, cy, 0, cx, cy, 4);
      core.addColorStop(0,   '#ffcccc');
      core.addColorStop(1,   'rgba(255,50,50,0)');
      ctx.beginPath();
      ctx.arc(cx, cy, 4, 0, TAU);
      ctx.fillStyle = core;
      ctx.fill();
      ctx.restore();
      frames.push(c);
    }
    Assets.sprites['drone'] = { frames: frames, fps: 10 };
  }

  // =========================================================================
  // WAVER  (4 frames — purple manta, wing pulse)
  // =========================================================================
  function buildWaver() {
    var W = 48, H = 40;
    var frames = [];
    var wingBends = [0, 2, 4, 2];
    for (var f = 0; f < 4; f++) {
      var c = makeCanvas(W, H);
      var ctx = ctx2d(c);
      var cx = W/2, cy = H/2;
      var wb = wingBends[f];
      ctx.save();
      ctx.shadowColor = '#cc44ff';
      ctx.shadowBlur  = 12;
      // Wings (manta rays)
      var wingGrad = ctx.createLinearGradient(cx - 20, cy, cx + 20, cy);
      wingGrad.addColorStop(0,   '#aa00cc');
      wingGrad.addColorStop(0.5, '#cc44ff');
      wingGrad.addColorStop(1,   '#aa00cc');
      ctx.beginPath();
      ctx.moveTo(cx, cy - 6);
      ctx.quadraticCurveTo(cx - 10, cy - 14 - wb, cx - 22, cy - 4 + wb);
      ctx.quadraticCurveTo(cx - 16, cy + 10, cx - 4, cy + 6);
      ctx.lineTo(cx + 4, cy + 6);
      ctx.quadraticCurveTo(cx + 16, cy + 10, cx + 22, cy - 4 + wb);
      ctx.quadraticCurveTo(cx + 10, cy - 14 - wb, cx, cy - 6);
      ctx.closePath();
      ctx.fillStyle = wingGrad;
      ctx.fill();
      // Body center
      var bodyGrad = ctx.createRadialGradient(cx, cy, 1, cx, cy, 9);
      bodyGrad.addColorStop(0,   '#ffffff');
      bodyGrad.addColorStop(0.3, '#dd88ff');
      bodyGrad.addColorStop(1,   '#660088');
      ctx.beginPath();
      ctx.ellipse(cx, cy, 9, 7, 0, 0, TAU);
      ctx.fillStyle = bodyGrad;
      ctx.fill();
      // Eye-like sensor
      ctx.beginPath();
      ctx.arc(cx + 6, cy, 3, 0, TAU);
      ctx.fillStyle = 'rgba(255,200,255,0.9)';
      ctx.fill();
      ctx.restore();
      frames.push(c);
    }
    Assets.sprites['waver'] = { frames: frames, fps: 8 };
  }

  // =========================================================================
  // TURRET  (3 frames — armored dome, barrel rotates slightly)
  // =========================================================================
  function buildTurret() {
    var W = 38, H = 36;
    var frames = [];
    var barrelAngles = [-0.1, 0, 0.1];
    for (var f = 0; f < 3; f++) {
      var c = makeCanvas(W, H);
      var ctx = ctx2d(c);
      var cx = W/2, cy = H * 0.6;
      ctx.save();
      ctx.shadowColor = '#ff6600';
      ctx.shadowBlur  = 8;
      // Base plate
      ctx.beginPath();
      ctx.rect(cx - 14, cy, 28, 10);
      var plateGrad = ctx.createLinearGradient(0, cy, 0, cy + 10);
      plateGrad.addColorStop(0, '#808080');
      plateGrad.addColorStop(1, '#303030');
      ctx.fillStyle = plateGrad;
      ctx.fill();
      // Dome
      var domeGrad = ctx.createRadialGradient(cx - 3, cy - 6, 2, cx, cy, 16);
      domeGrad.addColorStop(0,   '#c0c0c0');
      domeGrad.addColorStop(0.4, '#707070');
      domeGrad.addColorStop(1,   '#202020');
      ctx.beginPath();
      ctx.arc(cx, cy, 16, Math.PI, 0);
      ctx.closePath();
      ctx.fillStyle = domeGrad;
      ctx.fill();
      // Armor rings
      ctx.strokeStyle = '#909090';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(cx, cy, 12, Math.PI + 0.3, -0.3);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, cy, 8, Math.PI + 0.5, -0.5);
      ctx.stroke();
      // Barrel
      var ba = barrelAngles[f];
      ctx.save();
      ctx.translate(cx, cy - 4);
      ctx.rotate(ba);
      ctx.shadowColor = '#ff8800';
      ctx.shadowBlur  = 6;
      ctx.beginPath();
      ctx.rect(-3, -18, 6, 18);
      var barrelGrad = ctx.createLinearGradient(-3, 0, 3, 0);
      barrelGrad.addColorStop(0, '#555');
      barrelGrad.addColorStop(0.5, '#aaa');
      barrelGrad.addColorStop(1, '#555');
      ctx.fillStyle = barrelGrad;
      ctx.fill();
      ctx.strokeStyle = '#ff8800';
      ctx.lineWidth = 0.5;
      ctx.strokeRect(-3, -18, 6, 18);
      ctx.restore();
      // Core glow
      var coreGrad = ctx.createRadialGradient(cx, cy - 4, 0, cx, cy - 4, 5);
      coreGrad.addColorStop(0,   '#ffcc88');
      coreGrad.addColorStop(1,   'rgba(255,100,0,0)');
      ctx.beginPath();
      ctx.arc(cx, cy - 4, 5, 0, TAU);
      ctx.fillStyle = coreGrad;
      ctx.fill();
      ctx.restore();
      frames.push(c);
    }
    Assets.sprites['turret'] = { frames: frames, fps: 6 };
  }

  // =========================================================================
  // ZIGZAG  (2 frames — yellow dart, engine flicker)
  // =========================================================================
  function buildZigzag() {
    var W = 36, H = 22;
    var frames = [];
    for (var f = 0; f < 2; f++) {
      var c = makeCanvas(W, H);
      var ctx = ctx2d(c);
      var cx = W * 0.5, cy = H / 2;
      ctx.save();
      ctx.shadowColor = '#ffee00';
      ctx.shadowBlur  = 10;
      // Main dart body
      var bodyGrad = ctx.createLinearGradient(cx + 16, cy, cx - 16, cy);
      bodyGrad.addColorStop(0,   '#ffffff');
      bodyGrad.addColorStop(0.2, '#ffee44');
      bodyGrad.addColorStop(0.7, '#cc8800');
      bodyGrad.addColorStop(1,   '#664400');
      ctx.beginPath();
      ctx.moveTo(cx + 16, cy);           // nose
      ctx.lineTo(cx + 2, cy - 9);
      ctx.lineTo(cx - 14, cy - 6);
      ctx.lineTo(cx - 16, cy - 10);      // fin top
      ctx.lineTo(cx - 10, cy);
      ctx.lineTo(cx - 16, cy + 10);      // fin bottom
      ctx.lineTo(cx - 14, cy + 6);
      ctx.lineTo(cx + 2, cy + 9);
      ctx.closePath();
      ctx.fillStyle = bodyGrad;
      ctx.fill();
      ctx.strokeStyle = '#ffe060';
      ctx.lineWidth = 0.7;
      ctx.stroke();
      // Engine exhaust flicker
      var fl = f === 0 ? 8 : 12;
      var flameGrad = ctx.createLinearGradient(cx - 16, cy, cx - 16 - fl, cy);
      flameGrad.addColorStop(0,   'rgba(255,200,50,0.9)');
      flameGrad.addColorStop(1,   'rgba(255,100,0,0)');
      ctx.beginPath();
      ctx.moveTo(cx - 14, cy - 4);
      ctx.lineTo(cx - 16 - fl, cy);
      ctx.lineTo(cx - 14, cy + 4);
      ctx.closePath();
      ctx.fillStyle = flameGrad;
      ctx.fill();
      ctx.restore();
      frames.push(c);
    }
    Assets.sprites['zigzag'] = { frames: frames, fps: 10 };
  }

  // =========================================================================
  // SHOOTER  (3 frames — green gunship, cannon pulse)
  // =========================================================================
  function buildShooter() {
    var W = 56, H = 34;
    var frames = [];
    var glowSizes = [4, 6, 4];
    for (var f = 0; f < 3; f++) {
      var c = makeCanvas(W, H);
      var ctx = ctx2d(c);
      var cx = W * 0.45, cy = H / 2;
      ctx.save();
      ctx.shadowColor = '#00cc44';
      ctx.shadowBlur  = 10;
      // Hull
      var hullGrad = ctx.createLinearGradient(cx + 18, cy, cx - 20, cy);
      hullGrad.addColorStop(0,   '#006622');
      hullGrad.addColorStop(0.4, '#00aa44');
      hullGrad.addColorStop(0.8, '#003311');
      hullGrad.addColorStop(1,   '#002208');
      ctx.beginPath();
      ctx.moveTo(cx + 18, cy);
      ctx.lineTo(cx + 6, cy - 10);
      ctx.lineTo(cx - 14, cy - 12);
      ctx.lineTo(cx - 20, cy - 8);
      ctx.lineTo(cx - 20, cy + 8);
      ctx.lineTo(cx - 14, cy + 12);
      ctx.lineTo(cx + 6, cy + 10);
      ctx.closePath();
      ctx.fillStyle = hullGrad;
      ctx.fill();
      ctx.strokeStyle = '#44ff88';
      ctx.lineWidth = 0.8;
      ctx.stroke();
      // Cannons (top and bottom)
      [cy - 8, cy + 8].forEach(function(gy) {
        ctx.beginPath();
        ctx.rect(cx + 10, gy - 2, 14, 4);
        ctx.fillStyle = '#228844';
        ctx.fill();
        ctx.strokeStyle = '#44ff88';
        ctx.lineWidth = 0.5;
        ctx.stroke();
      });
      // Cannon glow
      var gs = glowSizes[f];
      [cy - 8, cy + 8].forEach(function(gy) {
        var cg = ctx.createRadialGradient(cx + 24, gy, 0, cx + 24, gy, gs);
        cg.addColorStop(0,   'rgba(100,255,150,0.9)');
        cg.addColorStop(1,   'rgba(0,200,80,0)');
        ctx.beginPath();
        ctx.arc(cx + 24, gy, gs, 0, TAU);
        ctx.fillStyle = cg;
        ctx.fill();
      });
      // Cockpit visor
      var visor = ctx.createRadialGradient(cx + 8, cy - 1, 1, cx + 8, cy, 6);
      visor.addColorStop(0,   '#aaffcc');
      visor.addColorStop(1,   'rgba(0,80,30,0.4)');
      ctx.beginPath();
      ctx.ellipse(cx + 8, cy, 6, 5, 0, 0, TAU);
      ctx.fillStyle = visor;
      ctx.fill();
      ctx.restore();
      frames.push(c);
    }
    Assets.sprites['shooter'] = { frames: frames, fps: 8 };
  }

  // =========================================================================
  // KAMIKAZE  (3 frames — orange spike, afterburner)
  // =========================================================================
  function buildKamikaze() {
    var W = 32, H = 20;
    var frames = [];
    var trailLen = [10, 14, 18];
    for (var f = 0; f < 3; f++) {
      var c = makeCanvas(W, H);
      var ctx = ctx2d(c);
      var cx = W * 0.48, cy = H / 2;
      ctx.save();
      ctx.shadowColor = '#ff6600';
      ctx.shadowBlur  = 12;
      // Spike body
      var bodyGrad = ctx.createLinearGradient(cx + 14, cy, cx - 14, cy);
      bodyGrad.addColorStop(0,   '#ffeecc');
      bodyGrad.addColorStop(0.1, '#ff8800');
      bodyGrad.addColorStop(0.6, '#cc4400');
      bodyGrad.addColorStop(1,   '#550000');
      ctx.beginPath();
      ctx.moveTo(cx + 14, cy);           // sharp spike tip
      ctx.lineTo(cx + 4, cy - 7);
      ctx.lineTo(cx - 10, cy - 5);
      ctx.lineTo(cx - 14, cy - 8);       // rear fin
      ctx.lineTo(cx - 10, cy);
      ctx.lineTo(cx - 14, cy + 8);
      ctx.lineTo(cx - 10, cy + 5);
      ctx.lineTo(cx + 4, cy + 7);
      ctx.closePath();
      ctx.fillStyle = bodyGrad;
      ctx.fill();
      ctx.strokeStyle = '#ffaa44';
      ctx.lineWidth = 0.6;
      ctx.stroke();
      // Afterburner trail
      var tl = trailLen[f];
      var trailGrad = ctx.createLinearGradient(cx - 12, cy, cx - 12 - tl, cy);
      trailGrad.addColorStop(0,   'rgba(255,160,40,0.9)');
      trailGrad.addColorStop(0.5, 'rgba(255,60,0,0.5)');
      trailGrad.addColorStop(1,   'rgba(255,0,0,0)');
      ctx.beginPath();
      ctx.moveTo(cx - 11, cy - 4);
      ctx.quadraticCurveTo(cx - 12 - tl * 0.5, cy - 5, cx - 12 - tl, cy);
      ctx.quadraticCurveTo(cx - 12 - tl * 0.5, cy + 5, cx - 11, cy + 4);
      ctx.closePath();
      ctx.fillStyle = trailGrad;
      ctx.fill();
      ctx.restore();
      frames.push(c);
    }
    Assets.sprites['kamikaze'] = { frames: frames, fps: 12 };
  }

  // =========================================================================
  // BOSS 1 — Dreadnought  (2 frames, ~192x120, gunmetal with red core)
  // =========================================================================
  function buildBoss1() {
    var W = 192, H = 120;
    var frames = [];
    var rng = mulberry32(0xDEAD1234);
    for (var f = 0; f < 2; f++) {
      var c = makeCanvas(W, H);
      var ctx = ctx2d(c);
      var cx = W / 2, cy = H / 2;

      ctx.save();
      ctx.shadowColor = '#ff4422';
      ctx.shadowBlur  = 24;

      // === Main hull — asymmetric warship shape ===
      var hullGrad = ctx.createLinearGradient(cx - 90, cy, cx + 90, cy);
      hullGrad.addColorStop(0,   '#101418');
      hullGrad.addColorStop(0.3, '#404850');
      hullGrad.addColorStop(0.6, '#303840');
      hullGrad.addColorStop(1,   '#181c20');
      ctx.beginPath();
      ctx.moveTo(cx + 90, cy);
      ctx.lineTo(cx + 60, cy - 28);
      ctx.lineTo(cx + 20, cy - 38);
      ctx.lineTo(cx - 20, cy - 44);
      ctx.lineTo(cx - 70, cy - 36);
      ctx.lineTo(cx - 90, cy - 20);
      ctx.lineTo(cx - 90, cy + 20);
      ctx.lineTo(cx - 70, cy + 36);
      ctx.lineTo(cx - 20, cy + 44);
      ctx.lineTo(cx + 20, cy + 38);
      ctx.lineTo(cx + 60, cy + 28);
      ctx.closePath();
      ctx.fillStyle = hullGrad;
      ctx.fill();
      ctx.strokeStyle = '#607080';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // === Upper superstructure ===
      ctx.beginPath();
      ctx.moveTo(cx + 40, cy - 38);
      ctx.lineTo(cx - 30, cy - 50);
      ctx.lineTo(cx - 60, cy - 38);
      ctx.lineTo(cx - 60, cy - 26);
      ctx.lineTo(cx + 40, cy - 26);
      ctx.closePath();
      var superGrad = ctx.createLinearGradient(0, cy - 50, 0, cy - 26);
      superGrad.addColorStop(0, '#606870');
      superGrad.addColorStop(1, '#2a3038');
      ctx.fillStyle = superGrad;
      ctx.fill();
      ctx.strokeStyle = '#8090a0';
      ctx.lineWidth = 1;
      ctx.stroke();

      // === Cannon array (4 barrels left side) ===
      [-38, -18, 2, 22].forEach(function(bcy) {
        ctx.beginPath();
        ctx.rect(cx + 30, cy + bcy - 3, 48, 6);
        var barrelG = ctx.createLinearGradient(0, cy + bcy - 3, 0, cy + bcy + 3);
        barrelG.addColorStop(0, '#707880');
        barrelG.addColorStop(0.5, '#a0a8b0');
        barrelG.addColorStop(1, '#505860');
        ctx.fillStyle = barrelG;
        ctx.fill();
        ctx.strokeStyle = '#9099a8';
        ctx.lineWidth = 0.5;
        ctx.stroke();
        // barrel tip glow
        var btg = ctx.createRadialGradient(cx + 78, cy + bcy, 0, cx + 78, cy + bcy, 5);
        btg.addColorStop(0, 'rgba(255,100,80,0.8)');
        btg.addColorStop(1, 'rgba(255,50,30,0)');
        ctx.beginPath();
        ctx.arc(cx + 78, cy + bcy, 5, 0, TAU);
        ctx.fillStyle = btg;
        ctx.fill();
      });

      // === Glowing RED core (pulsing: frame 0 small, frame 1 larger) ===
      var coreR = f === 0 ? 16 : 20;
      var coreGrad = ctx.createRadialGradient(cx - 30, cy, 0, cx - 30, cy, coreR + 8);
      coreGrad.addColorStop(0,   '#ffffff');
      coreGrad.addColorStop(0.2, '#ff8880');
      coreGrad.addColorStop(0.5, '#ff2200');
      coreGrad.addColorStop(1,   'rgba(200,0,0,0)');
      ctx.save();
      ctx.shadowColor = '#ff0000';
      ctx.shadowBlur  = 28;
      ctx.beginPath();
      ctx.arc(cx - 30, cy, coreR, 0, TAU);
      ctx.fillStyle = coreGrad;
      ctx.fill();
      ctx.restore();

      // === Armor panel lines ===
      ctx.save();
      ctx.globalAlpha = 0.5;
      ctx.strokeStyle = '#8090a0';
      ctx.lineWidth = 0.8;
      var lines = [[cx - 80, cy - 10, cx + 60, cy - 10],
                   [cx - 80, cy + 10, cx + 60, cy + 10],
                   [cx - 60, cy - 30, cx + 20, cy - 30],
                   [cx - 60, cy + 30, cx + 20, cy + 30]];
      lines.forEach(function(l) {
        ctx.beginPath();
        ctx.moveTo(l[0], l[1]);
        ctx.lineTo(l[2], l[3]);
        ctx.stroke();
      });
      ctx.restore();

      ctx.restore();
      frames.push(c);
    }
    Assets.sprites['boss1'] = { frames: frames, fps: 4 };
  }

  // =========================================================================
  // BOSS 2 — Bio-Core  (3 frames, ~176x144, bio-mech with pulsing green heart)
  // =========================================================================
  function buildBoss2() {
    var W = 176, H = 144;
    var frames = [];
    var rng = mulberry32(0xBEEF5678);
    for (var f = 0; f < 3; f++) {
      var c = makeCanvas(W, H);
      var ctx = ctx2d(c);
      var cx = W / 2, cy = H / 2;

      ctx.save();
      ctx.shadowColor = '#00ff88';
      ctx.shadowBlur  = 20;

      // === Organic outer shell ===
      var shellGrad = ctx.createRadialGradient(cx - 10, cy - 10, 10, cx, cy, 78);
      shellGrad.addColorStop(0,   '#1a4a2a');
      shellGrad.addColorStop(0.5, '#0d2818');
      shellGrad.addColorStop(1,   '#060e08');
      ctx.beginPath();
      ctx.moveTo(cx + 70, cy - 10);
      ctx.bezierCurveTo(cx + 76, cy - 50, cx + 30, cy - 70, cx, cy - 72);
      ctx.bezierCurveTo(cx - 30, cy - 74, cx - 76, cy - 50, cx - 76, cy - 10);
      ctx.bezierCurveTo(cx - 80, cy + 20, cx - 60, cy + 60, cx - 20, cy + 68);
      ctx.bezierCurveTo(cx - 10, cy + 72, cx + 10, cy + 72, cx + 20, cy + 68);
      ctx.bezierCurveTo(cx + 60, cy + 60, cx + 80, cy + 20, cx + 70, cy - 10);
      ctx.closePath();
      ctx.fillStyle = shellGrad;
      ctx.fill();
      ctx.strokeStyle = '#00cc44';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // === Ribbed organic texture (horizontal ribs) ===
      ctx.save();
      ctx.globalAlpha = 0.4;
      ctx.strokeStyle = '#00aa33';
      ctx.lineWidth = 1.2;
      for (var rib = -50; rib <= 50; rib += 12) {
        ctx.beginPath();
        ctx.ellipse(cx, cy + rib * 0.2, 62 - Math.abs(rib) * 0.4, 4, 0, 0, TAU);
        ctx.stroke();
      }
      ctx.restore();

      // === Tentacle appendages ===
      var tentacleAngles = [
        -Math.PI * 0.35, -Math.PI * 0.15, Math.PI * 0.05,
        Math.PI * 0.25, Math.PI * 0.5, Math.PI * 0.7
      ];
      tentacleAngles.forEach(function(ta, ti) {
        var waver = Math.sin(ta + f * 0.8) * 0.2;
        var ex = cx + Math.cos(ta + waver) * 82;
        var ey = cy + Math.sin(ta + waver) * 82;
        var mx = cx + Math.cos(ta + waver * 0.5) * 50;
        var my = cy + Math.sin(ta + waver * 0.5) * 50;
        ctx.save();
        ctx.shadowColor = '#00ff44';
        ctx.shadowBlur  = 6;
        ctx.strokeStyle = 'rgba(0,180,60,0.7)';
        ctx.lineWidth = 4 - ti * 0.3;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(ta) * 60, cy + Math.sin(ta) * 60);
        ctx.quadraticCurveTo(mx, my, ex, ey);
        ctx.stroke();
        ctx.restore();
      });

      // === Pulsing green heart core ===
      var heartR = 22 + f * 4;
      ctx.save();
      ctx.shadowColor = '#00ff44';
      ctx.shadowBlur  = 32;
      var heartGrad = ctx.createRadialGradient(cx, cy, 0, cx, cy, heartR + 10);
      heartGrad.addColorStop(0,   '#ffffff');
      heartGrad.addColorStop(0.2, '#aaffaa');
      heartGrad.addColorStop(0.5, '#00ff44');
      heartGrad.addColorStop(0.8, '#009922');
      heartGrad.addColorStop(1,   'rgba(0,120,30,0)');
      ctx.beginPath();
      ctx.arc(cx, cy, heartR, 0, TAU);
      ctx.fillStyle = heartGrad;
      ctx.fill();
      // Hex pattern overlay on core
      ctx.globalAlpha = 0.35;
      ctx.strokeStyle = '#00ff88';
      ctx.lineWidth = 0.8;
      for (var hx = cx - heartR; hx < cx + heartR; hx += 8) {
        for (var hy = cy - heartR; hy < cy + heartR; hy += 9) {
          var dist = Math.sqrt((hx-cx)*(hx-cx)+(hy-cy)*(hy-cy));
          if (dist < heartR - 2) {
            ctx.beginPath();
            ctx.arc(hx, hy, 3, 0, TAU);
            ctx.stroke();
          }
        }
      }
      ctx.restore();

      // === Armored side plates ===
      [[-1, -1], [-1, 1]].forEach(function(sign) {
        var sx = cx - 60, sy = cy + sign[1] * 20;
        ctx.save();
        ctx.shadowColor = '#00aa44';
        ctx.shadowBlur  = 6;
        var plateGrad = ctx.createLinearGradient(sx - 16, sy, sx, sy);
        plateGrad.addColorStop(0,   '#102818');
        plateGrad.addColorStop(1,   '#1a4428');
        ctx.beginPath();
        ctx.moveTo(sx, sy - sign[1] * 8);
        ctx.lineTo(sx - 18, sy - sign[1] * 22);
        ctx.lineTo(sx - 30, sy);
        ctx.lineTo(sx - 18, sy + sign[1] * 22);
        ctx.lineTo(sx, sy + sign[1] * 8);
        ctx.closePath();
        ctx.fillStyle = plateGrad;
        ctx.fill();
        ctx.strokeStyle = '#00cc44';
        ctx.lineWidth = 0.8;
        ctx.stroke();
        ctx.restore();
      });

      ctx.restore();
      frames.push(c);
    }
    Assets.sprites['boss2'] = { frames: frames, fps: 6 };
  }

  // =========================================================================
  // ENEMY BULLET  (3 frames — pulsing red/orange orb)
  // =========================================================================
  function buildEnemyBullet() {
    var sizes = [6, 8, 6];
    var frames = [];
    for (var f = 0; f < 3; f++) {
      var r = sizes[f];
      var S = r * 2 + 10;
      var c = makeCanvas(S, S);
      var ctx = ctx2d(c);
      var cx = S/2, cy = S/2;
      ctx.save();
      ctx.shadowColor = '#ff4400';
      ctx.shadowBlur  = 12;
      var grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
      grad.addColorStop(0,   '#ffffff');
      grad.addColorStop(0.3, '#ffcc88');
      grad.addColorStop(0.6, '#ff4400');
      grad.addColorStop(1,   'rgba(180,0,0,0)');
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, TAU);
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.restore();
      frames.push(c);
    }
    Assets.sprites['enemyBullet'] = { frames: frames, fps: 10 };
  }

  // =========================================================================
  // EXPLOSION  (6 frames — expanding fireball to smoke)
  // =========================================================================
  function buildExplosion() {
    var frames = [];
    var rng = mulberry32(0xABC12345);
    // radii: 4,8,14,20,24,26
    var radii   = [4,  8,  14, 20, 24, 26];
    var alphas  = [1,  1,  0.9,0.8,0.5,0.2];
    // color stages: bright white core → orange → red → dark smoke
    var colors  = [
      ['#ffffff','#ffee88','#ff8800'],
      ['#ffffff','#ffcc44','#ff4400'],
      ['#ffee00','#ff8800','#cc2200'],
      ['#ff8800','#cc2200','#880000'],
      ['#cc4400','#882200','#441100'],
      ['#662200','#441100','#221100']
    ];
    var particleCount = 8;
    for (var f = 0; f < 6; f++) {
      var r  = radii[f];
      var S  = r * 2 + 16;
      var c  = makeCanvas(S, S);
      var ctx = ctx2d(c);
      var cx = S/2, cy = S/2;
      ctx.save();
      ctx.globalAlpha = alphas[f];
      ctx.shadowColor = colors[f][0];
      ctx.shadowBlur  = r * 0.8;
      // Outer smoke ring (later frames)
      if (f >= 3) {
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, TAU);
        ctx.strokeStyle = 'rgba(80,40,20,' + (0.5 - (f-3)*0.15) + ')';
        ctx.lineWidth = 4;
        ctx.stroke();
      }
      // Fireball
      var grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
      grad.addColorStop(0,   colors[f][0]);
      grad.addColorStop(0.4, colors[f][1]);
      grad.addColorStop(1,   colors[f][2]);
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, TAU);
      ctx.fillStyle = grad;
      ctx.fill();
      // Spark particles
      for (var p = 0; p < particleCount; p++) {
        var pa  = (p / particleCount) * TAU + rng() * 0.4;
        var pr  = r * (0.5 + rng() * 0.6);
        var ps  = 2 + rng() * 2;
        var px  = cx + Math.cos(pa) * pr;
        var py  = cy + Math.sin(pa) * pr;
        ctx.beginPath();
        ctx.arc(px, py, ps, 0, TAU);
        ctx.fillStyle = colors[f][0];
        ctx.fill();
      }
      ctx.restore();
      frames.push(c);
    }
    Assets.sprites['explosion'] = { frames: frames, fps: 14 };
  }

  // =========================================================================
  // EXPLOSION BIG  (8 frames — larger, more dramatic)
  // =========================================================================
  function buildExplosionBig() {
    var frames = [];
    var rng = mulberry32(0xFEED9876);
    var radii  = [8, 16, 26, 38, 50, 60, 66, 70];
    var alphas = [1,  1,  1, 0.95, 0.85, 0.65, 0.4, 0.15];
    var colors = [
      ['#ffffff','#ffffcc','#ffcc00'],
      ['#ffffff','#ffee88','#ff8800'],
      ['#ffffff','#ffcc44','#ff4400'],
      ['#ffee00','#ff8800','#cc2200'],
      ['#ff8800','#cc2200','#880000'],
      ['#ff4400','#881100','#440800'],
      ['#882200','#441100','#220800'],
      ['#441100','#220800','#110400']
    ];
    for (var f = 0; f < 8; f++) {
      var r  = radii[f];
      var S  = r * 2 + 24;
      var c  = makeCanvas(S, S);
      var ctx = ctx2d(c);
      var cx = S/2, cy = S/2;
      ctx.save();
      ctx.globalAlpha = alphas[f];
      ctx.shadowColor = colors[f][0];
      ctx.shadowBlur  = r * 0.6;
      // Smoke ring at later frames
      if (f >= 4) {
        for (var ring = 0; ring < 2; ring++) {
          ctx.beginPath();
          ctx.arc(cx, cy, r * (0.8 + ring * 0.15), 0, TAU);
          ctx.strokeStyle = 'rgba(60,30,10,' + (0.6 - ring * 0.2 - (f-4)*0.1) + ')';
          ctx.lineWidth = 5 - ring;
          ctx.stroke();
        }
      }
      // Main fireball
      var grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
      grad.addColorStop(0,   colors[f][0]);
      grad.addColorStop(0.35, colors[f][1]);
      grad.addColorStop(1,   colors[f][2]);
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, TAU);
      ctx.fillStyle = grad;
      ctx.fill();
      // Jagged edge bumps
      var bumps = 14;
      ctx.beginPath();
      for (var b = 0; b <= bumps; b++) {
        var ba = (b / bumps) * TAU;
        var br = r * (0.75 + (rng() * 0.35));
        var bx = cx + Math.cos(ba) * br;
        var by = cy + Math.sin(ba) * br;
        if (b === 0) ctx.moveTo(bx, by);
        else ctx.lineTo(bx, by);
      }
      ctx.closePath();
      ctx.fillStyle = colors[f][1];
      ctx.globalAlpha *= 0.4;
      ctx.fill();
      ctx.globalAlpha = alphas[f];
      // Sparks
      var sparks = 12 + f;
      for (var sp = 0; sp < sparks; sp++) {
        var sa  = rng() * TAU;
        var sr  = r * (0.4 + rng() * 0.7);
        var ss  = 2.5 + rng() * 3;
        var spx = cx + Math.cos(sa) * sr;
        var spy = cy + Math.sin(sa) * sr;
        ctx.beginPath();
        ctx.arc(spx, spy, ss, 0, TAU);
        ctx.fillStyle = colors[f][0];
        ctx.fill();
      }
      ctx.restore();
      frames.push(c);
    }
    Assets.sprites['explosionBig'] = { frames: frames, fps: 16 };
  }

  // =========================================================================
  // POWERUPS  (4 frames each — spinning capsule with letter)
  // =========================================================================
  function buildPowerups() {
    var types = [
      { name: 'powerup_S', letter: 'S', color0: '#aaff44', color1: '#448800', glow: '#88ff00' },
      { name: 'powerup_L', letter: 'L', color0: '#44aaff', color1: '#004488', glow: '#44aaff' },
      { name: 'powerup_M', letter: 'M', color0: '#ff8844', color1: '#882200', glow: '#ff6600' },
      { name: 'powerup_H', letter: 'H', color0: '#ff44aa', color1: '#880044', glow: '#ff44aa' },
      { name: 'powerup_D', letter: 'D', color0: '#cc88ff', color1: '#440088', glow: '#aa44ff' },
    ];
    var W = 32, H = 20;
    // 4 frames simulate Y-axis spin: full, squeezed, edge, squeezed-back
    var xScales = [1, 0.5, 0.05, 0.5]; // simulated perspective squeeze
    types.forEach(function(tp) {
      var frames = [];
      for (var f = 0; f < 4; f++) {
        var c = makeCanvas(W, H);
        var ctx = ctx2d(c);
        var cx = W/2, cy = H/2;
        var xs = xScales[f];
        ctx.save();
        ctx.shadowColor = tp.glow;
        ctx.shadowBlur  = 10;
        // Capsule (stretched ellipse)
        ctx.translate(cx, cy);
        ctx.scale(xs, 1);
        var capGrad = ctx.createRadialGradient(-3, -4, 1, 0, 0, 12);
        capGrad.addColorStop(0,   '#ffffff');
        capGrad.addColorStop(0.3, tp.color0);
        capGrad.addColorStop(1,   tp.color1);
        ctx.beginPath();
        ctx.ellipse(0, 0, W * 0.44, H * 0.44, 0, 0, TAU);
        ctx.fillStyle = capGrad;
        ctx.fill();
        ctx.strokeStyle = tp.glow;
        ctx.lineWidth = 1.2 / xs;
        ctx.stroke();
        ctx.restore();
        // Letter (always full-width, drawn after scaling context restored)
        if (xs > 0.15) {
          ctx.save();
          ctx.globalAlpha = xs;
          ctx.shadowColor = '#ffffff';
          ctx.shadowBlur  = 6;
          ctx.fillStyle = '#ffffff';
          ctx.font = 'bold ' + Math.round(11 * xs) + 'px monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(tp.letter, cx, cy + 0.5);
          ctx.restore();
        }
        frames.push(c);
      }
      Assets.sprites[tp.name] = { frames: frames, fps: 8 };
    });
  }

  // =========================================================================
  // DRONE OPTION  (4 frames — orbiting helper pod, cyan/white)
  // =========================================================================
  function buildDroneOption() {
    var W = 22, H = 22;
    var frames = [];
    for (var f = 0; f < 4; f++) {
      var c = makeCanvas(W, H);
      var ctx = ctx2d(c);
      var cx = W/2, cy = H/2;
      var angle = f * Math.PI / 4;
      ctx.save();
      ctx.shadowColor = '#00ccff';
      ctx.shadowBlur  = 12;
      // Outer ring
      ctx.beginPath();
      ctx.arc(cx, cy, 9, 0, TAU);
      ctx.strokeStyle = 'rgba(0,200,255,0.6)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      // Body
      var grad = ctx.createRadialGradient(cx - 2, cy - 2, 1, cx, cy, 8);
      grad.addColorStop(0,   '#e0f8ff');
      grad.addColorStop(0.4, '#40c8ff');
      grad.addColorStop(1,   '#004488');
      ctx.beginPath();
      ctx.arc(cx, cy, 7, 0, TAU);
      ctx.fillStyle = grad;
      ctx.fill();
      // Spinning detail line
      ctx.strokeStyle = 'rgba(200,240,255,0.7)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(angle) * 4, cy + Math.sin(angle) * 4);
      ctx.lineTo(cx + Math.cos(angle + Math.PI) * 4, cy + Math.sin(angle + Math.PI) * 4);
      ctx.stroke();
      // Center dot
      ctx.beginPath();
      ctx.arc(cx, cy, 2, 0, TAU);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.restore();
      frames.push(c);
    }
    Assets.sprites['drone_option'] = { frames: frames, fps: 8 };
  }

  // =========================================================================
  // BACKGROUND 1 — Deep Space Nebula  (4 layers)
  // =========================================================================
  function buildBackground1() {
    var BW = 960, BH = 540;
    var rng = mulberry32(0x11223344);
    var layers = [];

    // ── Layer 0: Far dim starfield (speed 10 px/s) ──────────────────────────
    (function() {
      var c = makeCanvas(BW, BH);
      var ctx = ctx2d(c);
      ctx.fillStyle = '#020408';
      ctx.fillRect(0, 0, BW, BH);
      // Dim distant stars
      for (var i = 0; i < 220; i++) {
        var sx = rng() * BW, sy = rng() * BH;
        var sr = 0.4 + rng() * 0.7;
        var sb = 0.3 + rng() * 0.4;
        ctx.beginPath();
        ctx.arc(sx, sy, sr, 0, TAU);
        ctx.fillStyle = 'rgba(180,200,240,' + sb + ')';
        ctx.fill();
      }
      // Ensure seamless tiling: duplicate right edge stars to left
      var imageData = ctx.getImageData(BW - 2, 0, 2, BH);
      ctx.putImageData(imageData, -2, 0);
      layers.push({ canvas: c, speed: 10 });
    }());

    // ── Layer 1: Nebula clouds (speed 30 px/s) ──────────────────────────────
    (function() {
      var c = makeCanvas(BW, BH);
      var ctx = ctx2d(c);
      ctx.clearRect(0, 0, BW, BH);
      // Big soft radial nebula blobs
      var nebulae = [
        { x: 200, y: 160, rx: 280, ry: 200, c0: 'rgba(60,20,120,0.35)', c1: 'rgba(20,0,60,0)' },
        { x: 650, y: 320, rx: 300, ry: 220, c0: 'rgba(100,10,140,0.30)', c1: 'rgba(40,0,80,0)' },
        { x: 400, y: 420, rx: 260, ry: 160, c0: 'rgba(20,40,160,0.28)', c1: 'rgba(0,10,80,0)' },
        { x: 820, y: 100, rx: 220, ry: 180, c0: 'rgba(140,20,100,0.25)', c1: 'rgba(60,0,50,0)' },
        { x: 80,  y: 380, rx: 200, ry: 160, c0: 'rgba(80,0,180,0.22)',   c1: 'rgba(20,0,80,0)' },
      ];
      nebulae.forEach(function(nb) {
        var grad = ctx.createRadialGradient(nb.x, nb.y, 0, nb.x, nb.y, Math.max(nb.rx, nb.ry));
        grad.addColorStop(0, nb.c0);
        grad.addColorStop(1, nb.c1);
        ctx.save();
        ctx.scale(nb.rx / Math.max(nb.rx, nb.ry), nb.ry / Math.max(nb.rx, nb.ry));
        var scx = nb.x * Math.max(nb.rx, nb.ry) / nb.rx;
        var scy = nb.y * Math.max(nb.rx, nb.ry) / nb.ry;
        ctx.restore();
        // Draw without scale distortion using ellipse
        ctx.save();
        ctx.beginPath();
        ctx.ellipse(nb.x, nb.y, nb.rx, nb.ry, 0, 0, TAU);
        var ng = ctx.createRadialGradient(nb.x, nb.y, 0, nb.x, nb.y, nb.rx);
        ng.addColorStop(0, nb.c0);
        ng.addColorStop(1, nb.c1);
        ctx.fillStyle = ng;
        ctx.fill();
        ctx.restore();
      });
      // Wrap: draw nebulae again offset by BW for seamless tiling
      nebulae.forEach(function(nb) {
        ctx.save();
        ctx.beginPath();
        ctx.ellipse(nb.x - BW, nb.y, nb.rx, nb.ry, 0, 0, TAU);
        var ng = ctx.createRadialGradient(nb.x - BW, nb.y, 0, nb.x - BW, nb.y, nb.rx);
        ng.addColorStop(0, nb.c0);
        ng.addColorStop(1, nb.c1);
        ctx.fillStyle = ng;
        ctx.fill();
        ctx.restore();
        ctx.save();
        ctx.beginPath();
        ctx.ellipse(nb.x + BW, nb.y, nb.rx, nb.ry, 0, 0, TAU);
        var ng2 = ctx.createRadialGradient(nb.x + BW, nb.y, 0, nb.x + BW, nb.y, nb.rx);
        ng2.addColorStop(0, nb.c0);
        ng2.addColorStop(1, nb.c1);
        ctx.fillStyle = ng2;
        ctx.fill();
        ctx.restore();
      });
      layers.push({ canvas: c, speed: 30 });
    }());

    // ── Layer 2: Brighter nearer stars + distant planet (speed 60 px/s) ─────
    (function() {
      var c = makeCanvas(BW, BH);
      var ctx = ctx2d(c);
      ctx.clearRect(0, 0, BW, BH);
      // Brighter stars
      for (var i = 0; i < 80; i++) {
        var sx = rng() * BW, sy = rng() * BH;
        var sr = 0.6 + rng() * 1.2;
        var sc = rng();
        ctx.save();
        ctx.shadowColor = sc > 0.8 ? '#ffeeaa' : '#ccddff';
        ctx.shadowBlur  = sr * 3;
        ctx.beginPath();
        ctx.arc(sx, sy, sr, 0, TAU);
        ctx.fillStyle = sc > 0.8 ? '#ffeecc' : '#e0eeff';
        ctx.fill();
        ctx.restore();
      }
      // Distant planet
      var px = 780, py = 120, pr = 55;
      ctx.save();
      ctx.shadowColor = '#8866aa';
      ctx.shadowBlur  = 20;
      var planetGrad = ctx.createRadialGradient(px - 16, py - 16, 4, px, py, pr);
      planetGrad.addColorStop(0,   '#ccbbee');
      planetGrad.addColorStop(0.3, '#9966cc');
      planetGrad.addColorStop(0.7, '#553388');
      planetGrad.addColorStop(1,   '#220d44');
      ctx.beginPath();
      ctx.arc(px, py, pr, 0, TAU);
      ctx.fillStyle = planetGrad;
      ctx.fill();
      // Atmosphere rim
      var atmGrad = ctx.createRadialGradient(px, py, pr - 4, px, py, pr + 8);
      atmGrad.addColorStop(0,   'rgba(180,140,255,0.3)');
      atmGrad.addColorStop(1,   'rgba(100,60,180,0)');
      ctx.beginPath();
      ctx.arc(px, py, pr + 8, 0, TAU);
      ctx.fillStyle = atmGrad;
      ctx.fill();
      // Planet rings
      ctx.globalAlpha = 0.5;
      ctx.strokeStyle = 'rgba(200,180,255,0.6)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(px, py, pr + 30, 10, -0.2, 0, TAU);
      ctx.stroke();
      ctx.globalAlpha = 0.3;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(px, py, pr + 44, 14, -0.2, 0, TAU);
      ctx.stroke();
      ctx.restore();
      layers.push({ canvas: c, speed: 60 });
    }());

    // ── Layer 3: Foreground bright stars + star clusters (speed 120 px/s) ───
    (function() {
      var c = makeCanvas(BW, BH);
      var ctx = ctx2d(c);
      ctx.clearRect(0, 0, BW, BH);
      // Occasional bright twinkle stars
      for (var i = 0; i < 30; i++) {
        var sx = rng() * BW, sy = rng() * BH;
        var sr = 1.2 + rng() * 1.8;
        ctx.save();
        ctx.shadowColor = '#ffffff';
        ctx.shadowBlur  = sr * 5;
        ctx.beginPath();
        ctx.arc(sx, sy, sr, 0, TAU);
        ctx.fillStyle = '#ffffff';
        ctx.fill();
        // 4-point star spike
        ctx.strokeStyle = 'rgba(255,255,255,0.5)';
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.moveTo(sx - sr * 3, sy); ctx.lineTo(sx + sr * 3, sy);
        ctx.moveTo(sx, sy - sr * 3); ctx.lineTo(sx, sy + sr * 3);
        ctx.stroke();
        ctx.restore();
      }
      layers.push({ canvas: c, speed: 120 });
    }());

    Assets.backgrounds[1] = layers;
  }

  // =========================================================================
  // BACKGROUND 2 — Alien Bio-Mech Cavern  (4 layers)
  // =========================================================================
  function buildBackground2() {
    var BW = 960, BH = 540;
    var rng = mulberry32(0x55667788);
    var layers = [];

    // ── Layer 0: Dark teal/green gradient backdrop (speed 10 px/s) ──────────
    (function() {
      var c = makeCanvas(BW, BH);
      var ctx = ctx2d(c);
      var grad = ctx.createLinearGradient(0, 0, 0, BH);
      grad.addColorStop(0,   '#02100c');
      grad.addColorStop(0.3, '#041810');
      grad.addColorStop(0.7, '#041810');
      grad.addColorStop(1,   '#02100c');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, BW, BH);
      // Faint bio-luminescent glow patches
      for (var i = 0; i < 8; i++) {
        var gx = rng() * BW, gy = rng() * BH;
        var gr = 40 + rng() * 80;
        ctx.save();
        var bg = ctx.createRadialGradient(gx, gy, 0, gx, gy, gr);
        bg.addColorStop(0,   'rgba(0,80,50,0.15)');
        bg.addColorStop(1,   'rgba(0,40,20,0)');
        ctx.beginPath();
        ctx.arc(gx, gy, gr, 0, TAU);
        ctx.fillStyle = bg;
        ctx.fill();
        ctx.restore();
      }
      layers.push({ canvas: c, speed: 10 });
    }());

    // ── Layer 1: Distant rock arches (speed 30 px/s) ─────────────────────────
    (function() {
      var c = makeCanvas(BW, BH);
      var ctx = ctx2d(c);
      ctx.clearRect(0, 0, BW, BH);
      ctx.save();
      ctx.shadowColor = '#003322';
      ctx.shadowBlur  = 20;
      // Draw arches across the full width (seamless: also draw wrapping copies)
      var archData = [
        { x: 160, w: 200, top: true },
        { x: 480, w: 240, top: true },
        { x: 780, w: 180, top: true },
        { x: 100, w: 160, top: false },
        { x: 380, w: 220, top: false },
        { x: 700, w: 200, top: false },
      ];
      function drawArch(ax, aw, atop) {
        var archGrad = ctx.createLinearGradient(0, atop ? 0 : BH, 0, atop ? BH * 0.45 : BH * 0.55);
        archGrad.addColorStop(0,   '#061a10');
        archGrad.addColorStop(0.7, '#0a2a18');
        archGrad.addColorStop(1,   'rgba(6,20,12,0)');
        ctx.beginPath();
        var ah = BH * 0.35;
        if (atop) {
          ctx.moveTo(ax - aw/2, 0);
          ctx.lineTo(ax - aw/2, ah * 0.6);
          ctx.quadraticCurveTo(ax, ah, ax + aw/2, ah * 0.6);
          ctx.lineTo(ax + aw/2, 0);
        } else {
          ctx.moveTo(ax - aw/2, BH);
          ctx.lineTo(ax - aw/2, BH - ah * 0.6);
          ctx.quadraticCurveTo(ax, BH - ah, ax + aw/2, BH - ah * 0.6);
          ctx.lineTo(ax + aw/2, BH);
        }
        ctx.closePath();
        ctx.fillStyle = archGrad;
        ctx.fill();
        // Rib lines on arch
        ctx.strokeStyle = 'rgba(0,80,40,0.4)';
        ctx.lineWidth = 1.2;
        var ribs = 5;
        for (var ri = 0; ri < ribs; ri++) {
          var rt = (ri + 1) / (ribs + 1);
          ctx.beginPath();
          if (atop) {
            ctx.moveTo(ax - aw/2 * rt, 0);
            ctx.quadraticCurveTo(ax * (1 - rt * 0.1), ah * rt, ax + aw/2 * rt, 0);
          } else {
            ctx.moveTo(ax - aw/2 * rt, BH);
            ctx.quadraticCurveTo(ax * (1 - rt * 0.1), BH - ah * rt, ax + aw/2 * rt, BH);
          }
          ctx.stroke();
        }
      }
      archData.forEach(function(a) {
        drawArch(a.x, a.w, a.top);
        drawArch(a.x + BW, a.w, a.top);
        drawArch(a.x - BW, a.w, a.top);
      });
      ctx.restore();
      layers.push({ canvas: c, speed: 30 });
    }());

    // ── Layer 2: Organic ribbed cavern walls (speed 60 px/s) ─────────────────
    (function() {
      var c = makeCanvas(BW, BH);
      var ctx = ctx2d(c);
      ctx.clearRect(0, 0, BW, BH);
      // Top cavern wall — organic ribbed surface
      ctx.save();
      ctx.shadowColor = '#00cc66';
      ctx.shadowBlur  = 8;
      // Top wall base
      var topGrad = ctx.createLinearGradient(0, 0, 0, 120);
      topGrad.addColorStop(0,   '#040d08');
      topGrad.addColorStop(0.6, '#082818');
      topGrad.addColorStop(1,   'rgba(4,10,6,0)');
      ctx.beginPath();
      ctx.moveTo(0, 0);
      // Jagged organic edge
      var segs = 32;
      for (var i = 0; i <= segs; i++) {
        var wx = (i / segs) * BW;
        var baseY = 80 + Math.sin(i * 0.7) * 20 + Math.sin(i * 1.3) * 10;
        if (i === 0) ctx.lineTo(wx, baseY);
        else ctx.lineTo(wx, baseY);
      }
      ctx.lineTo(BW, 0);
      ctx.closePath();
      ctx.fillStyle = topGrad;
      ctx.fill();
      // Organic ribs on top wall
      for (var ri = 0; ri < 14; ri++) {
        var rx = (ri / 14) * BW + 20;
        ctx.beginPath();
        ctx.moveTo(rx, 0);
        ctx.quadraticCurveTo(rx + 10, 50 + rng() * 30, rx + 5, 90 + rng() * 20);
        ctx.strokeStyle = 'rgba(0,180,80,' + (0.3 + rng() * 0.3) + ')';
        ctx.lineWidth = 2 + rng() * 2;
        ctx.lineCap = 'round';
        ctx.stroke();
        // Bio-luminescent tip
        ctx.beginPath();
        ctx.arc(rx + 5, 88 + rng() * 20, 3, 0, TAU);
        ctx.fillStyle = 'rgba(0,255,100,0.5)';
        ctx.fill();
      }
      ctx.restore();

      // Bottom cavern wall
      ctx.save();
      ctx.shadowColor = '#00cc66';
      ctx.shadowBlur  = 8;
      var botGrad = ctx.createLinearGradient(0, BH - 120, 0, BH);
      botGrad.addColorStop(0,   'rgba(4,10,6,0)');
      botGrad.addColorStop(0.4, '#082818');
      botGrad.addColorStop(1,   '#040d08');
      ctx.beginPath();
      ctx.moveTo(0, BH);
      for (var i = 0; i <= segs; i++) {
        var wx = (i / segs) * BW;
        var baseY = BH - 80 - Math.sin(i * 0.9 + 1) * 20 - Math.sin(i * 1.5 + 2) * 10;
        ctx.lineTo(wx, baseY);
      }
      ctx.lineTo(BW, BH);
      ctx.closePath();
      ctx.fillStyle = botGrad;
      ctx.fill();
      // Ribs on bottom
      for (var ri = 0; ri < 12; ri++) {
        var rx = (ri / 12) * BW + 30;
        ctx.beginPath();
        ctx.moveTo(rx, BH);
        ctx.quadraticCurveTo(rx - 8, BH - 50 - rng() * 30, rx - 3, BH - 90 - rng() * 20);
        ctx.strokeStyle = 'rgba(0,160,60,' + (0.25 + rng() * 0.3) + ')';
        ctx.lineWidth = 2 + rng() * 2;
        ctx.lineCap = 'round';
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(rx - 3, BH - 88 - rng() * 20, 3, 0, TAU);
        ctx.fillStyle = 'rgba(0,200,80,0.45)';
        ctx.fill();
      }
      ctx.restore();
      layers.push({ canvas: c, speed: 60 });
    }());

    // ── Layer 3: Foreground drifting spores/particles (speed 120 px/s) ───────
    (function() {
      var c = makeCanvas(BW, BH);
      var ctx = ctx2d(c);
      ctx.clearRect(0, 0, BW, BH);
      // Spore particles — small glowing orbs
      for (var i = 0; i < 55; i++) {
        var sx = rng() * BW;
        var sy = 80 + rng() * (BH - 160); // keep them in the playfield band
        var sr = 1 + rng() * 2.5;
        var hue = rng() > 0.5 ? '#00ff88' : '#44ffaa';
        ctx.save();
        ctx.shadowColor = hue;
        ctx.shadowBlur  = sr * 4;
        var sporeGrad = ctx.createRadialGradient(sx, sy, 0, sx, sy, sr + 2);
        sporeGrad.addColorStop(0,   'rgba(255,255,255,0.9)');
        sporeGrad.addColorStop(0.4, 'rgba(100,255,160,0.6)');
        sporeGrad.addColorStop(1,   'rgba(0,180,80,0)');
        ctx.beginPath();
        ctx.arc(sx, sy, sr + 2, 0, TAU);
        ctx.fillStyle = sporeGrad;
        ctx.fill();
        ctx.restore();
      }
      layers.push({ canvas: c, speed: 120 });
    }());

    Assets.backgrounds[2] = layers;
  }

  // ── Attach to window ────────────────────────────────────────────────────────
  window.Assets = Assets;

}());
