/* engine.js — Game loop, state machine, collisions, HUD, parallax
   Attaches window.Game
   Canvas: 960x540, entity center coords, AABB collisions.
*/
(function (window) {
  'use strict';

  var CW = 960, CH = 540;

  // ─── tiny AABB helper ───────────────────────────────────────────────────
  function aabb(a, b) {
    var aw = (a.w || 0) * 0.5, ah = (a.h || 0) * 0.5;
    var bw = (b.w || 0) * 0.5, bh = (b.h || 0) * 0.5;
    return (
      a.x - aw < b.x + bw &&
      a.x + aw > b.x - bw &&
      a.y - ah < b.y + bh &&
      a.y + ah > b.y - bh
    );
  }

  // ─── Game constructor ────────────────────────────────────────────────────
  Game._uidCounter = 0;

  function Game(canvas) {
    this.canvas = canvas;
    this.ctx    = canvas.getContext('2d');

    // game state
    this.state    = 'title';
    this.time     = 0;
    this.level    = 1;
    this.levelDef = null;
    this.score    = 0;
    this.hiScore  = parseInt(localStorage.getItem('nebulaHi') || '0', 10);

    // entity buckets
    this.player        = null;
    this.enemies       = [];
    this.playerBullets = [];
    this.enemyBullets  = [];
    this.powerups      = [];
    this.boss          = null;

    // event processing
    this._eventIdx = 0;

    // screen shake
    this._shake    = 0;
    this._shakeX   = 0;
    this._shakeY   = 0;

    // parallax scroll values per layer (continuously increasing px)
    this._scrolls = [];

    // interlude / state timers
    this._interludeTimer = 0;
    this._gameoverInputDelay = 0;
    this._victoryInputDelay  = 0;

    // bossHP display
    this._bossMaxHp = 0;

    // big boss-death sequence
    this._bossDeathTimer  = 0;
    this._bossDeathActive = false;
    this._bossDeathNext   = 0;
    this._bossDeathBoom   = 0;

    // pause
    this.paused = false;

    // RAF handle
    this._rafId    = 0;
    this._lastTime = 0;

    // input state
    this.input = {
      up: false, down: false, left: false, right: false,
      fire: false,
      justFire: false,
      enter: false,   // edge
      pause: false,   // edge
      mute:  false,   // edge
      _prevFire: false,
      _prevEnter: false,
      _prevP:     false,
      _prevM:     false
    };

    // title screen starfield
    this._titleStars = [];
    for (var i = 0; i < 200; i++) {
      this._titleStars.push({
        x: Math.random() * CW,
        y: Math.random() * CH,
        speed: 20 + Math.random() * 80,
        r: Math.random() * 1.5 + 0.3,
        bright: Math.random()
      });
    }
    this._titleBlink = 0;
    this._titleMusicStarted = false;
  }

  // ─── public API methods ──────────────────────────────────────────────────

  Game.prototype.spawnEnemy = function (e) {
    this.enemies.push(e);
  };

  Game.prototype.addPlayerBullet = function (b) {
    this.playerBullets.push(b);
  };

  Game.prototype.addEnemyBullet = function (b) {
    this.enemyBullets.push(b);
  };

  Game.prototype.spawnPowerup = function (letter, x, y) {
    if (typeof PowerUp !== 'undefined') {
      this.powerups.push(new PowerUp(letter, x, y));
    }
  };

  Game.prototype.addScore = function (n) {
    this.score += n;
    if (this.score > this.hiScore) {
      this.hiScore = this.score;
      localStorage.setItem('nebulaHi', String(this.hiScore));
    }
  };

  Game.prototype.shake = function (amount) {
    if (amount > this._shake) this._shake = amount;
  };

  // ─── start ───────────────────────────────────────────────────────────────

  Game.prototype.start = function () {
    this._lastTime = performance.now();
    this._loop();
  };

  // ─── main loop ───────────────────────────────────────────────────────────

  Game.prototype._loop = function () {
    var self = this;
    this._rafId = requestAnimationFrame(function (ts) {
      var dt = (ts - self._lastTime) / 1000;
      self._lastTime = ts;
      dt = Math.min(dt, 0.05); // clamp
      self._tick(dt);
      self._draw();
      self._loop();
    });
  };

  // ─── tick / update ───────────────────────────────────────────────────────

  Game.prototype._tick = function (dt) {
    var inp = this.input;

    // compute edge signals
    inp.justFire  = inp.fire && !inp._prevFire;
    inp.enter     = inp._rawEnter  && !inp._prevEnter;
    inp.pause     = inp._rawPause  && !inp._prevP;
    inp.mute      = inp._rawMute   && !inp._prevM;

    // store prev
    inp._prevFire  = inp.fire;
    inp._prevEnter = inp._rawEnter;
    inp._prevP     = inp._rawPause;
    inp._prevM     = inp._rawMute;

    // mute toggle (any state)
    if (inp.mute && typeof AudioSys !== 'undefined') {
      AudioSys.toggleMute();
    }

    if (this.state === 'title') {
      this._tickTitle(dt, inp);
      return;
    }

    // pause (only while playing)
    if (this.state === 'playing' && inp.pause) {
      this.paused = !this.paused;
    }
    if (this.paused) return;

    if (this.state === 'playing') {
      this._tickPlaying(dt, inp);
    } else if (this.state === 'interlude') {
      this._tickInterlude(dt, inp);
    } else if (this.state === 'gameover') {
      this._tickGameover(dt, inp);
    } else if (this.state === 'victory') {
      this._tickVictory(dt, inp);
    }
  };

  // ─── title ───────────────────────────────────────────────────────────────

  Game.prototype._tickTitle = function (dt, inp) {
    this._titleBlink += dt;

    // animate stars
    var stars = this._titleStars;
    for (var i = 0; i < stars.length; i++) {
      stars[i].x -= stars[i].speed * dt;
      if (stars[i].x < 0) stars[i].x += CW;
    }

    if (!this._titleMusicStarted && typeof AudioSys !== 'undefined' && AudioSys._ready) {
      AudioSys.playMusic('title');
      this._titleMusicStarted = true;
    }

    if (inp.enter) {
      this._startLevel(1);
    }
  };

  // ─── playing ─────────────────────────────────────────────────────────────

  Game.prototype._tickPlaying = function (dt, inp) {
    this.time += dt;

    // scroll parallax
    var layers = this.levelDef && this.levelDef.bgLayers ? this.levelDef.bgLayers : [];
    for (var li = 0; li < layers.length; li++) {
      if (this._scrolls[li] === undefined) this._scrolls[li] = 0;
      this._scrolls[li] += layers[li].speed * dt;
    }

    // consume level events
    this._consumeEvents();

    // boss-death sequence takes priority
    if (this._bossDeathActive) {
      this._tickBossDeath(dt);
      return;
    }

    // update player
    if (this.player) {
      var wasCharging = this.player.charging;
      this.player.update(dt, this, inp);

      // engine plays sfx based on player flags
      var jf = this.player.justFired;
      if (jf) {
        if (typeof AudioSys !== 'undefined') {
          if (jf === 'shoot')        AudioSys.sfx('shoot');
          else if (jf === 'laser')   AudioSys.sfx('laser');
          else if (jf === 'missile') AudioSys.sfx('missile');
          else if (jf === 'beam')    AudioSys.sfx('beam');
        }
      }
      // play charge SFX once when charging starts
      if (this.player.charging && !wasCharging) {
        if (typeof AudioSys !== 'undefined') AudioSys.sfx('charge');
      }
    }

    // update enemies (backwards for safe splice-free iteration)
    var i;
    for (i = this.enemies.length - 1; i >= 0; i--) {
      this.enemies[i].update(dt, this);
    }

    // update bullets
    for (i = this.playerBullets.length - 1; i >= 0; i--) {
      this.playerBullets[i].update(dt, this);
    }
    for (i = this.enemyBullets.length - 1; i >= 0; i--) {
      this.enemyBullets[i].update(dt, this);
    }

    // update powerups
    for (i = this.powerups.length - 1; i >= 0; i--) {
      this.powerups[i].update(dt, this);
    }

    // update effects
    if (typeof Effects !== 'undefined') Effects.update(dt);

    // ─── collisions ──────────────────────────────────────────────────────

    // playerBullets × enemies
    var pb = this.playerBullets;
    var en = this.enemies;
    for (i = pb.length - 1; i >= 0; i--) {
      var bullet = pb[i];
      if (bullet.dead) continue;
      for (var j = en.length - 1; j >= 0; j--) {
        var enemy = en[j];
        if (enemy.dead) continue;
        if (aabb(bullet, enemy)) {
          // Pierce bullets use hitSet to avoid multi-hitting same enemy per pass
          if (bullet.pierce) {
            if (!bullet.hitSet) bullet.hitSet = {};
            var eid = enemy._uid;
            if (!eid) { eid = enemy._uid = ++Game._uidCounter; }
            if (bullet.hitSet[eid]) continue; // already hit this enemy
            bullet.hitSet[eid] = true;
          } else {
            bullet.dead = true;
          }
          enemy.hp -= bullet.dmg || 1;
          enemy.flash = 0.08;
          if (typeof AudioSys !== 'undefined') AudioSys.sfx('hit');
          if (enemy.hp <= 0) {
            this._killEnemy(enemy);
          }
          if (bullet.dead) break;
        }
      }
    }

    // enemyBullets × player
    var player = this.player;
    if (player && !player.dead && player.invuln <= 0) {
      var eb = this.enemyBullets;
      for (i = eb.length - 1; i >= 0; i--) {
        var ebul = eb[i];
        if (ebul.dead) continue;
        if (aabb(ebul, player)) {
          ebul.dead = true;
          player.hit(this);
          if (typeof AudioSys !== 'undefined') AudioSys.sfx('hit');
        }
      }
    }

    // enemies × player (ram)
    if (player && !player.dead && player.invuln <= 0) {
      for (i = en.length - 1; i >= 0; i--) {
        var ram = en[i];
        if (ram.dead) continue;
        if (aabb(ram, player)) {
          player.hit(this);
          if (typeof AudioSys !== 'undefined') AudioSys.sfx('hit');
          // ram kills small enemy
          if (!ram.isBoss) {
            ram.hp = 0;
            this._killEnemy(ram);
          }
          break;
        }
      }
    }

    // player × powerups
    if (player && !player.dead) {
      var pu = this.powerups;
      for (i = pu.length - 1; i >= 0; i--) {
        if (pu[i].dead) continue;
        if (aabb(pu[i], player)) {
          player.applyPowerup(pu[i].letter, this);
          pu[i].dead = true;
          if (typeof AudioSys !== 'undefined') AudioSys.sfx('powerup');
        }
      }
    }

    // ─── remove dead entities ─────────────────────────────────────────────
    this._purge(this.enemies);
    this._purge(this.playerBullets);
    this._purge(this.enemyBullets);
    this._purge(this.powerups);

    // boss cleanup
    if (this.boss && this.boss.dead) {
      this._startBossDeath();
    }

    // check player death → gameover
    if (player && player.dead && player.lives <= 0 && !player.respawnTimer) {
      this._toGameover();
    }

    // update shake
    if (this._shake > 0) {
      this._shake *= Math.pow(0.85, 1 / 0.016 * dt);
      if (this._shake < 0.2) this._shake = 0;
    }
    this._shakeX = (Math.random() * 2 - 1) * this._shake;
    this._shakeY = (Math.random() * 2 - 1) * this._shake;
  };

  Game.prototype._purge = function (arr) {
    for (var i = arr.length - 1; i >= 0; i--) {
      if (arr[i].dead) arr.splice(i, 1);
    }
  };

  // ─── level event consumption ──────────────────────────────────────────────

  Game.prototype._consumeEvents = function () {
    var events = this.levelDef && this.levelDef.events;
    if (!events) return;
    while (this._eventIdx < events.length && this.time >= events[this._eventIdx].t) {
      var ev = events[this._eventIdx];
      this._eventIdx++;

      if (ev.spawn && typeof Enemies !== 'undefined') {
        var enemy = Enemies.create(ev.spawn, ev.x, ev.y, ev.opts || {});
        this.enemies.push(enemy);
      }

      if (ev.text) {
        // show warning text via floatText centred
        if (typeof Effects !== 'undefined') {
          Effects.floatText(CW / 2, CH / 2 - 60, ev.text, '#ff4444');
        }
      }

      if (ev.boss && typeof Enemies !== 'undefined') {
        var boss = Enemies.create(ev.boss, ev.x || 800, ev.y || CH / 2, ev.opts || {});
        boss.isBoss = true;
        this.boss = boss;
        this.enemies.push(boss);
        this._bossMaxHp = boss.hp || 1;
        // switch to boss music
        if (this.levelDef.bossMusic && typeof AudioSys !== 'undefined') {
          AudioSys.playMusic(this.levelDef.bossMusic);
        }
      }
    }
  };

  // ─── kill enemy helper ────────────────────────────────────────────────────

  Game.prototype._killEnemy = function (enemy) {
    enemy.dead = true;
    enemy.hp   = 0;

    var scale = enemy.isBoss ? 4 : 1;
    if (typeof Effects !== 'undefined') {
      Effects.explosion(enemy.x, enemy.y, scale);
    }
    if (typeof AudioSys !== 'undefined') {
      AudioSys.sfx(enemy.isBoss ? 'bigExplode' : 'explode');
    }
    this.addScore(enemy.score || 100);
    if (typeof Effects !== 'undefined') {
      Effects.floatText(enemy.x, enemy.y - 20, '+' + (enemy.score || 100), '#ffff44');
    }
    if (enemy.drop) {
      this.spawnPowerup(enemy.drop, enemy.x, enemy.y);
    }
  };

  // ─── boss death cinematic ─────────────────────────────────────────────────

  Game.prototype._startBossDeath = function () {
    this._bossDeathActive = true;
    this._bossDeathTimer  = 0;
    this._bossDeathBoom   = 0;
    this._bossDeathNext   = 0;
    this.shake(20);
    if (typeof AudioSys !== 'undefined') AudioSys.sfx('bigExplode');
  };

  Game.prototype._tickBossDeath = function (dt) {
    this._bossDeathTimer += dt;
    this._bossDeathNext  -= dt;

    if (this._bossDeathNext <= 0 && this._bossDeathBoom < 12) {
      this._bossDeathNext = 0.2;
      this._bossDeathBoom++;
      if (this.boss && typeof Effects !== 'undefined') {
        var ox = (Math.random() - 0.5) * (this.boss.w || 80);
        var oy = (Math.random() - 0.5) * (this.boss.h || 60);
        Effects.explosion(this.boss.x + ox, this.boss.y + oy, 2.5);
      }
      this.shake(12);
      if (typeof AudioSys !== 'undefined') AudioSys.sfx('bigExplode');
    }

    if (typeof Effects !== 'undefined') Effects.update(dt);

    if (this._bossDeathTimer >= 3) {
      this._bossDeathActive = false;
      this.boss = null;
      if (this.level < 2) {
        this._toInterlude();
      } else {
        this._toVictory();
      }
    }
  };

  // ─── state transitions ────────────────────────────────────────────────────

  Game.prototype._startLevel = function (lvl) {
    this.level    = lvl;
    this.levelDef = (typeof LEVELS !== 'undefined') ? LEVELS[lvl] : null;
    this.time     = 0;
    this._eventIdx = 0;
    this._scrolls  = [];

    // precompute bgLayers for this level
    if (this.levelDef) {
      var bgIdx = lvl;
      if (typeof Assets !== 'undefined' && Assets.backgrounds && Assets.backgrounds[bgIdx]) {
        this.levelDef.bgLayers = Assets.backgrounds[bgIdx];
      } else {
        this.levelDef.bgLayers = [];
      }
    }

    this.enemies       = [];
    this.playerBullets = [];
    this.enemyBullets  = [];
    this.powerups      = [];
    this.boss          = null;
    this._bossMaxHp    = 0;
    this._bossDeathActive = false;

    if (typeof Effects !== 'undefined') Effects.reset();

    this.player = (typeof Player !== 'undefined') ? new Player(this) : null;

    this.paused = false;
    this.state  = 'playing';

    if (typeof AudioSys !== 'undefined' && this.levelDef) {
      AudioSys.playMusic(this.levelDef.music);
    }

    this._titleMusicStarted = false;
  };

  Game.prototype._toInterlude = function () {
    this.state           = 'interlude';
    this._interludeTimer = 0;
    if (typeof AudioSys !== 'undefined') AudioSys.stopMusic();
  };

  Game.prototype._toVictory = function () {
    this.state               = 'victory';
    this._victoryInputDelay  = 2;
    if (typeof AudioSys !== 'undefined') AudioSys.playMusic('victory');
  };

  Game.prototype._toGameover = function () {
    this.state                = 'gameover';
    this._gameoverInputDelay  = 1.5;
    if (typeof AudioSys !== 'undefined') AudioSys.stopMusic();
    if (typeof AudioSys !== 'undefined') AudioSys.sfx('playerDeath');
  };

  Game.prototype._restart = function () {
    this.score = 0;
    // keep hiScore from memory
    this._titleMusicStarted = false;
    this.state = 'title';
    if (typeof AudioSys !== 'undefined') {
      AudioSys.stopMusic();
      // title music will auto-start next frame once _ready
      this._titleMusicStarted = false;
    }
  };

  // ─── interlude tick ───────────────────────────────────────────────────────

  Game.prototype._tickInterlude = function (dt, inp) {
    this._interludeTimer += dt;
    if (this._interludeTimer > 1 && inp.enter) {
      this._startLevel(2);
    }
    // auto-advance after 5s
    if (this._interludeTimer > 5) {
      this._startLevel(2);
    }
  };

  // ─── gameover tick ────────────────────────────────────────────────────────

  Game.prototype._tickGameover = function (dt, inp) {
    this._gameoverInputDelay -= dt;
    if (this._gameoverInputDelay <= 0 && inp.enter) {
      this._restart();
    }
  };

  // ─── victory tick ─────────────────────────────────────────────────────────

  Game.prototype._tickVictory = function (dt, inp) {
    this._victoryInputDelay -= dt;
    if (this._victoryInputDelay <= 0 && inp.enter) {
      this._restart();
    }
  };

  // ─── draw ─────────────────────────────────────────────────────────────────

  Game.prototype._draw = function () {
    var ctx = this.ctx;
    ctx.clearRect(0, 0, CW, CH);
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, CW, CH);

    if (this.state === 'title') {
      this._drawTitle(ctx);
      return;
    }

    if (this.state === 'gameover') {
      this._drawGameover(ctx);
      return;
    }

    if (this.state === 'victory') {
      this._drawVictory(ctx);
      return;
    }

    if (this.state === 'interlude') {
      this._drawInterlude(ctx);
      return;
    }

    // playing (including boss-death sub-state)
    this._drawWorld(ctx);
    this._drawHUD(ctx);

    if (this.paused) this._drawPause(ctx);
  };

  // ─── world draw (parallax + entities + effects, with shake) ───────────────

  Game.prototype._drawWorld = function (ctx) {
    ctx.save();
    if (this._shake > 0.2) {
      ctx.translate(this._shakeX, this._shakeY);
    }

    // ── parallax background ──
    var layers = this.levelDef && this.levelDef.bgLayers ? this.levelDef.bgLayers : [];
    for (var li = 0; li < layers.length; li++) {
      var layer = layers[li];
      var scroll = this._scrolls[li] || 0;
      var offset = scroll % CW;
      // draw canvas twice for horizontal wrap
      ctx.drawImage(layer.canvas, -offset, 0);
      ctx.drawImage(layer.canvas, CW - offset, 0);
    }

    // fallback solid background if no layers
    if (layers.length === 0) {
      ctx.fillStyle = '#050510';
      ctx.fillRect(0, 0, CW, CH);
    }

    // ── entities ──
    var i;
    var player = this.player;

    // powerups
    for (i = 0; i < this.powerups.length; i++) {
      if (!this.powerups[i].dead) this.powerups[i].draw(ctx, this);
    }

    // enemy bullets
    for (i = 0; i < this.enemyBullets.length; i++) {
      if (!this.enemyBullets[i].dead) this.enemyBullets[i].draw(ctx, this);
    }

    // player bullets
    for (i = 0; i < this.playerBullets.length; i++) {
      if (!this.playerBullets[i].dead) this.playerBullets[i].draw(ctx, this);
    }

    // enemies
    for (i = 0; i < this.enemies.length; i++) {
      if (!this.enemies[i].dead) this.enemies[i].draw(ctx, this);
    }

    // player
    if (player && !player.dead) {
      player.draw(ctx, this);
    }

    // effects (additive particles, drawn last in world)
    if (typeof Effects !== 'undefined') Effects.draw(ctx);

    ctx.restore();
  };

  // ─── HUD ──────────────────────────────────────────────────────────────────

  Game.prototype._drawHUD = function (ctx) {
    ctx.save();

    // top bar background
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(0, 0, CW, 36);

    // score
    ctx.font = 'bold 18px "Courier New", monospace';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#00e5ff';
    ctx.shadowColor = '#00e5ff';
    ctx.shadowBlur = 8;
    ctx.fillText('SCORE ' + this._fmt(this.score), 12, 24);

    // hi-score
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffaa00';
    ctx.shadowColor = '#ffaa00';
    ctx.fillText('HI ' + this._fmt(this.hiScore), CW / 2, 24);

    // lives (ship icons)
    ctx.shadowBlur = 0;
    var lives = this.player ? this.player.lives : 0;
    for (var li = 0; li < lives; li++) {
      this._drawLifeIcon(ctx, CW - 20 - li * 26, 18);
    }

    // active powerups
    if (this.player) {
      this._drawPowerupBadges(ctx);
      this._drawChargeBar(ctx);
    }

    // boss health bar
    if (this.boss && !this.boss.dead && this._bossMaxHp > 0) {
      this._drawBossBar(ctx);
    }

    ctx.restore();
  };

  Game.prototype._fmt = function (n) {
    return String(n).padStart(8, '0');
  };

  Game.prototype._drawLifeIcon = function (ctx, x, y) {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = '#4488ff';
    ctx.shadowColor = '#4488ff';
    ctx.shadowBlur = 6;
    // tiny ship silhouette
    ctx.beginPath();
    ctx.moveTo(10, 0);
    ctx.lineTo(-8, -6);
    ctx.lineTo(-4, 0);
    ctx.lineTo(-8, 6);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  };

  Game.prototype._drawPowerupBadges = function (ctx) {
    var p = this.player;
    // show weapon level and active pickups text
    var badges = [];
    if (p._hasLaser)   badges.push({ l: 'L', c: '#00ffaa' });
    if (p._hasMissiles) badges.push({ l: 'M', c: '#ff8800' });
    if (p.shield > 0)        badges.push({ l: 'H×' + p.shield, c: '#aaffff' });
    if (p.drones && p.drones.length > 0) badges.push({ l: 'D×' + p.drones.length, c: '#ffff00' });
    if (p._speedStacks && p._speedStacks > 0) badges.push({ l: 'S×' + p._speedStacks, c: '#ff88ff' });

    ctx.font = 'bold 12px "Courier New", monospace';
    ctx.textAlign = 'left';
    ctx.shadowBlur = 6;
    var bx = 12;
    for (var i = 0; i < badges.length; i++) {
      ctx.fillStyle = badges[i].c;
      ctx.shadowColor = badges[i].c;
      ctx.fillText('[' + badges[i].l + ']', bx, CH - 10);
      bx += ctx.measureText('[' + badges[i].l + ']').width + 6;
    }
    ctx.shadowBlur = 0;
  };

  Game.prototype._drawChargeBar = function (ctx) {
    var p = this.player;
    if (!p || p.dead || !p.charge) return;
    var charge = p.charge;
    if (charge <= 0) return;

    // draw above the player ship
    var bw = 50, bh = 6;
    var bx = (p.x - bw / 2);
    var by = p.y - 28;

    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(bx, by, bw, bh);

    var r = charge;
    var color = r < 0.5 ? '#00ff88' : r < 0.8 ? '#ffff00' : '#ff4400';
    ctx.fillStyle = color;
    ctx.shadowColor = color;
    ctx.shadowBlur = 8;
    ctx.fillRect(bx, by, bw * r, bh);

    ctx.strokeStyle = 'rgba(255,255,255,0.3)';
    ctx.lineWidth = 1;
    ctx.shadowBlur = 0;
    ctx.strokeRect(bx, by, bw, bh);
    ctx.restore();
  };

  Game.prototype._drawBossBar = function (ctx) {
    var bw = CW - 40, bh = 12;
    var bx = 20, by = CH - 28;

    // background
    ctx.fillStyle = 'rgba(0,0,0,0.7)';
    ctx.fillRect(bx - 2, by - 2, bw + 4, bh + 4);

    // damage portion
    var ratio = Math.max(0, this.boss.hp / this._bossMaxHp);
    var barColor = ratio > 0.5 ? '#ff2222' : ratio > 0.25 ? '#ff8800' : '#ffff00';
    ctx.fillStyle = barColor;
    ctx.shadowColor = barColor;
    ctx.shadowBlur = 10;
    ctx.fillRect(bx, by, bw * ratio, bh);
    ctx.shadowBlur = 0;

    // border
    ctx.strokeStyle = '#ff6666';
    ctx.lineWidth = 1;
    ctx.strokeRect(bx, by, bw, bh);

    // boss name
    var bossName = (this.levelDef && this.level === 1) ? 'DREADNOUGHT' : 'BIO-CORE';
    ctx.font = 'bold 11px "Courier New", monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ff6666';
    ctx.shadowColor = '#ff3333';
    ctx.shadowBlur = 6;
    ctx.fillText(bossName, CW / 2, by - 4);
    ctx.shadowBlur = 0;
  };

  // ─── title screen draw ────────────────────────────────────────────────────

  Game.prototype._drawTitle = function (ctx) {
    // animated starfield
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, CW, CH);

    var stars = this._titleStars;
    for (var i = 0; i < stars.length; i++) {
      var s = stars[i];
      var alpha = 0.4 + s.bright * 0.6;
      ctx.globalAlpha = alpha;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // optional: draw level 1 parallax bg if available (dim)
    // (kept minimal to not clash with text)

    // title glow effect
    var titleY = 140;
    ctx.textAlign = 'center';

    // outer glow
    ctx.font = 'bold 72px "Courier New", monospace';
    ctx.shadowBlur = 40;
    ctx.shadowColor = '#00e5ff';
    ctx.fillStyle = 'rgba(0,229,255,0.15)';
    ctx.fillText('NEBULA STRIKE', CW / 2, titleY);

    // inner glow layer
    ctx.shadowBlur = 20;
    ctx.shadowColor = '#00e5ff';
    ctx.fillStyle = 'rgba(0,229,255,0.4)';
    ctx.fillText('NEBULA STRIKE', CW / 2, titleY);

    // crisp text
    ctx.shadowBlur = 10;
    ctx.shadowColor = '#ffffff';
    ctx.fillStyle = '#e0f8ff';
    ctx.fillText('NEBULA STRIKE', CW / 2, titleY);
    ctx.shadowBlur = 0;

    // subtitle
    ctx.font = 'bold 18px "Courier New", monospace';
    ctx.fillStyle = '#8888aa';
    ctx.fillText('R-TYPE STYLE SHOOTER', CW / 2, titleY + 36);

    // divider line
    ctx.strokeStyle = 'rgba(0,229,255,0.4)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(CW / 2 - 200, titleY + 52);
    ctx.lineTo(CW / 2 + 200, titleY + 52);
    ctx.stroke();

    // powerup legend
    var legendY = titleY + 90;
    ctx.font = 'bold 13px "Courier New", monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#aaaacc';
    ctx.fillText('POWER-UPS', CW / 2, legendY);

    var puX = CW / 2 - 250;
    var puColors = { S: '#ff88ff', L: '#00ffaa', M: '#ff8800', H: '#aaffff', D: '#ffff00' };
    var puInfo = (typeof POWERUP_INFO !== 'undefined') ? POWERUP_INFO : { S:'Speed', L:'Laser', M:'Missiles', H:'Shield', D:'Drone' };
    var keys = ['S', 'L', 'M', 'H', 'D'];
    ctx.font = '12px "Courier New", monospace';
    for (var pi = 0; pi < keys.length; pi++) {
      var k = keys[pi];
      ctx.textAlign = 'left';
      ctx.fillStyle = puColors[k];
      ctx.shadowColor = puColors[k];
      ctx.shadowBlur = 8;
      ctx.fillText('[' + k + '] ' + puInfo[k], puX + pi * 100, legendY + 22);
    }
    ctx.shadowBlur = 0;

    // controls listing
    var ctrlY = legendY + 60;
    ctx.font = '13px "Courier New", monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#6688aa';
    var controls = [
      'ARROWS / WASD  —  Move',
      'Z / SPACE  —  Fire  (hold to charge)',
      'P  —  Pause     M  —  Mute'
    ];
    for (var ci = 0; ci < controls.length; ci++) {
      ctx.fillText(controls[ci], CW / 2, ctrlY + ci * 20);
    }

    // blinking press enter
    var blinkOn = (this._titleBlink % 1.2) < 0.85;
    if (blinkOn) {
      ctx.font = 'bold 22px "Courier New", monospace';
      ctx.textAlign = 'center';
      ctx.shadowColor = '#ffff44';
      ctx.shadowBlur = 14;
      ctx.fillStyle = '#ffff88';
      ctx.fillText('— PRESS ENTER —', CW / 2, ctrlY + 80);
      ctx.shadowBlur = 0;
    }
  };

  // ─── pause overlay ───────────────────────────────────────────────────────

  Game.prototype._drawPause = function (ctx) {
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(0, 0, CW, CH);

    ctx.textAlign = 'center';
    ctx.font = 'bold 48px "Courier New", monospace';
    ctx.shadowColor = '#00e5ff';
    ctx.shadowBlur = 20;
    ctx.fillStyle = '#00e5ff';
    ctx.fillText('PAUSED', CW / 2, CH / 2 - 10);

    ctx.font = '16px "Courier New", monospace';
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#aaaacc';
    ctx.fillText('PRESS P TO RESUME', CW / 2, CH / 2 + 28);
    ctx.restore();
  };

  // ─── interlude screen ────────────────────────────────────────────────────

  Game.prototype._drawInterlude = function (ctx) {
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, CW, CH);

    // some stars
    ctx.fillStyle = 'rgba(255,255,255,0.3)';
    for (var i = 0; i < 80; i++) {
      // deterministic fake starfield
      var sx = ((i * 137.508) % 1) * CW;
      var sy = ((i * 97.331)  % 1) * CH;
      ctx.fillRect(sx, sy, 1.5, 1.5);
    }

    ctx.textAlign = 'center';

    ctx.font = 'bold 40px "Courier New", monospace';
    ctx.shadowColor = '#00ff88';
    ctx.shadowBlur = 20;
    ctx.fillStyle = '#00ff88';
    ctx.fillText('LEVEL CLEAR!', CW / 2, CH / 2 - 80);

    ctx.shadowBlur = 0;
    ctx.font = '20px "Courier New", monospace';
    ctx.fillStyle = '#aaffcc';
    ctx.fillText('SCORE: ' + this._fmt(this.score), CW / 2, CH / 2 - 20);
    ctx.fillText('LEVEL 2: THE BIO-CORE', CW / 2, CH / 2 + 20);

    var blink = ((this._interludeTimer || 0) % 1.2) < 0.85;
    if (blink && this._interludeTimer > 0.5) {
      ctx.font = 'bold 18px "Courier New", monospace';
      ctx.shadowColor = '#ffff44';
      ctx.shadowBlur = 12;
      ctx.fillStyle = '#ffff88';
      ctx.fillText('— PRESS ENTER TO CONTINUE —', CW / 2, CH / 2 + 70);
      ctx.shadowBlur = 0;
    }
  };

  // ─── gameover screen ─────────────────────────────────────────────────────

  Game.prototype._drawGameover = function (ctx) {
    ctx.fillStyle = '#050008';
    ctx.fillRect(0, 0, CW, CH);

    ctx.textAlign = 'center';

    ctx.font = 'bold 64px "Courier New", monospace';
    ctx.shadowColor = '#ff2200';
    ctx.shadowBlur = 30;
    ctx.fillStyle = '#ff4444';
    ctx.fillText('GAME OVER', CW / 2, CH / 2 - 50);

    ctx.shadowBlur = 0;
    ctx.font = '22px "Courier New", monospace';
    ctx.fillStyle = '#cc8888';
    ctx.fillText('FINAL SCORE: ' + this._fmt(this.score), CW / 2, CH / 2 + 10);
    ctx.fillText('HI-SCORE: ' + this._fmt(this.hiScore), CW / 2, CH / 2 + 40);

    if (this._gameoverInputDelay <= 0) {
      ctx.font = 'bold 18px "Courier New", monospace';
      ctx.shadowColor = '#ffaaaa';
      ctx.shadowBlur = 10;
      ctx.fillStyle = '#ffbbbb';
      ctx.fillText('PRESS ENTER TO RETRY', CW / 2, CH / 2 + 90);
      ctx.shadowBlur = 0;
    }
  };

  // ─── victory screen ───────────────────────────────────────────────────────

  Game.prototype._drawVictory = function (ctx) {
    ctx.fillStyle = '#000510';
    ctx.fillRect(0, 0, CW, CH);

    // shimmer stars
    for (var i = 0; i < 100; i++) {
      var sx = ((i * 211.3) % 1) * CW;
      var sy = ((i * 137.1) % 1) * CH;
      ctx.fillStyle = 'rgba(255,255,255,' + (0.2 + (i % 5) * 0.1) + ')';
      ctx.fillRect(sx, sy, 2, 2);
    }

    ctx.textAlign = 'center';

    ctx.font = 'bold 56px "Courier New", monospace';
    ctx.shadowColor = '#ffdd00';
    ctx.shadowBlur = 30;
    ctx.fillStyle = '#ffee44';
    ctx.fillText('VICTORY!', CW / 2, CH / 2 - 80);

    ctx.shadowBlur = 0;
    ctx.font = '18px "Courier New", monospace';
    ctx.fillStyle = '#aaffaa';
    ctx.fillText('THE BIO-CORE HAS BEEN DESTROYED', CW / 2, CH / 2 - 30);

    ctx.font = '22px "Courier New", monospace';
    ctx.fillStyle = '#ffff88';
    ctx.fillText('FINAL SCORE: ' + this._fmt(this.score), CW / 2, CH / 2 + 20);
    ctx.fillStyle = '#aaaaff';
    ctx.fillText('HI-SCORE: ' + this._fmt(this.hiScore), CW / 2, CH / 2 + 50);

    if (this._victoryInputDelay <= 0) {
      ctx.font = 'bold 18px "Courier New", monospace';
      ctx.shadowColor = '#ffff88';
      ctx.shadowBlur = 12;
      ctx.fillStyle = '#ffff88';
      ctx.fillText('PRESS ENTER TO PLAY AGAIN', CW / 2, CH / 2 + 100);
      ctx.shadowBlur = 0;
    }
  };

  window.Game = Game;

}(window));
