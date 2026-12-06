# Equinix QuestWorld

A small, playable first slice of QuestWorld: an infinite white space, the Canvas, into which
places, simulations and exercises are loaded when you ask for them and taken away when you are
done. Business ideas are experienced here rather than explained.

You arrive in the white with nothing loaded. Quinn, the operator of this place, says hello and
shows you what "loading" means by building something out of nothing. Then it is your turn: ask
Quinn, in your own words, for an interconnection simulation. A miniature city materializes
around you. Its five districts cannot reach one another. Carry threads between them until
everyone can reach everyone, see how few it takes, then send the whole city away and stand in
the white again.

That is Genesis (Quest 000). When it is done, or whenever you like, ask Quinn for **the
Invisible City**. That is Quest 001, the first business adventure: you become the CTO of a
fictional company whose payments work but are less predictable than they would like, follow one
payment through the networks it crosses, look at the same city through the Lens, decide where to
spend a small amount of connection capacity, watch what your choice changes, and finish by
looking at it all as a seller would. It is described [below](#quest-001-the-invisible-city).

The world comes first. It is being built as a place where a lot is possible, and the Quests are
practical demonstrations of that. To see the range, choose **Take the tour** on the title
screen. Quinn drives, against a clock: a customer calls in ninety seconds, and in that time
their business arrives around you, a payment goes out of sight, the Lens shows who was next
door all along, one connection is made, a customer pushes back and is answered, and the film,
the papers and your trail go past. Space holds it; Escape leaves it. It ends in the Atrium,
where six plinths each carry one thing this place can do (a simulation, a film, files to take
away, a practice conversation, a page shown inside the world, and a trail of your visit), and
from there everything is yours to open at your own pace.

## If you are judging this as sales enablement

This branch answers the eight things that would stop a head of enablement from putting it in
front of sellers. What was built, and where to look:

| What would stop you | What is here now | What it still needs from people |
| --- | --- | --- |
| The conversation is the skill, and it was a sample | A **practice room**: three customers who push back, typed or picked lines, an ending that says which of five elements you touched and how you met each objection. **Practise a conversation** on the title screen goes straight there | Sellers to try it |
| It maps to nothing a seller can sell | A **debrief** that sets what the simulation showed beside six real offerings, with what to ask and what to verify. Marked draft | A product expert to sign it |
| The scenario is the easy case | The harder ones are customers in the practice room: three clouds and a carrier's private link, a finance director asking what it costs, "prove it" | A second 3D simulation, if wanted, is a build |
| It measures nothing | Completion and the elements practised are reported to a learning system that launches it (SCORM 1.2 and 2004). `npm run scorm` makes the package. No scores | Import into the real system |
| Nobody has tested it | A pilot protocol, two briefs and a blind scoring sheet ([docs/PILOT.md](docs/PILOT.md)); every line of text in one document for review ([docs/review/CONTENT_REVIEW.md](docs/review/CONTENT_REVIEW.md)); `npm run check:access` | Running the pilot; real devices; a screen reader |
| It cannot scale without a developer | A practice customer is one file; `npm run check-content` says what is wrong with it in plain words ([docs/AUTHORING.md](docs/AUTHORING.md)) | A second simulation still needs one |
| It is not cleared | An **enterprise build** with no outside voice, no speech input and a policy that stops it talking to anywhere else; the brand name is one setting ([docs/CLEARANCE.md](docs/CLEARANCE.md)) | The reviews themselves, a private repository, approved hosting |
| Novelty, then nobody comes back | The five-minute practice is one click from the title and can be linked to (`?go=practice&customer=calder-architect`) | Whether anyone does come back: the pilot asks |

> **Status: working concept.** Not an approved product, brand or deployment. All content is
> synthetic. The name and any company association are placeholders pending rights and brand review.
> See [docs/DECISIONS.md](docs/DECISIONS.md) for what is decided, assumed and still open.

The creative source of truth is the
[Design Bible v1.0](docs/Equinix_QuestWorld_Design_Bible_v1.0.md) as amended by
[Refinement 1.1: The Canvas](docs/QuestWorld_Design_Bible_Refinement_1.1.md). Where they differ,
the refinement wins. Quest 001 follows the owner's Quest 001 experience and build brief (v1.1),
which is not in this repository.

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
| `npm test` | Unit tests: quest rules, the Quest 001 scenario model, the companion gateway, request understanding, program loading, navigation, settings, voice coverage |
| `npm run smoke` | Plays Genesis and Quest 001 through in a headless browser and checks the results (needs Playwright; see the top of `scripts/smoke.mjs`) |

## How to play

The main way to make something happen is to ask Quinn for it.

| Input | Action |
| --- | --- |
| `T` or `/` | Ask Quinn for something, in words. Suggestions appear above the box |
| `V` | Say it instead of typing it (only if you have switched spoken requests on) |
| Drag (mouse or touch) | Look around |
| Scroll, pinch, or `O` | Raise or lower the view: eye level, higher up, from above. `-` and `=` (or Page Up and Page Down) move it a step at a time; the **View** button does the same |
| `W` `A` `S` `D` | Walk |
| Arrow keys | Walk and turn, keyboard only |
| `E`, `Enter` or click | Interact with what is in front of you |
| Click something far away | Walk to it |
| `Q` | Call Quinn. Each call gives a slightly stronger hint |
| `G` | Walk me to the next place of interest |
| `L` | The Lens on or off (Quest 001, once Quinn has offered it) |
| `M` | Sound on or off |
| `Esc` | Menu: volume, reduced motion, larger captions, quiet Quinn, spoken requests, leave |

Things Quinn understands, however you phrase them:

- "Load the interconnection simulation", "show me the city"
- "Load the colonnade", "give me somewhere to stand"
- "Load the Invisible City", "show me what you found", "the first quest"
- "Clear it away", "take me back to the white", "unload"
- "Clear the threads", "start over", "start it again"
- In the Invisible City: "send a payment", "turn on the Lens", "show me the cloud provider",
  "what if we connected the payment processor?", "step back"
- "What can you load?"
- "I'm stuck", "give me a hint"
- "Be quiet", "come back"

If Quinn does not understand, Quinn says so and nothing changes.

**The view.** You start at eye level. When something arrives, the view rises by itself to take
it in (higher for the Invisible City than for the miniature city) and a ring and arrowhead on
the floor show where you are standing and which way you face. It comes back down when the thing
is cleared away. You can walk and look around at any height, and the moment you set a height
yourself it stays where you put it. "Raise the view for me when something arrives" in the menu
turns the automatic part off.

**Reading.** What you are looking at is described on a card at the side of the view (on a
narrow screen, a sheet above Quinn's captions). Its button shows the key that presses it. The
name tag of the thing the card is about gets a dark outline, so you can see which one it is.

**Not losing your place.** If you are part-way through the Invisible City and ask for it to be
cleared, restarted or replaced, you are asked first, and "Stay here" has the focus. Inside the
Invisible City "the city" means the one around you; the miniature one is "the small city". If
the page reloads part-way through, the title screen offers "Continue the Invisible City,
chapter N of 7" and takes you straight back with what you had looked at and connected.

**The story.** Each Quest is told in chapters. A Quest opens with a title card, and the three
things Meridian's CTO realizes and the ending are cards too; they take no input, nothing waits
for them, and none goes up while something is moving that you are meant to watch. A chapter
that turns part-way through is not a card: the line at the top left ("Chapter 2 of 7 · Follow
the payment") changes and is marked for a moment.

**The guided demo.** The title screen also offers **Guided demo**: the Invisible City with the
walking done. You stay where the city reads best, each thing is shown to you in turn, and you
only click: the button on a card, the pill at the bottom that says the next step, or any
building to look at it. Which connection to make is still your choice. It ends without typing
("Finish the demo"), or press `T` to answer Quinn in your own words. About three minutes.

**The tour.** The title screen offers **Take the tour**: ninety seconds with Quinn driving and
a clock counting down to a customer's call (Space holds it, Escape leaves it). It ends in the
Atrium. Inside, you can also ask Quinn for the Atrium directly ("show me what is possible",
"give me the tour"), which brings it without the run. Six plinths stand in an arc. Click any of them, or use the pill at the bottom ("Start the tour", then "Next: ...")
and Quinn takes you round in order. The view turns to the one you chose; you are not walked
anywhere. Each opens a sheet at the side that says in words whether it is **working** or a
**sample**:

| Stop | What it does here | |
| --- | --- | --- |
| Simulations | Steps into the Invisible City, in its guided form | Working |
| Screening room | Plays a 40-second film captured from the simulation itself, with captions, silent | Working |
| Library | Two one-page PDFs to download, written from the invented Meridian scenario | Working |
| Conversation room | A short scripted exchange with Meridian's CTO; each ending says what the opening did, and nothing is scored | Sample: a live version would listen and answer in a voice |
| Window | A page shown inside the world without leaving it | Sample: the page is one of QuestWorld's own |
| Your trail | What you opened and noticed in this visit, with a copy to download | Working, and kept only while the page is open |

`Esc` closes the sheet. The tour keeps no place in the browser.

The **Actions** button (top right) lists everything that can be done right now as ordinary
buttons, including each request to Quinn, so the experience can be completed without typing,
speaking or any spatial skill.

Useful address parameters: `?quality=high|medium|low` fixes the render quality instead of adapting;
`?debug` exposes a small diagnostics object (`window.__qw`) used by the smoke test.

## Quest 001: The Invisible City

**To play it:** press Enter at the title, then press `T` and ask for "the Invisible City" (or
pick it from the suggestions, or from **Actions**). It can be asked for at any time, with or
without finishing Genesis first. It takes about ten minutes. **To replay:** ask Quinn to "start
it again". **To leave:** ask Quinn to "clear it away"; you are back in the white, and Genesis
carries on where it was.

Everything in it is invented. Meridian Financial, its partners, the two connections it can
afford and the Lens itself are fictions made for this exercise. Nothing in it is a claim about a
real company, footprint, product, price or performance figure.

The premise: tonight you are Meridian's CTO. Payments work, but less predictably than anyone
would like, and tomorrow the board will ask you where the payments actually go.

| Chapter | What happens | What you do |
| --- | --- | --- |
| Before it starts | The empty Canvas and Quinn | Ask for the Invisible City |
| 1. Meridian Financial | A white city arrives around you and the view rises to take it in | Walk to the tall tower and look at it (`E`) |
| 2. Follow the payment | A payment request leaves your tower. Between two networks that are not yours it goes faint and grey: out of your sight | Send a payment request; look at one of the networks |
| 3. Something is hidden | Quinn goes and stands over the building next door | Wait for the offer |
| 4. The Lens | The same buildings, now with names, and dashed lines for what could be connected. *"I never knew we were this close."* | Press `L`; look at the payment processor and one other |
| 5. Two connections | Two connections are affordable; the board asked about payments | Open a building's card and connect it; change your mind freely |
| 6. The city answers | Send the payment again. On a direct link it stays in plain sight the whole way. *"Why aren't we already connected?"* then *"What else could we make possible?"* | Send, compare with the old way, look at what you connected |
| 7. See like a seller | The view pulls back and the picture widens to many customers. Quinn asks how you would open the conversation | Press `T` and answer in a sentence or two |

A few things that are deliberate:

- **Three realizations carry it**, and each is shown as the CTO's own thought at the moment it
  is earned: "I never knew we were this close", "Why aren't we already connected?", "What else
  could we make possible?".
- **The drama is about what can be seen, not about speed.** The payment travels at the same pace
  on every route. On the existing one it passes out of sight between other people's networks,
  and Quinn says there is nothing wrong with those networks: you just cannot see inside.
- **Nothing is marked wrong.** Connecting the cloud or the AI provider is a real connection with
  its own use. It simply does not change how payments travel, and Quinn says so.
- **No invented numbers.** A route is shown as the steps it passes through, never as
  milliseconds, percentages or savings.
- **You make the connections.** Quinn can show, preview and explain, but cannot connect or
  remove anything; that takes your confirmation on the card.
- **The last question is not a quiz.** Your answer is compared, in the page, with five things a
  good opening tends to contain (the business need, what it depends on, a connection to
  explore, what it could change, what must be verified). Quinn replies with one thing to add,
  you can mark the list yourself, and the words you typed are not kept.
- **The whole Quest works without sound, speech or any external service.**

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
- **Loading and unloading an interactive simulation.** Four programs can be loaded: the Invisible
  City (Quest 001, above), the Atrium (the tour of what is possible, above), the Colonnade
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

One thing was generated with an external service: Quinn's voice (ElevenLabs, a stock library
voice, not a clone of anyone), as two audio files, one per Quest. It is a concept asset,
recorded with its source in [public/assets/manifest.json](public/assets/manifest.json), and the
experience runs without it. Every line she says is recorded, including the Atrium and the tour
at speed (added on 2026-12-06 with the owner's approval); none has been checked by ear.

Nothing in the Atrium was generated by an outside service. The film is frames of the simulation
itself, captured by `npm run film`; the two PDFs are printed from `content/handouts/` by
`npm run handouts`.

Not in this milestone: a customer played by a language model (the practice customers are
scripted, and say so), a second 3D simulation, a live (freely conversational) Quinn, a follow camera or cinematic
staging for Quest 001, more Quests, VR, approved hosting, analytics. See
[docs/DECISIONS.md](docs/DECISIONS.md).

## How it is organised

```text
docs/                  Design Bible v1.0, Refinement 1.1, decision log, extension guide
src/core/              Engine loop, input, player, interactions, quest runtime, settings, events
src/world/             The Canvas: floor, sky, light, reflection, the shared materialization effect
src/programs/          What can be loaded: the program host, the Colonnade, the city simulation,
                       the Atrium, and the Invisible City (src/programs/meridian)
src/tour/              The tour: the Run (Quinn driving, against a clock) and the Atrium's six stops
src/practice/          The practice room: how a conversation runs and how a typed line is read
src/debrief/           The debrief: the simulation set beside the portfolio
src/learning/          What a learner did, and the SCORM reporter that tells a learning system
src/brand.ts           The company name, as one setting (VITE_BRAND)
src/profile.ts         Which build this is: the concept, or the enterprise build
src/operator/          Understanding a request, optional speech input, Quinn acting on it
src/companion/         Quinn's body, the scripted director, and the engine-controlled gateway
src/quests/000-genesis Quest 000 "First Light": manifest (data) and behaviour (code)
src/quests/001-invisible-city
                       Quest 001: the scenario and its rules (scenario.ts), manifest, behaviour
src/audio/             Spatial Web Audio, and playback of Quinn's recorded lines
src/ui/                Title, captions, the ask box, prompt, action list, menu, the quest
                       overlay (labels beside things, the inspect card, the legend), and the
                       sheet for a stop of the Atrium
public/assets/         Asset manifest, Quinn's voice, and the Atrium's film, captions and PDFs
content/handouts/      The source of the two PDFs in the Library
content/practice/      The practice customers, one file each. Add a file to add a customer
content/debrief/       The debrief's content, with its sources and its review status
tests/                 Unit tests
scripts/smoke.mjs      End-to-end browser test
scripts/film.mjs       Captures the Screening room's film from the running simulation
scripts/handouts.mjs   Prints the Library's PDFs
```

Commands beyond `npm run dev`, `npm test` and `npm run smoke`:

| Command | What it does |
| --- | --- |
| `npm run check-content` | Checks the practice customers and the debrief, in plain words |
| `npm run review-pack` | Writes every learner-facing line to `docs/review/CONTENT_REVIEW.md` |
| `npm run build:enterprise` | The build with no outside voice, no speech input and a content security policy |
| `npm run check:enterprise` | Builds that, plays it, and checks every request it makes |
| `npm run check:access` | Accessibility audit, a keyboard-only run and a touch run |
| `npm run scorm` | Packages the build for a learning system (SCORM 1.2) |
| `npm run pilot-kit` | Prints the pilot's scoring sheet |
| `npm run licences` | Writes `docs/THIRD_PARTY.md` from what is installed |

To add a program, a Quest, recorded voice or a live companion, read
[docs/EXTENDING.md](docs/EXTENDING.md). To write a practice customer or change the debrief, read
[docs/AUTHORING.md](docs/AUTHORING.md).

## Privacy and data

The prototype only fetches its own static files from wherever it is hosted. It has no backend
and collects nothing. Two things are stored, both in the browser's local storage and nowhere
else: the player's own preferences (volume, mute, reduced motion, caption size, quiet Quinn,
whether spoken requests are allowed, whether the view rises by itself), and the player's place
in one unfinished Quest (which chapter, what was looked at, what was connected), so that a
reload does not lose it. That place is replaced as you go and removed when the Quest is
finished or cleared away, when you leave from the menu, or after twelve hours. What you ask Quinn is matched against a short list in the page and is not stored
or sent anywhere. The same is true of the answer you give at the end of Quest 001: it is read
once, in the page, to see which of five elements it touches, and then discarded. The trail in
the Atrium is a list held in the page's memory: it is never written to storage, the copy you
can download is made in the page, and it is gone when the page closes or you leave. What you
type in the practice room is matched against word lists in the page and kept only until the
conversation is closed; your call notes are yours to download and are not sent.

**If a learning system launched the page**, and only then, it is told whether you completed
the course, which parts you did, which of the five elements your practice touched, and how
long you spent. No score and none of your words. The title screen says so when it applies.
[docs/LEARNING_RECORD.md](docs/LEARNING_RECORD.md) lists every field, and
[docs/CLEARANCE.md](docs/CLEARANCE.md) lists everything a reviewer would ask.

**Spoken requests are off by default.** They use the browser's built-in speech recognition, which
in most browsers sends the audio to the browser maker's service to be turned into text. The
microphone is used only after you agree to that in plain words, only while you have pressed
Speak (the button shows it is listening and stops it), and typing always works instead. Whether
this is acceptable for company use is an open decision; see [docs/DECISIONS.md](docs/DECISIONS.md).
