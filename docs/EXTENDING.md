# Extending QuestWorld

The city is the shell; Quests are modules. Only the seams the first Quest needs exist.
Resist adding a general engine until a second Quest asks for one.

## The frame, in one paragraph

`src/main.ts` wires everything. Each frame it updates the player, asks the `InteractionSystem`
what the player is attending to, lets the active Quest advance its rules and tell the `World`
what to draw, then updates Quinn and the audio. Systems talk through the typed `EventBus`
(`src/core/EventBus.ts`); they do not reach into each other.

## Add a Quest

1. **Write the manifest** (data). Copy `src/quests/000-genesis/manifest.ts`. It declares the
   role, learning outcome, entry point, entities, states with their transitions, the interactions
   and destinations each state allows, the hint ladder per state, completion states and every
   line Quinn may say. `validateManifest` fails at load if it is inconsistent.
2. **Write the behaviour** (code). Copy `GenesisQuest.ts`. A Quest registers interactables,
   exposes `perform(id)` as the single way progress changes, lists non-spatial `actions()`, and
   each frame hands the world a description of what to show.
3. **Wire it** in `src/main.ts` where `genesisManifest` and `GenesisQuest` are constructed.
   Choosing between Quests (the Nexus as a spatial menu) is not built yet; that is the next seam.

Rules worth keeping:

- Progress changes only through `QuestRuntime.dispatch`, and only for events the current state
  lists. Timing and proximity checks belong in the Quest's `perform`.
- Every required action needs a non-spatial equivalent in `actions()`.
- Never signal with colour alone. Pair it with shape, text or sound.
- Honour `reducedMotion`: it is passed into every update.

## Change or grow the world

- `src/world/NexusPlaza.ts` builds the plaza. Its appearance each frame is a pure function of
  `PlazaFrame`, so new beats are added by adding a value and using it.
- `src/world/World.ts` maps the awakening timeline (seconds) to those values with `smoothstep`
  ranges. Retiming the transformation means editing that one block.
- `src/world/energy.ts` is the shared glowing-pathway material. Any ribbon or tube whose vertices
  carry `aReveal` (0..1) can be swept with light by one `uProgress` number.
- `src/world/Skyline.ts` generates the city from a fixed seed. A new district should start as a
  distinct cluster and a direction, as the Interconnection District does, before it is walkable.

## Give Quinn a recorded voice

`ScriptedQuinn` receives a `Voice` (currently `AudioEngine.chirp`). To use recorded clips:

1. Generate one clip per line in the manifest's `lines`, record each in
   `public/assets/manifest.json` with its source, licence and approval.
2. Implement `Voice` so it plays the clip for a line and falls back to `chirp` when none exists.
3. Derive caption timing from the clip length instead of `lineDuration`.

Captions stay. Voice must never be the only channel.

## Add a live companion

`CompanionGateway` (`src/companion/CompanionGateway.ts`) is the only door a companion has:
`getPlayerContext`, `getQuestStatus`, `highlightObject`, `showPath`, `leadToward`, `offerHint`,
`replayMoment`, `dismissCompanion`. The engine validates every call against the manifest and the
current state and returns `{ ok, data | reason }`. A companion cannot change progress.

A live voice agent would be an adapter that exposes those methods as the agent's client tools.
Before building it, the Bible requires: explicit microphone activation with a visible state and a
stop control, a server-side endpoint that issues short-lived session credentials (no keys in the
browser), verified provider retention settings, and company approval. The experience must remain
completable with the scripted Quinn alone. Quinn's `listening` visual state already exists for it.

## Add generated or modelled assets

Everything is procedural today. To bring in a GLB: add it under `public/assets/`, record it in
the asset manifest, load it with Three.js's `GLTFLoader`, and swap it in where the procedural
mesh is created. Keep the procedural version as the fallback so the experience always runs.

## VR later

The renderer is standard Three.js, so WebXR can be enabled on it, but the experience is not VR
ready: movement, interaction prompts, captions and the menu are desktop designs, and comfort and
performance on a headset are untested. Treat VR as its own milestone.

## Hosting later

`npm run build` produces a static `dist/` folder with relative paths that any static host can
serve, including Replit's static deployment. For owner review only, a workflow publishes it with
GitHub Pages (public, no access control). Access control, data handling and corporate approval
come before any pilot.
