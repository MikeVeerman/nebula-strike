# NEBULA STRIKE

> **What is this?** This project is a test of the capabilities of **Fable**
> (Anthropic's Claude Fable 5 model) driving Claude Code. Fable designed the
> architecture and wrote the contract spec (`SPEC.md`), then orchestrated five
> parallel Claude Sonnet agents to build the subsystems (engine, procedural art,
> synthesized audio, player/powerups, enemies/levels), followed by a Sonnet
> integration agent that reconciled the seams and proved a full headless
> playthrough. Everything in this repo — code, art, music, levels, tests, and
> the screenshots below — was generated in a single session from one prompt.

**[▶ Play it here (GitHub Pages)](https://mikeveerman.github.io/nebula-strike/)**

## Screenshots

| Title | Level 1 |
|---|---|
| ![Title](shots/title.png) | ![Level 1](shots/level1.png) |

| Boss 1 — Dreadnought | Level 2 cavern | Boss 2 — Bio-Core |
|---|---|---|
| ![Boss 1](shots/boss1.png) | ![Level 2](shots/level2.png) | ![Boss 2](shots/boss2.png) |

An R-Type-style side-scrolling shoot-'em-up. Zero dependencies — all art is
procedurally drawn to canvas at boot and all music/SFX are synthesized live with
the Web Audio API. No build step, no assets, no network.

## Play

Open `index.html` in any modern browser (double-click works — no server needed).

## Controls

| Key | Action |
|---|---|
| Arrows / WASD | Move |
| Z or Space (tap) | Fire |
| Z or Space (hold ≥0.4s, release) | Charge beam (R-Type style — fuller charge = bigger beam) |
| P | Pause |
| M | Mute |
| Enter | Start / confirm |

## Power-ups

- **S — Speed**: +engine thrust (stacks ×3)
- **L — Laser**: piercing laser tier, repeat pickups raise power level
- **M — Missiles**: homing missiles every 3rd shot
- **H — Shield**: absorbs up to 3 hits (cyan bubble)
- **D — Drone**: orbiting option pod that mirrors your fire (max 2)

## Levels

1. **Nebula Approach** — deep-space nebula run, ~90s of waves, boss: the **Dreadnought**
2. **The Bio-Core** — bio-mechanical cavern, harder mixed waves, boss: the **Bio-Core** (enrages below 40% HP)

High score persists in `localStorage`.

## Development

- `SPEC.md` — the architecture contract the subsystems were built against
- `node test/smoke.js` — headless full-playthrough smoke test (stubs DOM/canvas, simulates both levels to victory)
- `test/shot.html` — auto-playing demo harness used for headless screenshots (`shots/`)
