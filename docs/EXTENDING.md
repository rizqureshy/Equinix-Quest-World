# Extending QuestWorld

The Canvas is the shell; programs are what gets loaded into it; a Quest gives a program a
purpose. Only the seams the first slice needs exist. Resist adding a general engine until a
second program or Quest asks for one.

## The frame, in one paragraph

`src/main.ts` wires everything. Each frame it updates the player, asks the `InteractionSystem`
what the player is attending to, advances the `ProgramHost` (whatever is arriving, present or
leaving), lets the Quest advance its rules, then updates Quinn, the Canvas and the audio.
Systems talk through the typed `EventBus` (`src/core/EventBus.ts`); they do not reach into each
other. A request to Quinn is an event (`request`), a loading or unloading is an event
(`program`), and anything worth hearing is an event (`moment`, with a position).

## Add a program

A program is anything Quinn can load: a place, a simulation, an exercise.

1. **Implement `Program`** (`src/programs/Program.ts`). `src/programs/Colonnade.ts` is the
   smallest example (about a hundred lines, no behaviour); `src/programs/city/CityProgram.ts`
   is an interactive one. A program has an `id`, a `title`, a one-sentence `description`, a
   `group` of objects, a `reveal`, a `reach`, its `obstacles`, and `place`, `update` and
   optional `onReady` / `onUnload`.
2. **Make it materialize.** Create one `Reveal` with `createReveal(...)` and build every
   material through `materializable(material, reveal)` (or wrap meshes with `revealMesh`) from
   `src/world/materialize.ts`. The host then moves the one front and the whole program arrives
   and leaves on it. Pass `true` as the last argument (`grow`) for things that should rise out of
   the floor; their geometry must stand on its own base. Do not
   write a second arrival effect; the shared one is the world's signature.
3. **Register it** in `src/main.ts`, in the list given to `new ProgramHost(...)`.
4. **Teach Quinn its name.** Add the words people might use for it to `PROGRAM_WORDS` in
   `src/operator/intents.ts`, and a case to `tests/operator.test.ts`.
5. **Give Quinn something to say** while loading it, if the generic line will not do (see voice,
   below).

