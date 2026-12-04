# QuestWorld: Genesis

A small, playable first slice of QuestWorld: an infinite white space, the Canvas, into which
places, simulations and exercises are loaded when you ask for them and taken away when you are
done. Business ideas are experienced here rather than explained.

You arrive in the white with nothing loaded. Quinn, the operator of this place, says hello and
shows you what "loading" means by building something out of nothing. Then it is your turn: ask
Quinn, in your own words, for an interconnection simulation. A miniature city materializes
around you. Its five districts cannot reach one another. Carry threads between them until
everyone can reach everyone, see how few it takes, then send the whole city away and stand in
the white again.

The world comes first. It is being built as a place where a lot is possible, and this first
activity is the practical demonstration of that, not the point of it.

> **Status: working concept.** Not an approved product, brand or deployment. All content is
> synthetic. The name and any company association are placeholders pending rights and brand review.
> See [docs/DECISIONS.md](docs/DECISIONS.md) for what is decided, assumed and still open.

The creative source of truth is the
[Design Bible v1.0](docs/Equinix_QuestWorld_Design_Bible_v1.0.md) as amended by
[Refinement 1.1: The Canvas](docs/QuestWorld_Design_Bible_Refinement_1.1.md). Where they differ,
the refinement wins.

## Run it

Requires Node.js 20 or newer. No API keys, accounts or downloads beyond npm packages. Nothing is
called at run time: Quinn's voice is a file in the repository and everything you see is built in
code.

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
| `npm test` | Unit tests: quest rules, the companion gateway, request understanding, program loading, navigation, settings |
| `npm run smoke` | Plays the whole experience in a headless browser and checks the results (needs Playwright; see the top of `scripts/smoke.mjs`) |

## How to play

The main way to make something happen is to ask Quinn for it.

| Input | Action |
| --- | --- |
| `T` or `/` | Ask Quinn for something, in words. Suggestions appear above the box |
| `V` | Say it instead of typing it (only if you have switched spoken requests on) |
| Drag (mouse or touch) | Look around |
| `W` `A` `S` `D` | Walk |
| Arrow keys | Walk and turn, keyboard only |
| `E`, `Enter` or click | Interact with what is in front of you |
| Click something far away | Walk to it |
| `Q` | Call Quinn. Each call gives a slightly stronger hint |
| `G` | Walk me to the next place of interest |
| `M` | Sound on or off |
| `Esc` | Menu: volume, reduced motion, larger captions, quiet Quinn, spoken requests, leave |

Things Quinn understands, however you phrase them:

- "Load the interconnection simulation", "show me the city", "the invisible city"
- "Load the colonnade", "give me somewhere to stand"
- "Clear it away", "take me back to the white", "unload"
- "Clear the threads", "start over"
- "What can you load?"
- "I'm stuck", "give me a hint"
- "Be quiet", "come back"

If Quinn does not understand, Quinn says so and nothing changes.

The **Actions** button (top right) lists everything that can be done right now as ordinary
buttons, including each request to Quinn, so the experience can be completed without typing,
speaking or any spatial skill.

Useful address parameters: `?quality=high|medium|low` fixes the render quality instead of adapting;
`?debug` exposes a small diagnostics object (`window.__qw`) used by the smoke test.

## What is in this milestone

The five things Refinement 1.1 asks Genesis to put first:

- **The white foundational environment.** The Canvas: a honed white floor and a white sky that
  meet with no visible edge, soft shadows, a subtle live reflection in the floor, hairline joints
  that fade with distance. Nothing else, until something is asked for.
- **Quinn's presence.** A red lacquer sphere inside two polished steel rings: the one round, red,
  moving thing in the space. Quinn drifts beside you, turns to what you look at, shows whether
  they are idle, speaking, listening, working or quiet, casts a shadow, and speaks with a
  recorded voice that comes from where Quinn is.
- **Object materialization.** Everything that is loaded arrives the same way: a front sweeps
  outward from where you stand, objects rise out of the floor as it passes, and a thin red line
  marks the edge of what exists so far. Unloading runs it backward. With reduced motion, things
  fade in place instead.
- **Spatial sound.** The empty Canvas is close to silent. Quinn's voice, a program arriving, a
  thread being taken or set down and the city coming alive are all heard from where they are
  (HRTF panning, so headphones help). Everything audible is also visible or captioned.
- **Loading and unloading an interactive simulation.** Two programs can be loaded: the Colonnade
  (a walk of white frames, purely a place) and the interconnection simulation (a miniature city
  of five districts on plinths). In the city, take a thread from one district's post and carry it
  to another. Districts that can reach one another, directly or through others, come alive. Four
  threads through the Exchange connect everyone. Threads can be removed, the exercise reset, and
  the whole city sent away.

Also here:

- Quinn as operator: requests are typed, picked from suggestions or (optionally) spoken, and
  understood locally. Quinn can only do what the engine offers and confirms.
- A light, quiet interface: no dashboard, no game menu. Captions for everything Quinn says.
- Accessibility baseline: keyboard-only play, a non-spatial action list, guided movement,
  captions, volume and mute, reduced motion (also read from the system setting), no colour-only
  signals, pause and exit.
- Quality that steps down automatically on slower machines (reflections and shadow resolution
  first).

One file was generated with an external service: Quinn's voice (ElevenLabs, a stock library
voice, not a clone of anyone). It is a concept asset, recorded with its source in
[public/assets/manifest.json](public/assets/manifest.json), and the experience runs without it.

Not in this milestone: a live (freely conversational) Quinn, the full Quest 001, more programs,
VR, approved hosting, analytics. See [docs/DECISIONS.md](docs/DECISIONS.md).

## How it is organised

```text
docs/                  Design Bible v1.0, Refinement 1.1, decision log, extension guide
src/core/              Engine loop, input, player, interactions, quest runtime, settings, events
src/world/             The Canvas: floor, sky, light, reflection, the shared materialization effect
src/programs/          What can be loaded: the program host, the Colonnade, the city simulation
src/operator/          Understanding a request, optional speech input, Quinn acting on it
src/companion/         Quinn's body, the scripted director, and the engine-controlled gateway
src/quests/000-genesis Quest 000 "First Light": manifest (data) and behaviour (code)
src/audio/             Spatial Web Audio, and playback of Quinn's recorded lines
src/ui/                Title, captions, the ask box, prompt, action list, menu
public/assets/         Asset manifest and Quinn's voice
tests/                 Unit tests
scripts/smoke.mjs      End-to-end browser test
```

To add a program, a Quest, recorded voice or a live companion, read
[docs/EXTENDING.md](docs/EXTENDING.md).

## Privacy and data

The prototype only fetches its own static files from wherever it is hosted. It has no backend
and collects nothing. The only thing stored is the player's own preferences (volume, mute,
reduced motion, caption size, quiet Quinn, whether spoken requests are allowed) in the browser's
local storage. What you ask Quinn is matched against a short list in the page and is not stored
or sent anywhere.

**Spoken requests are off by default.** They use the browser's built-in speech recognition, which
in most browsers sends the audio to the browser maker's service to be turned into text. The
microphone is used only after you agree to that in plain words, only while you have pressed
Speak (the button shows it is listening and stops it), and typing always works instead. Whether
this is acceptable for company use is an open decision; see [docs/DECISIONS.md](docs/DECISIONS.md).
