# NEBULA STRIKE — R-Type-style side-scrolling shooter

Zero-dependency HTML5 canvas game. Plain `<script>` tags (NO ES modules — must run from file://).
Every file attaches its exports to `window`. Canvas is 960x540, id `game`, 2D context.
All sprite art is procedurally drawn to offscreen canvases at boot (no image files).
All audio is synthesized with Web Audio (no audio files).

## Files & load order (index.html loads in exactly this order)

1. `js/assets.js`   → `window.Assets`
2. `js/audio.js`    → `window.AudioSys`
3. `js/effects.js`  → `window.Effects`
4. `js/player.js`   → `window.Player`, `window.PowerUp`, `window.POWERUP_TYPES`, `window.POWERUP_INFO`
5. `js/enemies.js`  → `window.Enemies`
6. `js/levels.js`   → `window.LEVELS`
7. `js/engine.js`   → `window.Game`
8. `js/main.js`     → boots everything

## Shared conventions

- World units = canvas pixels. `x, y` is the entity CENTER. `w, h` are hitbox size.
- `dt` is seconds (float, ~0.016).
- Entity protocol (enemies, bullets, powerups all follow it):
  `{ x, y, w, h, dead:boolean, update(dt, game), draw(ctx, game) }`
  Enemies additionally have `{ hp, score, drop }` (`drop` is a powerup letter or null).
- Bullets: `{ x, y, w, h, dmg, dead, update(dt, game), draw(ctx, game) }`.
- The engine removes anything with `dead === true` after each update pass.
- Off-screen rule: entities that move past `x < -100` or `x > 1100` should set `dead = true`
  themselves in update() (except bosses and the player).

## The `game` object (created by engine, passed to all update calls)

```js
game = {
  state,            // 'title' | 'playing' | 'interlude' | 'gameover' | 'victory'
  time,             // seconds since current level started
  level,            // 1 or 2
  levelDef,         // LEVELS[game.level]
  score,            // integer
  player,           // Player instance (may be respawning; check player.dead)
  enemies: [], playerBullets: [], enemyBullets: [], powerups: [],
  boss,             // current boss entity or null
  // --- methods (implemented by engine) ---
  spawnEnemy(e),            // push entity into enemies
  addPlayerBullet(b), addEnemyBullet(b),
  spawnPowerup(letter, x, y),  // creates a PowerUp drifting left
  addScore(n),
  shake(amount),            // screen shake, amount ~ 4..20 px
}
```

## Assets API (js/assets.js)

```js
Assets.init()                  // synchronous; builds all sprites & backgrounds
Assets.sprites[name]           // -> { frames: [canvas, ...], fps }  (fps used by animated draws)
Assets.draw(ctx, name, x, y, t, opts)  // helper: draws frame floor(t*fps)%frames.length centered
                               // at x,y. opts: {rot, scale, alpha} all optional.
Assets.backgrounds[1], Assets.backgrounds[2]
                               // -> array of parallax layers, far to near:
                               //    [{ canvas, speed }]  canvas is 960x540 and tiles
                               //    horizontally seamlessly; speed = px/s scroll rate.
```

Required sprite names (each `{frames:[...], fps}`; single-frame sprites use 1 frame):
- `player` (4+ frames: engine flame animates), `playerBank` is NOT needed
- `playerBullet`, `playerLaser`, `playerMissile`, `chargeBeam` (big horizontal beam shot, 3+ frames)
- `chargeGlow` (charge-up glow at ship nose, 4+ frames)
- `drone` (animated), `waver`, `turret`, `zigzag`, `shooter`, `kamikaze` — six distinct enemy looks
- `boss1` (big, >=160px wide, 2+ frames), `boss2` (different silhouette, 2+ frames)
- `enemyBullet` (2+ frames, glowing orb)
- `explosion` (6+ frames), `explosionBig` (8+ frames)
- `powerup_S`, `powerup_L`, `powerup_M`, `powerup_H`, `powerup_D` (spinning capsule look, letter visible)
- `drone_option` (the player's little orbiting helper pod)

Style: vibrant neon-on-dark sci-fi. Player ship blue/white, enemies red/orange/purple,
level 1 background = deep-space nebula + starfields + distant planets;
level 2 background = alien cavern/bio-mechanical corridor (different palette, e.g. green/teal).
Use gradients, glows (shadowBlur), and crisp silhouettes. Make it genuinely good-looking.

## Audio API (js/audio.js)

```js
AudioSys.init()        // create AudioContext; safe to call repeatedly; call on first user gesture
AudioSys.playMusic(name)  // 'title' | 'level1' | 'level2' | 'boss' | 'victory' — loops; switching stops previous
AudioSys.stopMusic()
AudioSys.sfx(name)     // 'shoot','laser','missile','charge','beam','explode','bigExplode',
                       // 'hit','powerup','playerDeath','uiSelect'
AudioSys.toggleMute()  // returns new muted state
AudioSys.muted
```

Music: procedural step-sequencer (Web Audio oscillators + noise), distinct memorable loops:
title = moody arpeggio; level1 = driving synthwave ~128bpm with bassline, lead melody, drums;
level2 = darker/faster; boss = tense; victory = triumphant fanfare. Layered (bass+lead+drums+pads).
All scheduling via lookahead timer so it survives tab jank. No external files.

## Effects API (js/effects.js)

```js
Effects.reset()
Effects.update(dt)
Effects.draw(ctx)                 // additive particles, drawn above entities
Effects.explosion(x, y, scale)    // scale 1 = small enemy, 3+ = boss; uses Assets explosion frames + sparks
Effects.sparks(x, y, n, color)
Effects.trail(x, y, color)        // small engine-trail puff
Effects.floatText(x, y, str, color) // rising score text
```

## Player API (js/player.js)

```js
POWERUP_TYPES = ['S','L','M','H','D']
POWERUP_INFO = { S:'Speed', L:'Laser', M:'Missiles', H:'Shield', D:'Drone' }
new Player(game)
player.update(dt, game, input)   // input: {up,down,left,right,fire,justFire} booleans
player.draw(ctx, game)
player.hit(game)                 // called by engine on collision; respects shield; handles death+respawn
player.applyPowerup(letter, game)
player.lives, player.charge (0..1), player.dead, player.respawnTimer, player.invuln (s)
player.powerLevel                // weapon tier 1..3 (extra L/M pickups upgrade)
player.shield                    // 0..3 hits absorbed
player.drones                    // array of option pods (orbit player, mirror fire)
```

Behavior: 8-way movement (speed up with S pickups, cap 3), tap fire = normal shots
(L upgrades to piercing laser tier, M adds homing missiles), HOLD fire >= 0.4s then release =
charge beam (R-Type signature; bigger/longer beam the fuller the charge; show chargeGlow + HUD bar).
Death: explosion, lose one powerup tier, 2s respawn at left with 2s invuln blink. Start 3 lives.

## Enemies API (js/enemies.js)

```js
Enemies.create(type, x, y, opts) // -> entity; opts may include {drop:'S', hp, speed, amp, phase, delay}
```

Types & movement personalities:
- `drone`: flies left in sine wave, comes in chains
- `waver`: big slow sine amplitude, fires aimed shots occasionally
- `turret`: crawls along top or bottom edge (opts.edge='top'|'bottom'), fires aimed 3-shot bursts
- `zigzag`: fast diagonal bounces between top/bottom
- `shooter`: advances, stops at x~700, fires spread volleys, then leaves
- `kamikaze`: locks onto player y and accelerates
- `boss1` ("Dreadnought"): hp ~600, sits right side, sine drift, phases: spread fan / aimed
  bursts / summons drones. Flashes white when hit (draw tint), big multi-explosion death.
- `boss2` ("Bio-Core", hp ~900): two phases — armored (spawns kamikazes, ring bursts) then
  enraged under 40% hp (faster, spiral barrage). Distinct look from boss1.

Enemies fire via `game.addEnemyBullet(...)`. Aimed shots target `game.player`. Don't fire while
`game.player.dead`. Use `AudioSys.sfx` sparingly (bosses only) — engine handles common sounds.

## Levels API (js/levels.js)

```js
LEVELS[1] = {
  name: 'Nebula Approach', music: 'level1', bossMusic: 'boss',
  events: [ /* sorted by t (seconds) */
    { t: 2,  spawn: 'drone', x: 1000, y: 200, opts: {...} },
    { t: 30, text: 'WARNING: DREADNOUGHT APPROACHING' },
    { t: 32, boss: 'boss1' },
  ],
}
LEVELS[2] = { name: 'The Bio-Core', music: 'level2', ... }
```

Engine consumes events when `game.time >= t`. Level ends when its boss dies.
Each level: ~75-100s of scripted waves before the boss, escalating difficulty, fair powerup
drops (~6-8 per level via `opts.drop`), chains/formations (spawn 5 drones with staggered t),
variety every ~8s. Level 2 noticeably harder, introduces combos of types.

## Engine (js/engine.js) + main (js/main.js)

- `new Game(canvas)`, `game.start()`. Fixed-ish timestep via rAF, dt clamped to 0.05.
- Input: arrows/WASD = move, Z or Space = fire (hold to charge), P = pause, M = mute,
  Enter = start/confirm. Track `justFire` edge.
- States: title (logo, "PRESS ENTER", powerup legend, controls), playing,
  interlude (LEVEL CLEAR stats → next level), gameover (Enter restarts), victory (score + Enter restarts).
- Collisions (AABB center-based): playerBullets×enemies, enemyBullets×player, enemies×player
  (ram), player×powerups. On enemy death: `Effects.explosion`, `AudioSys.sfx('explode')`,
  `game.addScore(e.score)`, `Effects.floatText`, spawn `e.drop` powerup if set.
- Engine plays sfx for: player shoot/laser/beam/charge (signaled via player flags
  `player.justFired:'shoot'|'laser'|'missile'|'beam'|null` and `player.charging`), hits, powerup pickup.
- HUD: top bar — score, hi-score (localStorage `nebulaHi`), lives as ship icons, active
  powerup letters, charge bar above ship or bottom-left. Boss health bar when boss active.
- Background: draw parallax layers (wrap by scroll), then entities, then Effects, then HUD.
- Screen shake applied via ctx.translate during world draw.
- index.html: dark page, centered canvas with neon glow border, title "NEBULA STRIKE",
  Also include an error overlay: `window.onerror` appends messages into a fixed-position
  red `<pre id="errlog">` so failures are visible on screenshots.
- main.js: `Assets.init()`, wire input listeners (AudioSys.init() on first keydown/click),
  `new Game(...).start()`.
