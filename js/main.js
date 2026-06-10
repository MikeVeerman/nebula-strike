/* main.js — boots the game
   1. Assets.init() (synchronous)
   2. Wire input listeners (AudioSys.init() on first keydown/click)
   3. new Game(canvas).start()
*/
(function (window) {
  'use strict';

  // ─── wait for DOM ─────────────────────────────────────────────────────────
  function boot() {
    // 1. Build all sprites & backgrounds
    Assets.init();

    var canvas = document.getElementById('game');
    var game   = new Game(canvas);
    window._game = game; // handy for debugging

    // ─── input wiring ─────────────────────────────────────────────────────
    var inp = game.input;
    // First user gesture → init audio context
    var audioInited = false;
    function initAudio() {
      if (!audioInited) {
        audioInited = true;
        AudioSys.init();
        // signal engine that audio is ready so title music can start
        AudioSys._ready = true;
      }
    }

    // Key map
    var KEY_UP    = { ArrowUp: 1, w: 1, W: 1 };
    var KEY_DOWN  = { ArrowDown: 1, s: 1, S: 1 };
    var KEY_LEFT  = { ArrowLeft: 1, a: 1, A: 1 };
    var KEY_RIGHT = { ArrowRight: 1, d: 1, D: 1 };
    var KEY_FIRE  = { z: 1, Z: 1, ' ': 1 };
    var KEY_ENTER = { Enter: 1 };
    var KEY_PAUSE = { p: 1, P: 1 };
    var KEY_MUTE  = { m: 1, M: 1 };

    document.addEventListener('keydown', function (e) {
      initAudio();

      if (KEY_UP[e.key])    inp.up    = true;
      if (KEY_DOWN[e.key])  inp.down  = true;
      if (KEY_LEFT[e.key])  inp.left  = true;
      if (KEY_RIGHT[e.key]) inp.right = true;
      if (KEY_FIRE[e.key])  inp.fire  = true;
      if (KEY_ENTER[e.key]) inp._rawEnter = true;
      if (KEY_PAUSE[e.key]) inp._rawPause = true;
      if (KEY_MUTE[e.key])  inp._rawMute  = true;

      // prevent space from scrolling page
      if (e.key === ' ') e.preventDefault();
      // prevent arrow keys from scrolling page
      if (e.key.startsWith('Arrow')) e.preventDefault();
    });

    document.addEventListener('keyup', function (e) {
      if (KEY_UP[e.key])    inp.up    = false;
      if (KEY_DOWN[e.key])  inp.down  = false;
      if (KEY_LEFT[e.key])  inp.left  = false;
      if (KEY_RIGHT[e.key]) inp.right = false;
      if (KEY_FIRE[e.key])  inp.fire  = false;
      if (KEY_ENTER[e.key]) inp._rawEnter = false;
      if (KEY_PAUSE[e.key]) inp._rawPause = false;
      if (KEY_MUTE[e.key])  inp._rawMute  = false;
    });

    // touch / click → init audio
    canvas.addEventListener('click',      initAudio, { passive: true });
    canvas.addEventListener('touchstart', initAudio, { passive: true });

    // Prevent context menu on canvas
    canvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });

    // 3. Start the game loop
    game.start();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }

}(window));
