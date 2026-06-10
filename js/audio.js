/* audio.js — AudioSys: Web Audio step-sequencer + SFX for Nebula Strike
 * Attaches to window.AudioSys. No ES modules. No external files.
 * All music synthesized; all SFX synthesized.
 */

(function () {
  'use strict';

  // ─── Utilities ────────────────────────────────────────────────────────────────

  const NOTE_FREQ = (function () {
    // Build a note->Hz map for octaves 1-8.
    // Middle C (C4) = 261.63 Hz, A4 = 440 Hz.
    const notes = ['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];
    const map = {};
    for (let oct = 1; oct <= 8; oct++) {
      notes.forEach((n, i) => {
        // A4 = MIDI 69 = 440 Hz. MIDI = (oct+1)*12 + i  (C1 = MIDI 24).
        const midi = (oct + 1) * 12 + i;
        map[n + oct] = 440 * Math.pow(2, (midi - 69) / 12);
      });
    }
    return map;
  })();

  function note(n) { return NOTE_FREQ[n] || 440; }

  // ─── Core audio graph state ────────────────────────────────────────────────

  let ctx = null;
  let masterGain = null;
  let musicGain = null;
  let sfxGain = null;
  let compressor = null;
  let _muted = false;

  // Cap simultaneous active SFX nodes to avoid runaway polyphony.
  const MAX_SFX = 24;
  let activeSfxCount = 0;

  // ─── Music sequencer state ─────────────────────────────────────────────────

  let currentTrackName = null;
  let schedulerTimer = null;
  let nextNoteTime = 0;
  const SCHEDULE_AHEAD = 0.12; // seconds
  const TICK_INTERVAL = 25;    // ms

  // Active music oscillators/nodes (for clean stop).
  let musicNodes = [];

  // ─── init ─────────────────────────────────────────────────────────────────

  function init() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return;
    }
    ctx = new (window.AudioContext || window.webkitAudioContext)();

    // Master chain: master gain → compressor → destination
    masterGain = ctx.createGain();
    masterGain.gain.value = _muted ? 0 : 1;

    compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -18;
    compressor.knee.value = 6;
    compressor.ratio.value = 4;
    compressor.attack.value = 0.003;
    compressor.release.value = 0.15;

    masterGain.connect(compressor);
    compressor.connect(ctx.destination);

    musicGain = ctx.createGain();
    musicGain.gain.value = 0.5;
    musicGain.connect(masterGain);

    sfxGain = ctx.createGain();
    sfxGain.gain.value = 0.7;
    sfxGain.connect(masterGain);
  }

  // ─── Low-level node helpers ────────────────────────────────────────────────

  function makeOsc(type, freq, startTime, stopTime, gainVal, dest, detune) {
    if (!ctx) return null;
    const g = ctx.createGain();
    g.gain.value = gainVal;
    g.connect(dest);
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = freq;
    if (detune) o.detune.value = detune;
    o.connect(g);
    o.start(startTime);
    o.stop(stopTime);
    return { osc: o, gain: g };
  }

  function makeLPF(freq, q) {
    if (!ctx) return null;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = freq;
    f.Q.value = q || 1;
    return f;
  }

  /** Create a white-noise buffer source (1 second, mono). */
  function makeNoise(startTime, stopTime, gainVal, dest, filterFreq, filterQ) {
    if (!ctx) return null;
    const bufLen = ctx.sampleRate;
    const buf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < bufLen; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;

    const chain = [];

    let node = src;
    if (filterFreq) {
      const f = makeLPF(filterFreq, filterQ || 1);
      node.connect(f);
      chain.push(f);
      node = f;
    }
    const g = ctx.createGain();
    g.gain.value = gainVal;
    node.connect(g);
    g.connect(dest);
    src.start(startTime);
    src.stop(stopTime);
    return { src, gain: g };
  }

  /** Envelope helper: quick attack + exponential decay on a gain node. */
  function adsr(gainNode, startTime, attack, decay, sustain, release, stopTime) {
    const g = gainNode.gain;
    g.cancelScheduledValues(startTime);
    g.setValueAtTime(0.0001, startTime);
    g.linearRampToValueAtTime(1, startTime + attack);
    g.exponentialRampToValueAtTime(Math.max(sustain, 0.0001), startTime + attack + decay);
    g.setValueAtTime(Math.max(sustain, 0.0001), stopTime - release);
    g.exponentialRampToValueAtTime(0.0001, stopTime);
  }

  // ─── Drum voices ──────────────────────────────────────────────────────────

  /** Kick: sine with fast pitch drop + short noise click. */
  function playKick(t, dest, vol) {
    if (!ctx) return;
    vol = vol || 0.9;
    // Sine body
    const kickGain = ctx.createGain();
    kickGain.connect(dest);
    kickGain.gain.setValueAtTime(vol, t);
    kickGain.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
    const kick = ctx.createOscillator();
    kick.frequency.setValueAtTime(160, t);
    kick.frequency.exponentialRampToValueAtTime(40, t + 0.12);
    kick.connect(kickGain);
    kick.start(t);
    kick.stop(t + 0.35);
    musicNodes.push(kick, kickGain);
    // Click noise
    makeNoiseBurst(t, t + 0.04, 0.3, dest, 3000, 0.5);
  }

  /** Snare: noise burst + mid-range tone. */
  function playSnare(t, dest, vol) {
    if (!ctx) return;
    vol = vol || 0.6;
    makeNoiseBurst(t, t + 0.18, vol, dest, 4000, 0.8);
    const toneG = ctx.createGain();
    toneG.gain.setValueAtTime(vol * 0.4, t);
    toneG.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
    toneG.connect(dest);
    const toneO = ctx.createOscillator();
    toneO.type = 'triangle';
    toneO.frequency.setValueAtTime(220, t);
    toneO.frequency.exponentialRampToValueAtTime(160, t + 0.08);
    toneO.connect(toneG);
    toneO.start(t);
    toneO.stop(t + 0.12);
    musicNodes.push(toneO, toneG);
  }

  /** Hi-hat: high-passed noise with very short envelope. */
  function playHihat(t, dest, open, vol) {
    if (!ctx) return;
    vol = vol || 0.25;
    const dur = open ? 0.18 : 0.04;
    makeNoiseBurst(t, t + dur, vol, dest, 9000, 0.5);
  }

  /** Tom: like kick but higher frequency. */
  function playTom(t, dest, freq, vol) {
    if (!ctx) return;
    vol = vol || 0.6;
    freq = freq || 120;
    const g = ctx.createGain();
    g.connect(dest);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
    const o = ctx.createOscillator();
    o.frequency.setValueAtTime(freq, t);
    o.frequency.exponentialRampToValueAtTime(freq * 0.4, t + 0.15);
    o.connect(g);
    o.start(t);
    o.stop(t + 0.25);
    musicNodes.push(o, g);
  }

  function makeNoiseBurst(startT, stopT, vol, dest, filterFreq, filterQ) {
    if (!ctx) return;
    const bufLen = Math.ceil(ctx.sampleRate * (stopT - startT)) + 1;
    const buf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < bufLen; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buf;

    const lpf = ctx.createBiquadFilter();
    lpf.type = 'highpass';
    lpf.frequency.value = filterFreq || 2000;
    lpf.Q.value = filterQ || 1;

    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, startT);
    g.gain.exponentialRampToValueAtTime(0.0001, stopT);

    src.connect(lpf);
    lpf.connect(g);
    g.connect(dest);
    src.start(startT);
    src.stop(stopT);
    musicNodes.push(src, g);
  }

  // ─── Note player for sequencer ────────────────────────────────────────────

  /**
   * Play a pitched note on a synth voice.
   * @param {string} type   oscillator type
   * @param {number} freq   Hz
   * @param {number} t      audioContext time to start
   * @param {number} len    duration in seconds
   * @param {number} vol    0..1
   * @param {AudioNode} dest
   * @param {Object} opts   { detune, filterFreq, filterQ, attack, decay, sustain, release }
   */
  function playNote(type, freq, t, len, vol, dest, opts) {
    if (!ctx) return;
    opts = opts || {};
    const attack  = opts.attack  || 0.01;
    const decay   = opts.decay   || 0.08;
    const sustain = opts.sustain || 0.6;
    const release = opts.release || 0.06;
    const stop    = t + len + release;

    const g = ctx.createGain();
    g.connect(dest);
    adsr(g, t, attack, decay, sustain, release, stop);

    let node = g;
    if (opts.filterFreq) {
      const lpf = makeLPF(opts.filterFreq, opts.filterQ || 1);
      lpf.connect(g);
      node = lpf;
    }

    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = freq;
    if (opts.detune) osc.detune.value = opts.detune;
    osc.connect(node);
    osc.start(t);
    osc.stop(stop);
    musicNodes.push(osc, g);
  }

  // ─── Track definitions ────────────────────────────────────────────────────
  // Each track is an object: { bpm, steps, stepData, schedule(stepIndex, beatTime) }
  // The sequencer calls schedule() for each upcoming step.

  const TRACKS = {};

  // ─── title: slow moody minor arpeggio + warm pad, ~90 bpm ─────────────────
  // Am pentatonic arpeggio in 3/4 feel over 16 steps at quarter notes.
  // Pad stabs on beat 1 and 3 of each bar.
  (function () {
    const BPM = 90;
    const STEPS = 16; // 16 quarter-note steps = 4 bars of 4/4
    const spb = 60 / BPM; // seconds per beat (quarter note)

    // Arpeggio notes: Am pentatonic spread across 2 octaves for moody feeling
    //   A3 C4 E4 G4 A4 G4 E4 C4   A3 E3 A3 C4   E4 G4 A4 rest
    const ARP = [
      note('A3'), note('C4'), note('E4'), note('G4'),
      note('A4'), note('G4'), note('E4'), note('C4'),
      note('A3'), note('E3'), note('A3'), note('C4'),
      note('E4'), note('G4'), note('A4'), 0
    ];
    // Pad chords: Am  /  G  /  F  /  Am
    const PADS = [
      [note('A2'), note('E3'), note('A3'), note('C4')],
      [note('G2'), note('D3'), note('G3'), note('B3')],
      [note('F2'), note('C3'), note('F3'), note('A3')],
      [note('A2'), note('E3'), note('A3'), note('C4')],
    ];

    TRACKS['title'] = {
      bpm: BPM, steps: STEPS, spb,
      schedule(step, t) {
        // Arpeggio
        const f = ARP[step];
        if (f > 0) {
          playNote('square', f, t, spb * 0.7, 0.18, musicGain, {
            filterFreq: 900, filterQ: 1.5,
            attack: 0.02, decay: 0.12, sustain: 0.4, release: 0.1
          });
        }

        // Pad: one chord every 4 steps
        if (step % 4 === 0) {
          const chord = PADS[Math.floor(step / 4) % PADS.length];
          chord.forEach(freq => {
            playNote('sawtooth', freq, t, spb * 3.6, 0.07, musicGain, {
              filterFreq: 600, filterQ: 0.7,
              attack: 0.18, decay: 0.3, sustain: 0.6, release: 0.4,
              detune: -4
            });
            playNote('sawtooth', freq, t, spb * 3.6, 0.05, musicGain, {
              filterFreq: 600, filterQ: 0.7,
              attack: 0.18, decay: 0.3, sustain: 0.6, release: 0.4,
              detune: 4
            });
          });
        }

        // Sub-bass root every 8 steps
        if (step % 8 === 0) {
          playNote('sine', note('A1'), t, spb * 7.5, 0.25, musicGain, {
            attack: 0.05, decay: 0.2, sustain: 0.7, release: 0.2
          });
        }
      }
    };
  })();

  // ─── level1: driving synthwave ~128 bpm ───────────────────────────────────
  // 16-step pattern (= 1 bar of 16th notes). Loop = 8 bars.
  // Kick on beats 1,3 (steps 0,8 of 16ths). Snare on 2,4 (steps 4,12).
  // Hi-hat on every 16th. Bass octave-pumping with kick. Lead 8-bar melody.
  (function () {
    const BPM = 128;
    const STEPS = 64; // 4 bars of 16 steps
    const sps = 60 / BPM / 4; // seconds per 16th note

    // Bass line: F#2 based, pumps with kick
    // Pattern across 64 steps (4 bars). Written as step->freq (0=rest)
    const BASS_PATTERN = (() => {
      const p = new Array(64).fill(0);
      // Bar 1: F#2 quarter pump
      [0,1,4,5,8,9,12,13,16,17,20,21,24,25,28,29,
       32,33,36,37,40,41,44,45,48,49,52,53,56,57,60,61].forEach(s => {
        // alternate between root and fifth
        if (s % 8 < 2) p[s] = note('F#2');
        else if (s % 8 < 6) p[s] = note('C#3');
        else p[s] = note('F#2');
      });
      // accent beat steps
      p[0] = note('F#2'); p[8] = note('F#2');
      p[16] = note('A2'); p[24] = note('C#3');
      p[32] = note('F#2'); p[40] = note('E2');
      p[48] = note('D2'); p[56] = note('A2');
      return p;
    })();

    // Lead melody: memorable 8-bar phrase in F# minor
    // Steps 0-127 (but we use mod 64, 2-bar melody that loops)
    // Written as {step, freq, len} tuples (len in 16th-note units)
    const LEAD_NOTES = [
      // Bar 1
      {s:0,  f:note('F#4'), l:2},
      {s:2,  f:note('A4'),  l:2},
      {s:4,  f:note('C#5'), l:4},
      {s:8,  f:note('B4'),  l:2},
      {s:10, f:note('A4'),  l:2},
      {s:12, f:note('F#4'), l:4},
      // Bar 2
      {s:16, f:note('E4'),  l:2},
      {s:18, f:note('F#4'), l:2},
      {s:20, f:note('G#4'), l:4},
      {s:24, f:note('A4'),  l:4},
      {s:28, f:note('F#4'), l:4},
      // Bar 3 — climb
      {s:32, f:note('F#4'), l:1},
      {s:33, f:note('G#4'), l:1},
      {s:34, f:note('A4'),  l:2},
      {s:36, f:note('C#5'), l:2},
      {s:38, f:note('E5'),  l:2},
      {s:40, f:note('D5'),  l:3},
      {s:43, f:note('C#5'), l:1},
      {s:44, f:note('B4'),  l:4},
      // Bar 4 — resolve
      {s:48, f:note('A4'),  l:2},
      {s:50, f:note('G#4'), l:2},
      {s:52, f:note('F#4'), l:6},
      {s:58, f:note('E4'),  l:2},
      {s:60, f:note('C#4'), l:4},
    ];

    // Build a quick lookup: step -> note event
    const leadByStep = {};
    LEAD_NOTES.forEach(ev => { leadByStep[ev.s] = ev; });

    TRACKS['level1'] = {
      bpm: BPM, steps: STEPS, sps,
      schedule(step, t) {
        const s16 = step % 16; // position within bar

        // Drums
        if (s16 === 0 || s16 === 8) playKick(t, musicGain, 0.85);
        if (s16 === 4 || s16 === 12) playSnare(t, musicGain, 0.6);
        playHihat(t, musicGain, false, 0.18);
        if (s16 === 2 || s16 === 6 || s16 === 10 || s16 === 14)
          playHihat(t, musicGain, false, 0.08); // ghost hats

        // Bass
        const bf = BASS_PATTERN[step];
        if (bf > 0) {
          playNote('sawtooth', bf, t, sps * 1.6, 0.3, musicGain, {
            filterFreq: 500, filterQ: 2,
            attack: 0.005, decay: 0.05, sustain: 0.5, release: 0.04
          });
          // Sub
          playNote('sine', bf * 0.5, t, sps * 1.8, 0.25, musicGain, {
            attack: 0.005, decay: 0.1, sustain: 0.6, release: 0.05
          });
        }

        // Lead melody (saw with slight detune)
        const ev = leadByStep[step];
        if (ev) {
          const dur = ev.l * sps;
          playNote('sawtooth', ev.f, t, dur * 0.88, 0.22, musicGain, {
            filterFreq: 3500, filterQ: 1.2,
            attack: 0.01, decay: 0.05, sustain: 0.8, release: 0.04,
            detune: 8
          });
          playNote('sawtooth', ev.f, t, dur * 0.88, 0.12, musicGain, {
            filterFreq: 3500, filterQ: 1.2,
            attack: 0.01, decay: 0.05, sustain: 0.8, release: 0.04,
            detune: -8
          });
        }

        // Pad stabs: every 16 steps (each bar), chord on beat 1 and 3
        if (s16 === 0 || s16 === 8) {
          // F#m chord voicings
          const chords = [
            [note('F#3'), note('A3'), note('C#4')],
            [note('E3'),  note('G#3'), note('B3')],
            [note('D3'),  note('F#3'), note('A3')],
            [note('A3'),  note('C#4'), note('E4')],
          ];
          const ci = (Math.floor(step / 8) % chords.length);
          chords[ci].forEach(f => {
            playNote('sawtooth', f, t, sps * 7, 0.05, musicGain, {
              filterFreq: 800, filterQ: 0.8,
              attack: 0.05, decay: 0.3, sustain: 0.4, release: 0.3
            });
          });
        }
      }
    };
  })();

  // ─── level2: darker ~140 bpm, phrygian flavor ─────────────────────────────
  (function () {
    const BPM = 140;
    const STEPS = 64;
    const sps = 60 / BPM / 4;

    // E Phrygian: E F G A B C D
    // Dark, tension-filled bass line
    const BASS_NOTES = [
      note('E2'), 0, note('E2'), 0,
      note('F2'), 0, note('E2'), note('D2'),
      note('E2'), 0, note('G2'), 0,
      note('F2'), 0, note('E2'), 0,
      // bar 2
      note('C2'), 0, note('D2'), 0,
      note('E2'), 0, note('C2'), note('B1'),
      note('E2'), 0, note('E2'), note('F2'),
      note('G2'), 0, note('F2'), 0,
      // bar 3
      note('E2'), 0, note('E2'), 0,
      note('D2'), note('E2'), note('F2'), 0,
      note('G2'), 0, note('A2'), 0,
      note('G2'), 0, note('F2'), note('E2'),
      // bar 4
      note('C2'), 0, note('B1'), 0,
      note('C2'), 0, note('D2'), 0,
      note('E2'), 0, note('E2'), 0,
      note('F2'), note('G2'), note('E2'), 0,
    ];

    // Lead: aggressive phrygian melody
    const LEAD = [
      {s:0,  f:note('E5'), l:2},
      {s:2,  f:note('F5'), l:1},
      {s:3,  f:note('E5'), l:1},
      {s:4,  f:note('D5'), l:2},
      {s:6,  f:note('C5'), l:2},
      {s:8,  f:note('B4'), l:3},
      {s:12, f:note('G4'), l:2},
      {s:14, f:note('A4'), l:2},
      // bar 2
      {s:16, f:note('E5'), l:1},
      {s:17, f:note('F5'), l:1},
      {s:18, f:note('G5'), l:2},
      {s:20, f:note('F5'), l:2},
      {s:22, f:note('E5'), l:2},
      {s:24, f:note('D5'), l:4},
      {s:28, f:note('C5'), l:2},
      {s:30, f:note('B4'), l:2},
      // bar 3 — aggression
      {s:32, f:note('E5'), l:1},
      {s:33, f:note('D5'), l:1},
      {s:34, f:note('C5'), l:1},
      {s:35, f:note('B4'), l:1},
      {s:36, f:note('A4'), l:2},
      {s:38, f:note('G4'), l:2},
      {s:40, f:note('F4'), l:2},
      {s:42, f:note('E4'), l:4},
      {s:46, f:note('B4'), l:2},
      // bar 4 — resolution to E
      {s:48, f:note('C5'), l:2},
      {s:50, f:note('B4'), l:2},
      {s:52, f:note('G4'), l:3},
      {s:55, f:note('F4'), l:1},
      {s:56, f:note('E4'), l:8},
    ];
    const leadByStep = {};
    LEAD.forEach(ev => { leadByStep[ev.s] = ev; });

    TRACKS['level2'] = {
      bpm: BPM, steps: STEPS, sps,
      schedule(step, t) {
        const s16 = step % 16;

        // Heavier drums
        if (s16 === 0 || s16 === 8 || s16 === 10) playKick(t, musicGain, 0.9);
        if (s16 === 4 || s16 === 12) playSnare(t, musicGain, 0.7);
        if (s16 === 6 || s16 === 14) playSnare(t, musicGain, 0.35); // ghost
        playHihat(t, musicGain, false, 0.2);

        // Aggressive bass (distorted feel via high gain + lpf)
        const bf = BASS_NOTES[step];
        if (bf > 0) {
          playNote('sawtooth', bf, t, sps * 1.4, 0.4, musicGain, {
            filterFreq: 600, filterQ: 3,
            attack: 0.003, decay: 0.04, sustain: 0.55, release: 0.03
          });
          playNote('square', bf * 0.5, t, sps * 1.6, 0.2, musicGain, {
            filterFreq: 300, filterQ: 1,
            attack: 0.003, decay: 0.08, sustain: 0.6, release: 0.04
          });
        }

        // Dissonant pad stabs (Fm chord with added b2)
        if (s16 === 0 || s16 === 8) {
          const chords = [
            [note('E3'), note('G3'),  note('B3'),  note('F3')],   // E phrygian cluster
            [note('F3'), note('A3'),  note('C4')],
            [note('C3'), note('E3'),  note('G3')],
            [note('D3'), note('F3'),  note('A3'),  note('C4')],
          ];
          const ci = Math.floor(step / 8) % chords.length;
          chords[ci].forEach(f => {
            playNote('sawtooth', f, t, sps * 6, 0.06, musicGain, {
              filterFreq: 700, filterQ: 1,
              attack: 0.08, decay: 0.4, sustain: 0.3, release: 0.3
            });
          });
        }

        // Lead
        const ev = leadByStep[step];
        if (ev) {
          const dur = ev.l * sps;
          playNote('square', ev.f, t, dur * 0.85, 0.2, musicGain, {
            filterFreq: 4000, filterQ: 1.5,
            attack: 0.005, decay: 0.06, sustain: 0.75, release: 0.04
          });
          playNote('sawtooth', ev.f * 0.5, t, dur * 0.85, 0.1, musicGain, {
            filterFreq: 1200, filterQ: 1,
            attack: 0.005, decay: 0.06, sustain: 0.6, release: 0.04,
            detune: 12
          });
        }
      }
    };
  })();

  // ─── boss: tense ~150 bpm, driving toms + dissonant stabs ─────────────────
  (function () {
    const BPM = 150;
    const STEPS = 32; // 2 bars of 16ths
    const sps = 60 / BPM / 4;

    // Stab melody: short aggressive tritone-heavy pattern
    const STABS = [
      {s:0,  f:note('C5'),  l:1},
      {s:1,  f:note('F#4'), l:1},
      {s:4,  f:note('D5'),  l:1},
      {s:5,  f:note('G#4'), l:1},
      {s:8,  f:note('E5'),  l:2},
      {s:12, f:note('C5'),  l:1},
      {s:13, f:note('G4'),  l:1},
      {s:14, f:note('F#4'), l:2},
      // bar 2
      {s:16, f:note('F5'),  l:1},
      {s:17, f:note('B4'),  l:1},
      {s:20, f:note('G5'),  l:2},
      {s:24, f:note('F5'),  l:1},
      {s:25, f:note('C5'),  l:1},
      {s:26, f:note('B4'),  l:1},
      {s:27, f:note('F#4'), l:1},
      {s:28, f:note('E5'),  l:4},
    ];
    const stabByStep = {};
    STABS.forEach(ev => { stabByStep[ev.s] = ev; });

    // Tom pattern: syncopated
    const TOM_PATTERN = [
      // step: [hiFreq?, vol]
    ];
    const tomSteps = {
      0:  [180, 0.9],
      3:  [140, 0.6],
      5:  [180, 0.75],
      8:  [200, 0.85],
      11: [120, 0.5],
      13: [180, 0.7],
      16: [180, 0.9],
      19: [160, 0.65],
      21: [200, 0.8],
      24: [180, 0.9],
      27: [140, 0.5],
      29: [180, 0.7],
    };

    TRACKS['boss'] = {
      bpm: BPM, steps: STEPS, sps,
      schedule(step, t) {
        const s16 = step % 16;

        // Kick on 1 and 3
        if (s16 === 0 || s16 === 8) playKick(t, musicGain, 1.0);
        // Snare
        if (s16 === 4 || s16 === 12) playSnare(t, musicGain, 0.75);
        // Ghost snare
        if (s16 === 6) playSnare(t, musicGain, 0.3);

        // Toms
        const tom = tomSteps[step % 32];
        if (tom) playTom(t, musicGain, tom[0], tom[1]);

        // Constant 8th note hihat
        if (s16 % 2 === 0) playHihat(t, musicGain, false, 0.22);

        // Bass ostinato: low tritone pedal
        if (s16 === 0 || s16 === 2 || s16 === 8 || s16 === 10) {
          const bFreqs = [note('C2'), note('F#1'), note('C2'), note('G1')];
          const bf = bFreqs[Math.floor(step / 8) % bFreqs.length];
          playNote('sawtooth', bf, t, sps * 1.8, 0.35, musicGain, {
            filterFreq: 500, filterQ: 2,
            attack: 0.003, decay: 0.05, sustain: 0.55, release: 0.04
          });
          playNote('sine', bf * 0.5, t, sps * 1.8, 0.3, musicGain, {
            attack: 0.003, decay: 0.1, sustain: 0.6, release: 0.04
          });
        }

        // Dissonant stabs
        const ev = stabByStep[step];
        if (ev) {
          const dur = ev.l * sps;
          playNote('square', ev.f, t, dur * 0.7, 0.25, musicGain, {
            filterFreq: 5000, filterQ: 2,
            attack: 0.003, decay: 0.04, sustain: 0.5, release: 0.04
          });
          // Add a tritone for dissonance
          playNote('sawtooth', ev.f * Math.pow(2, 6/12), t, dur * 0.55, 0.1, musicGain, {
            filterFreq: 3000, filterQ: 1,
            attack: 0.003, decay: 0.04, sustain: 0.3, release: 0.04
          });
        }
      }
    };
  })();

  // ─── victory: bright major fanfare ────────────────────────────────────────
  (function () {
    const BPM = 120;
    const STEPS = 32;
    const spb = 60 / BPM;
    const sps = spb / 4;

    // C major fanfare: I - V - IV - I - V - I
    // Rising heroic melody
    const MELODY = [
      {s:0,  f:note('C5'), l:2},
      {s:2,  f:note('E5'), l:2},
      {s:4,  f:note('G5'), l:4},
      {s:8,  f:note('A5'), l:2},
      {s:10, f:note('G5'), l:2},
      {s:12, f:note('E5'), l:2},
      {s:14, f:note('F5'), l:2},
      {s:16, f:note('G5'), l:4},
      {s:20, f:note('E5'), l:2},
      {s:22, f:note('D5'), l:2},
      {s:24, f:note('C5'), l:4},
      {s:28, f:note('G5'), l:2},
      {s:30, f:note('C6'), l:2},
    ];
    const melByStep = {};
    MELODY.forEach(ev => { melByStep[ev.s] = ev; });

    // Counter-melody / harmony
    const HARM = [
      {s:0,  f:note('E4'), l:4},
      {s:4,  f:note('G4'), l:4},
      {s:8,  f:note('C5'), l:4},
      {s:12, f:note('A4'), l:4},
      {s:16, f:note('B4'), l:4},
      {s:20, f:note('G4'), l:4},
      {s:24, f:note('E4'), l:4},
      {s:28, f:note('C5'), l:4},
    ];
    const harmByStep = {};
    HARM.forEach(ev => { harmByStep[ev.s] = ev; });

    TRACKS['victory'] = {
      bpm: BPM, steps: STEPS, sps,
      schedule(step, t) {
        const s16 = step % 16;

        // Bright kick + snare combo
        if (s16 === 0 || s16 === 8) playKick(t, musicGain, 0.8);
        if (s16 === 4 || s16 === 12) playSnare(t, musicGain, 0.65);
        if (s16 % 2 === 0) playHihat(t, musicGain, false, 0.25);

        // Bass: C major root movement
        if (s16 === 0 || s16 === 8) {
          const basses = [note('C2'), note('G2'), note('F2'), note('C2'),
                          note('G2'), note('C2'), note('C2'), note('G2')];
          const bf = basses[Math.floor(step / 8) % basses.length];
          playNote('sine', bf, t, sps * 3.5, 0.35, musicGain, {
            attack: 0.01, decay: 0.15, sustain: 0.5, release: 0.1
          });
        }

        // Chords
        if (s16 === 0 || s16 === 8) {
          const chords = [
            [note('C3'), note('E3'), note('G3')],
            [note('G2'), note('B3'), note('D4')],
            [note('F2'), note('A3'), note('C4')],
            [note('C3'), note('E3'), note('G3')],
          ];
          const ci = Math.floor(step / 8) % chords.length;
          chords[ci].forEach(f => {
            playNote('sawtooth', f, t, sps * 7, 0.07, musicGain, {
              filterFreq: 1200, filterQ: 0.8,
              attack: 0.04, decay: 0.2, sustain: 0.6, release: 0.2
            });
          });
        }

        // Bright lead melody
        const ev = melByStep[step];
        if (ev) {
          const dur = ev.l * sps;
          playNote('square', ev.f, t, dur * 0.85, 0.28, musicGain, {
            filterFreq: 6000, filterQ: 1,
            attack: 0.008, decay: 0.05, sustain: 0.85, release: 0.04
          });
        }

        // Harmony voice
        const hev = harmByStep[step];
        if (hev) {
          const dur = hev.l * sps;
          playNote('sawtooth', hev.f, t, dur * 0.88, 0.15, musicGain, {
            filterFreq: 4000, filterQ: 1,
            attack: 0.01, decay: 0.08, sustain: 0.75, release: 0.05,
            detune: 5
          });
        }
      }
    };
  })();

  // ─── Sequencer ────────────────────────────────────────────────────────────

  let currentTrack = null;
  let currentStep = 0;

  function stopScheduler() {
    if (schedulerTimer !== null) {
      clearInterval(schedulerTimer);
      schedulerTimer = null;
    }
    // Fade out and kill existing music nodes
    if (ctx && musicGain) {
      const now = ctx.currentTime;
      musicGain.gain.cancelScheduledValues(now);
      musicGain.gain.setValueAtTime(musicGain.gain.value, now);
      musicGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.15);
      setTimeout(() => {
        musicGain.gain.setValueAtTime(0.5, ctx.currentTime);
        // Disconnect old nodes
        musicNodes.forEach(n => {
          try { n.disconnect(); } catch (e) { /* already stopped */ }
        });
        musicNodes = [];
      }, 200);
    } else {
      musicNodes.forEach(n => {
        try { n.disconnect(); } catch (e) { /* ignore */ }
      });
      musicNodes = [];
    }
    currentTrack = null;
    currentTrackName = null;
  }

  function startTrack(name) {
    if (!ctx) return;
    stopScheduler();
    currentTrack = TRACKS[name];
    if (!currentTrack) return;
    currentTrackName = name;
    currentStep = 0;
    nextNoteTime = ctx.currentTime + 0.05;
    // Short fade-in of music gain
    musicGain.gain.cancelScheduledValues(ctx.currentTime);
    musicGain.gain.setValueAtTime(0.0001, ctx.currentTime);
    musicGain.gain.linearRampToValueAtTime(0.5, ctx.currentTime + 0.3);

    schedulerTimer = setInterval(runScheduler, TICK_INTERVAL);
  }

  function runScheduler() {
    if (!ctx || !currentTrack) return;
    const lookAhead = ctx.currentTime + SCHEDULE_AHEAD;
    while (nextNoteTime < lookAhead) {
      currentTrack.schedule(currentStep, nextNoteTime);
      nextNoteTime += currentTrack.sps;
      currentStep = (currentStep + 1) % currentTrack.steps;
    }

    // Prune stopped nodes periodically to avoid memory growth
    if (musicNodes.length > 600) {
      musicNodes = musicNodes.filter(n => {
        try {
          // If the node still has a context it may be alive; we just
          // trim aggressively because oscillators auto-stop.
          return false;
        } catch (e) { return false; }
      });
    }
  }

  // ─── Public music API ─────────────────────────────────────────────────────

  function playMusic(name) {
    if (!ctx) return;
    if (ctx.state === 'suspended') ctx.resume();
    if (currentTrackName === name) return;
    startTrack(name);
  }

  function stopMusic() {
    stopScheduler();
  }

  // ─── SFX ─────────────────────────────────────────────────────────────────

  function sfx(name) {
    if (!ctx || !sfxGain) return;
    if (ctx.state === 'suspended') ctx.resume();
    if (activeSfxCount >= MAX_SFX) return;

    const t = ctx.currentTime;
    // Pitch jitter ±3%
    const jitter = 1 + (Math.random() * 0.06 - 0.03);

    activeSfxCount++;
    function done() { activeSfxCount = Math.max(0, activeSfxCount - 1); }

    switch (name) {

      // Short zap
      case 'shoot': {
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.35, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
        g.connect(sfxGain);
        const o = ctx.createOscillator();
        o.type = 'square';
        o.frequency.setValueAtTime(900 * jitter, t);
        o.frequency.exponentialRampToValueAtTime(300 * jitter, t + 0.10);
        o.connect(g);
        o.start(t); o.stop(t + 0.12);
        o.onended = done;
        break;
      }

      // Sharper descending zap
      case 'laser': {
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.4, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
        g.connect(sfxGain);
        const lpf = makeLPF(5000, 1);
        lpf.connect(g);
        const o = ctx.createOscillator();
        o.type = 'sawtooth';
        o.frequency.setValueAtTime(1400 * jitter, t);
        o.frequency.exponentialRampToValueAtTime(200 * jitter, t + 0.16);
        o.connect(lpf);
        o.start(t); o.stop(t + 0.18);
        o.onended = done;
        break;
      }

      // Whoosh
      case 'missile': {
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(0.5, t + 0.05);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.45);
        g.connect(sfxGain);
        const lpf = makeLPF(1800, 1);
        lpf.connect(g);
        const bufLen = Math.ceil(ctx.sampleRate * 0.5);
        const buf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < bufLen; i++) data[i] = Math.random() * 2 - 1;
        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.connect(lpf);
        src.start(t); src.stop(t + 0.45);
        src.onended = done;
        // Pitch component
        const og = ctx.createGain();
        og.gain.setValueAtTime(0.2, t);
        og.gain.exponentialRampToValueAtTime(0.0001, t + 0.45);
        og.connect(sfxGain);
        const oo = ctx.createOscillator();
        oo.type = 'sawtooth';
        oo.frequency.setValueAtTime(200 * jitter, t);
        oo.frequency.linearRampToValueAtTime(600 * jitter, t + 0.45);
        oo.connect(og);
        oo.start(t); oo.stop(t + 0.45);
        break;
      }

      // Rising sweep (charge)
      case 'charge': {
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(0.3, t + 0.5);
        g.connect(sfxGain);
        const lpf = makeLPF(800, 2);
        lpf.connect(g);
        const o = ctx.createOscillator();
        o.type = 'sawtooth';
        o.frequency.setValueAtTime(80 * jitter, t);
        o.frequency.linearRampToValueAtTime(800 * jitter, t + 0.5);
        o.connect(lpf);
        o.start(t); o.stop(t + 0.55);
        o.onended = done;
        break;
      }

      // Big bassy beam blast
      case 'beam': {
        const dur = 0.55;
        // Low thump
        const kg = ctx.createGain();
        kg.gain.setValueAtTime(0.7, t);
        kg.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        kg.connect(sfxGain);
        const ko = ctx.createOscillator();
        ko.type = 'sine';
        ko.frequency.setValueAtTime(120 * jitter, t);
        ko.frequency.exponentialRampToValueAtTime(40, t + 0.2);
        ko.connect(kg);
        ko.start(t); ko.stop(t + dur);
        // Noise blast
        const ng = ctx.createGain();
        ng.gain.setValueAtTime(0.5, t);
        ng.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        ng.connect(sfxGain);
        const nlpf = makeLPF(3000, 1);
        nlpf.connect(ng);
        const nbuf = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * dur), ctx.sampleRate);
        const nd = nbuf.getChannelData(0);
        for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
        const ns = ctx.createBufferSource();
        ns.buffer = nbuf;
        ns.connect(nlpf);
        ns.start(t); ns.stop(t + dur);
        ns.onended = done;
        // Mid tone
        const mg = ctx.createGain();
        mg.gain.setValueAtTime(0.35, t);
        mg.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        mg.connect(sfxGain);
        const mo = ctx.createOscillator();
        mo.type = 'sawtooth';
        mo.frequency.setValueAtTime(300 * jitter, t);
        mo.frequency.exponentialRampToValueAtTime(80, t + dur);
        mo.connect(mg);
        mo.start(t); mo.stop(t + dur);
        break;
      }

      // Noise burst + low thump
      case 'explode': {
        const dur = 0.4;
        // Noise
        const ng = ctx.createGain();
        ng.gain.setValueAtTime(0.6, t);
        ng.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        ng.connect(sfxGain);
        const nlpf = makeLPF(2000, 0.7);
        nlpf.connect(ng);
        const nbuf = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * dur), ctx.sampleRate);
        const nd = nbuf.getChannelData(0);
        for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
        const ns = ctx.createBufferSource();
        ns.buffer = nbuf;
        ns.connect(nlpf);
        ns.start(t); ns.stop(t + dur);
        ns.onended = done;
        // Kick thump
        const kg = ctx.createGain();
        kg.gain.setValueAtTime(0.7, t);
        kg.gain.exponentialRampToValueAtTime(0.0001, t + 0.25);
        kg.connect(sfxGain);
        const ko = ctx.createOscillator();
        ko.type = 'sine';
        ko.frequency.setValueAtTime(100 * jitter, t);
        ko.frequency.exponentialRampToValueAtTime(30, t + 0.2);
        ko.connect(kg);
        ko.start(t); ko.stop(t + 0.25);
        break;
      }

      // Bigger, layered explosion
      case 'bigExplode': {
        const dur = 1.0;
        // Layers of noise at different filter freqs
        [2500, 1200, 500].forEach((freq, i) => {
          const ng = ctx.createGain();
          ng.gain.setValueAtTime(0.5 - i * 0.1, t + i * 0.04);
          ng.gain.exponentialRampToValueAtTime(0.0001, t + dur - i * 0.1);
          ng.connect(sfxGain);
          const nlpf = makeLPF(freq, 0.7);
          nlpf.connect(ng);
          const nbuf = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * dur), ctx.sampleRate);
          const nd = nbuf.getChannelData(0);
          for (let j = 0; j < nd.length; j++) nd[j] = Math.random() * 2 - 1;
          const ns = ctx.createBufferSource();
          ns.buffer = nbuf;
          ns.connect(nlpf);
          ns.start(t + i * 0.04); ns.stop(t + dur);
          if (i === 2) ns.onended = done;
        });
        // Deep sub boom
        const kg = ctx.createGain();
        kg.gain.setValueAtTime(0.8, t);
        kg.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
        kg.connect(sfxGain);
        const ko = ctx.createOscillator();
        ko.type = 'sine';
        ko.frequency.setValueAtTime(80 * jitter, t);
        ko.frequency.exponentialRampToValueAtTime(20, t + 0.45);
        ko.connect(kg);
        ko.start(t); ko.stop(t + 0.5);
        break;
      }

      // Short tick/click
      case 'hit': {
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.5, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.06);
        g.connect(sfxGain);
        const lpf = makeLPF(5000, 2);
        lpf.connect(g);
        const buf = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * 0.06), ctx.sampleRate);
        const d = buf.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.connect(lpf);
        src.start(t); src.stop(t + 0.06);
        src.onended = done;
        break;
      }

      // Happy ascending arpeggio
      case 'powerup': {
        const arpegg = [
          note('C5'), note('E5'), note('G5'), note('C6')
        ];
        arpegg.forEach((f, i) => {
          const st = t + i * 0.07;
          const g = ctx.createGain();
          g.gain.setValueAtTime(0.4, st);
          g.gain.exponentialRampToValueAtTime(0.0001, st + 0.18);
          g.connect(sfxGain);
          const o = ctx.createOscillator();
          o.type = 'square';
          o.frequency.value = f * jitter;
          o.connect(g);
          o.start(st); o.stop(st + 0.18);
          if (i === arpegg.length - 1) o.onended = done;
        });
        break;
      }

      // Descending sad sweep + explosion
      case 'playerDeath': {
        const dur = 0.8;
        // Descending wail
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.5, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        g.connect(sfxGain);
        const lpf = makeLPF(3000, 1.5);
        lpf.connect(g);
        const o = ctx.createOscillator();
        o.type = 'sawtooth';
        o.frequency.setValueAtTime(600 * jitter, t);
        o.frequency.exponentialRampToValueAtTime(80, t + dur);
        o.connect(lpf);
        o.start(t); o.stop(t + dur);
        // Explosion burst
        const ng = ctx.createGain();
        ng.gain.setValueAtTime(0.6, t + 0.05);
        ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
        ng.connect(sfxGain);
        const nlpf = makeLPF(2000, 0.8);
        nlpf.connect(ng);
        const nbuf = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * 0.55), ctx.sampleRate);
        const nd = nbuf.getChannelData(0);
        for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
        const ns = ctx.createBufferSource();
        ns.buffer = nbuf;
        ns.connect(nlpf);
        ns.start(t + 0.05); ns.stop(t + 0.55);
        ns.onended = done;
        break;
      }

      // UI blip
      case 'uiSelect': {
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.35, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
        g.connect(sfxGain);
        const o = ctx.createOscillator();
        o.type = 'square';
        o.frequency.value = 660 * jitter;
        o.connect(g);
        o.start(t); o.stop(t + 0.09);
        o.onended = done;
        break;
      }

      default:
        done();
        break;
    }
  }

  // ─── toggleMute ───────────────────────────────────────────────────────────

  function toggleMute() {
    _muted = !_muted;
    if (masterGain) {
      const now = ctx.currentTime;
      masterGain.gain.cancelScheduledValues(now);
      masterGain.gain.setValueAtTime(_muted ? 0 : 1, now);
    }
    return _muted;
  }

  // ─── Public API ────────────────────────────────────────────────────────────

  window.AudioSys = {
    init,
    playMusic,
    stopMusic,
    sfx,
    toggleMute,
    get muted() { return _muted; }
  };

})();
