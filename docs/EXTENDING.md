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

## Change or add to Quinn's voice

Quinn's lines are recorded. `public/assets/voice/quinn.mp3` holds every line end to end, and
`quinn.json` lists each line's exact text with its start and duration. `AudioEngine.speak(text)`
plays the matching slice and returns its length, which `ScriptedQuinn` uses to time the caption.
A line with no take falls back to the tonal chirp and a reading-time caption.

To change a line: edit it in the quest manifest, record it, append or replace the audio, and
update the index. `npm test` fails if any line or hint in the manifest has no take. Record every
change in `public/assets/manifest.json`. Use a library or designed voice, never a clone of a real
person without their permission.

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

The Keystone (`models/keystone.glb`) and the paving (`textures/plaza-floor.webp`) show the
pattern, both in `src/world/NexusPlaza.ts`: build the procedural version first, start loading the
file, and swap it in when it arrives. If it never arrives, nothing is missing. Add the file under
`public/assets/`, record it in the asset manifest, and reach it with `assetUrl()`.

Keep models small (the Keystone is about 640 KB after `gltf-transform` resize, WebP and
quantize). Some hosts will not serve `.glb`; the Keystone loader also tries a glTF JSON copy.

## Reflections and the Threshold

- `src/world/PlanarReflection.ts` renders a mirror image of the scene in the floor plane each
  frame. `NexusPlaza` adds it to the floor's standard material. Anything standing on the plaza is
  reflected without further work. `World.setReflectionScale(0)` turns it off.
- `src/world/Threshold.ts` is the white floor and the miniature city. The single value
  `World.blank` (1 in the white, 0 in the city) drives fog, sky, Quinn's dark "ink" look, bloom
  and room tone, so the loading transition is retimed in one place: `GenesisQuest`'s loading
  timeline.

## VR later

The renderer is standard Three.js, so WebXR can be enabled on it, but the experience is not VR
ready: movement, interaction prompts, captions and the menu are desktop designs, and comfort and
performance on a headset are untested. Treat VR as its own milestone.

## Hosting later

`npm run build` produces a static `dist/` folder with relative paths that any static host can
serve, including Replit's static deployment. For owner review only, a workflow publishes it with
GitHub Pages (public, no access control). Access control, data handling and corporate approval
come before any pilot.
