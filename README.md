# QuestWorld: Genesis

A small, playable first slice of QuestWorld: an alternate-reality city where business ideas are
experienced rather than explained. This milestone ("Genesis") is the arrival. You begin in the
Threshold, a plain white space where nothing is loaded yet. Quinn meets you there and shows you
the whole city in miniature; step up to it and the world loads in around you. Then: find a thread
of energy with nowhere to go, carry it across the plaza and connect it. The city answers.

The world comes first. It is being built as a place where a lot is possible, and this first
activity is the practical demonstration of that, not the point of it.

> **Status: working concept.** Not an approved product, brand or deployment. All content is
> synthetic. The name and any company association are placeholders pending rights and brand review.
> See [docs/DECISIONS.md](docs/DECISIONS.md) for what is decided, assumed and still open.

The creative source of truth is [docs/Equinix_QuestWorld_Design_Bible_v1.0.md](docs/Equinix_QuestWorld_Design_Bible_v1.0.md).

## Run it

Requires Node.js 20 or newer. No API keys, accounts or downloads beyond npm packages. Nothing is
called at run time: Quinn's voice, the Keystone model and the paving texture are files in the
repository.

```bash
npm install
```

```bash
npm run dev
```

Open the address it prints (normally http://localhost:5173) in a current Chrome, Edge, Firefox or
Safari. Press **Enter**.

Other commands:

| Command | What it does |
| --- | --- |
| `npm run build` | Typechecks and writes a static site to `dist/` |
| `npm run preview` | Serves the built `dist/` locally (http://localhost:4173) |
| `npm test` | Unit tests for quest rules, the companion gateway, navigation and settings |
| `npm run smoke` | Plays the whole experience in a headless browser and checks the results (needs Playwright; see the top of `scripts/smoke.mjs`) |

## How to play

| Input | Action |
| --- | --- |
| Drag (mouse or touch) | Look around |
| `W` `A` `S` `D` | Walk |
| Arrow keys | Walk and turn, keyboard only |
| `E`, `Enter` or click | Interact with what is in front of you |
| Click something far away | Walk to it |
| `Q` | Call Quinn. Each call gives a slightly stronger hint |
| `G` | Walk me to the next place of interest |
| `M` | Sound on or off |
| `Esc` | Menu: volume, reduced motion, larger captions, quiet Quinn, leave |

The **Actions** button (top right) lists everything that can be done right now as ordinary
buttons, so the experience can be completed without any spatial skill.

Useful address parameters: `?quality=high|medium|low` fixes the render quality instead of adapting;
`?debug` exposes a small diagnostics object (`window.__qw`) used by the smoke test.

## What is in this milestone

- The Threshold: a white, empty opening where Quinn introduces themself, a miniature of the city
  floats waiting, and the world burns in from the white when you step up to it. It can be skipped
  from the Actions list.
- An explorable arrival plaza with the Nexus: three fins that lean toward each other and never
  touch, and a ring suspended between them.
- An implied city: about 270 instanced towers, floating monoliths, a far ring on the horizon, and
  a reserved direction for the Interconnection District with an unfinished bridge.
- One meaningful interaction: take the thread from the Keystone, carry it, connect it to the
  Nexus. The awakening is a ten-second, fully reversible transformation of light and sound.
- Quinn: a scripted companion with a recorded voice, captions, graduated hints, a "lead the way"
  behaviour, a visible state (idle, speaking, thinking, quiet) and the ability to be told to stay
  quiet. The voice is a stock library voice, not a clone of anyone.
- Graphics: live reflections in the plaza floor, bloom, a light film grade, a sculpted Keystone
  and textured paving. Quality steps down automatically on slower machines (reflections, bloom
  and grade switch off at the lowest tier).
- Sound synthesized in the browser: room tone in the Threshold, then a near-silent bed that gains
  layers as the city wakes.
- Accessibility baseline: keyboard-only play, non-spatial action list, guided movement, captions
  for everything Quinn says, volume and mute, reduced motion (also read from the system setting),
  no colour-only signals, pause and exit.

Three files were generated with external services (ElevenLabs for the voice, Higgsfield for the
Keystone and the paving). They are concept assets, listed with their sources in
[public/assets/manifest.json](public/assets/manifest.json), and the experience runs without any
of them.

Not in this milestone: a live (conversational) Quinn, Quest 001, VR, approved hosting, analytics. See [docs/DECISIONS.md](docs/DECISIONS.md).

## How it is organised

```text
docs/                  Design Bible, decision log, extension guide
src/core/              Engine loop, input, player, interactions, quest runtime, settings, events
src/world/             The persistent shell: sky, skyline, Nexus plaza, Threshold, reflections
src/quests/000-genesis Quest 000 "First Light": manifest (data) and behaviour (code)
src/companion/         Quinn's body, the scripted director, and the engine-controlled gateway
src/audio/             Procedural Web Audio, and playback of Quinn's recorded lines
src/ui/                Title, captions, prompt, action list, menu
public/assets/         Asset manifest, Quinn's voice, the Keystone model, the paving texture
tests/                 Unit tests
scripts/smoke.mjs      End-to-end browser test
```

To add a Quest, a district, recorded voice or a live companion, read
[docs/EXTENDING.md](docs/EXTENDING.md).

## Privacy and data

The prototype only fetches its own static files from wherever it is hosted. It calls no external
service, has no backend, collects nothing and uses no microphone. The only thing stored is the player's own preferences (volume, mute, reduced
motion, caption size, quiet Quinn) in the browser's local storage.