If the Quest is long enough that losing one's place would hurt, give it a `checkpoint()` that
returns plain data and a way to take it back, as Quest 001 does, and let `main.ts` hand both
to `VisitStore`. Keep typed or spoken words out of it, and check everything on the way back
in: it has been outside the program. Give it an `atStake` too, so that leaving it part-way
through is asked about first (`confirmLoss` in the gateway's effects).

Put nothing on screen at a fixed position. A thing to read goes in the side column
(`Overlay`), a line about where the player is goes in the top row, anything about what to do
next goes in the bottom stack. `npm run smoke` photographs one window size; look at a narrow
one as well before calling a screen done.

A program can also say how it is best seen: `viewHeight` on the `Program` (0 is eye level,
0.5 an overview, 1 from above). The view eases there when the program arrives and back when it
goes. A Quest may suggest another height at a moment when the world itself changes
(`player.suggestLift`), never to steer the player's attention, and the player's own choice of
height always wins.

A program can also be a set of things to open rather than an exercise. The Atrium
(`src/programs/Atrium.ts`) is only six plinths; `src/tour/AtriumTour.ts` says what each stop is
and which is open, and `src/ui/StopPanel.ts` draws the open one in the side column. To add a
stop: add its id to `STOP_IDS` and an emblem in `Atrium.build`, describe it in `STOPS` (name,
title, `working` or `sample`, and a note that says exactly what is real), draw its content in
`StopPanel`, give Quinn a line under `atrium-<id>` in the Genesis manifest, and add it to the
tour section of the smoke test. Say `sample` unless the stop does the real thing. A stop that
would need an outside service (a live voice, an embedded site, generated media) is a sample
until that service has been approved.

To remake the film after the simulation changes: `FFMPEG=/path/to/ffmpeg npm run film` (it
steps the running simulation frame by frame, so it is slow under software rendering and exact
everywhere). To remake the PDFs after editing `content/handouts/`: `npm run handouts`.

Rules worth keeping:

- One program at a time. The host swaps; a program never loads another.
- A program leaves no trace. `onUnload` must put it back exactly as it would first arrive.
- Design in white. Shape from shadow and proportion; steel sparingly; red only where it means
  energy or connection, and never as the only signal.
- Honour `reducedMotion`: it is passed into every `update`.
- Things the player must not walk through go in `obstacles` (circles, world coordinates).

## Add a Quest

A Quest is the purpose laid over a program: what can be done, what counts as progress, what
Quinn may say.

1. **Write the manifest** (data). Copy `src/quests/000-genesis/manifest.ts`. It declares the
   role, learning outcome, entry point, entities, states with their transitions, the interactions
   and destinations each state allows, the hint ladder per state, completion states and every
   line Quinn may say. `validateManifest` fails at load if it is inconsistent.
2. **Write the behaviour** (code). Copy `GenesisQuest.ts`. A Quest registers interactables,
   exposes `perform(id)` as the single way progress changes, lists non-spatial `actions()` and
   the `suggestions()` shown in the ask box, and reacts to its program arriving and leaving.
3. **Wire it** in `src/main.ts`. Genesis is the home Quest: it is in force whenever nothing else
   is. Any other Quest is carried by a program. When that program starts to load the Quest
   calls `QuestRuntime.enter(manifest)`, and when it unloads, `leave()`; `main.ts` sends
   input, actions and suggestions to whichever Quest is active. Quest 001
   (`src/quests/001-invisible-city`, carried by `src/programs/meridian`) is the example to copy.
   The player chooses a Quest by asking Quinn for its program.
4. **Give it a shape.** A state may carry `chapter: { title, line }`. The first time the player
   reaches that state, `Story` (`src/core/Story.ts`) announces it as a title card, numbered in
   the order the states are declared; restarting the Quest tells it again. Anything else worth
   putting on screen once, such as a thought the player has just earned or the ending, goes in
   the manifest's `beats` and is shown with `story.beat(key, delay)`. Only a Quest's first
   chapter is a card; later ones are marked `quiet` and are said in the Quest's line of status
   (and to a screen reader). Cards are held back while the Quest reports `watching` (something
   is moving that the player should follow) or the world is changing, so declare what counts as
   watching for a new Quest. Cards take no input and nothing may wait for one. Keep every line short enough to read in a glance, and keep
   numbers out of them: `tests/story.test.ts` checks both.
5. **Keep the rules out of the picture.** Quest 001 puts its scenario in a plain model
   (`scenario.ts`: what exists, what can be connected, what it costs, which way a payment goes)
   with no rendering in it. The program draws what the model says through a small `view`, and
   the Quest translates between the player, the model and Quinn. The model is what the unit
   tests exercise.

Rules worth keeping:

- Progress changes only through `QuestRuntime.dispatch`, and only for events the current state
  lists. Timing and proximity checks belong in the Quest's `perform`.
- Every required action needs a non-spatial equivalent in `actions()`.
- No scores, timers, quizzes or wrong answers. Let the player change things and see what follows.
- Anything that changes the simulation in a way that matters is confirmed by the player. Give
  the companion tools to show and preview, not to do (see `QuestTools` in `CompanionGateway.ts`).
- Reset must put back everything: the model, the picture, the overlay, obstacles and any timers.
  The smoke test loads Quest 001 twice and checks nothing is left behind; do the same for yours.
- What a Quest shows on top of the world goes through `src/ui/Overlay.ts`: a name beside a thing,
  one card for whatever is being looked at, one line saying who the player is. No dashboards.

## Change the Canvas

- `src/world/Canvas.ts` is the floor, the sky, the light and the shadow. The floor's look
  (joints, reflection, the red rings that pulse outward on a load) is a shader patch inside it.
- `src/world/PlanarReflection.ts` renders a mirror image of the scene in the floor plane.
  Anything standing on the floor is reflected without further work. `Canvas.setQuality` scales
  it down and switches it off at the low tier.
- `src/world/palette.ts` holds every colour. Change the working red there and nowhere else.
- The floor must stay a plane with no vertex directly under the player. (A triangle fan centred
  on the origin once blanked the lower half of the view at a level gaze.)

## Change or add to Quinn's voice

Quinn's lines are recorded, one audio file ("sprite") per Quest: `public/assets/voice/quinn.mp3`
for Genesis and `quinn-001.mp3` for Quest 001, each holding its lines end to end. `quinn.json`
lists the sprites in order (the home Quest first) and, for each, every line's exact text with
its start and duration. `AudioEngine.speak(text)` plays the matching slice from Quinn's position
and returns its length, which `ScriptedQuinn` uses to time the caption. A line with no take
falls back to a tonal chirp and a reading-time caption. The home Quest's sprite is always held;
another is decoded when `AudioEngine.wantVoice(questId, true)` is called and let go on `false`.

The voice is played close: a gentle lean toward Quinn's side, a little quieter with distance,
the top rounded off, no head model (`voicePlacement` in `AudioEngine.ts`). Keep it that way; a
voice that moves around the head sounded processed.

To change a line: edit it in the quest manifest, record it, append or replace the audio, and
update the index. Record several lines in one take, separated by blank lines, and cut at the
silences between them using the word timings the service returns; a take of one short line
tends to come out clipped. The current voice and direction are in `public/assets/manifest.json`. `npm test` fails if any line or hint in a manifest has no take, and if the
index holds a take nothing uses. Record every change in `public/assets/manifest.json`. Use a
library or designed voice, never a clone of a real person without their permission.

Captions stay. Voice must never be the only channel.

## Change what Quinn understands

`src/operator/intents.ts` turns the player's words into one of a few intents with plain phrase
lists. `src/operator/Operator.ts` acts on the intent through the gateway and chooses Quinn's
reply from the result. To teach Quinn a new phrasing, add it to a list and add a test. To teach
Quinn a new kind of request, add an intent, a gateway method if the engine must do something
new, and the lines Quinn needs.

`src/operator/SpeechInput.ts` wraps the browser's speech recognition. It only produces text; the
text goes down exactly the same path as typing. Replacing it with an approved speech service
means replacing that file.

## Add a live companion

`CompanionGateway` (`src/companion/CompanionGateway.ts`) is the only door a companion has:

- Knowing: `getPlayerContext`, `getQuestStatus`, `listPrograms`
- Guiding: `highlightObject`, `showPath`, `leadToward`, `offerHint`, `replayMoment`,
  `dismissCompanion`, `recallCompanion`
- Operating: `loadProgram`, `unloadProgram`, `resetProgram`
- Inside a Quest that offers them (Quest 001 does): `inspectEntity`, `toggleLens`, `replayRoute`,
  `previewConnection`, `stepBack`, `submitReflection`. There is deliberately nothing here that
  makes or removes a connection; the player does that.

The engine validates every call against its own lists and the current state and returns
`{ ok, data | reason }`. A companion cannot change quest progress, cannot load anything that is
not registered, and must wait for the result before saying something happened.

A live voice agent would be an adapter that exposes those methods as the agent's client tools
and replaces `intents.ts` and `SpeechInput.ts`. Before building it, the Bible requires: explicit
microphone activation with a visible state and a stop control (already in the interface), a
server-side endpoint that issues short-lived session credentials (no keys in the browser),
verified provider retention settings, and company approval. The experience must remain
completable with the scripted Quinn alone.

## Put a live customer in the practice room

The practice customers are scripted (`content/practice/`, read by `src/practice/Practice.ts`).
The view that draws a conversation, `src/ui/PracticeView.ts`, uses only these of it:

- `lines`: what has been said so far, each with who said it;
- `options` and `choose(i)`: the lines offered to someone who would rather pick, and picking
  one (the list may be empty);
- `say(text)`: the seller says something; it returns whether it was understood;
- `ended` and `summary()`: whether it is over, and what it did: which of the five elements
  were touched, each objection and what the answer to it did, and whether the customer wants
  to go on.

A customer played by a language model would be a second class with the same things. Three
decisions come first, and none of them is a code decision:

1. **Where the seller's words may go.** Typed lines would leave the browser for the first time.
2. **A small server** to hold the key and speak to the model. No key may be in the page, and
   the enterprise build's content security policy will refuse the connection until the
   server's address is added to it (`vite.config.ts`).
3. **How the summary is made.** Today it is exact, because the script knows what each reply
   covers. A model's judgement of "did the seller ask for the need" is an opinion: say so on
   screen, keep it to observations, and keep the scripted customers as the ones whose summary
   can be trusted and reported.

`say` would need to become asynchronous, and the view should show that the customer is
thinking. Keep the scripted customers: they need no service and they always work.

## Add generated or modelled assets

Genesis draws everything in code, which suits a world of planes, posts and spheres. If a program
needs a sculpted object or a texture: build a plain procedural version first, start loading the
file, and swap it in when it arrives, so nothing is missing if it never does. Put the file under
`public/assets/`, record its source in the asset manifest, reach it with `assetUrl()`, and pass
its materials through `materializable` so it arrives like everything else. Keep models small.
Some hosts will not serve `.glb`.

## VR later

The renderer is standard Three.js, so WebXR can be enabled on it, and a white room that loads
things around you is a natural fit for a headset. But the experience is not VR ready: movement,
the ask box, captions and the menu are desktop designs, and comfort and performance on a headset
are untested. Treat VR as its own milestone.

## Hosting later

`npm run build` produces a static `dist/` folder with relative paths that any static host can
serve, including Replit's static deployment. For owner review only, a workflow can publish it
with GitHub Pages (public, no access control). Access control, data handling and corporate
approval come before any pilot.
