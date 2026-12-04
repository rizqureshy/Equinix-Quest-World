# Decision log

A concise record of assumptions, deviations and open questions for the Genesis milestone.
"Decided here" means decided for this prototype so that work could proceed; it does not mean
approved. The Design Bible's own decision register remains the authority, as amended by
[Refinement 1.1](QuestWorld_Design_Bible_Refinement_1.1.md).

On 4 December 2026 the owner redirected the creative identity from a dark futuristic city to an
infinite white space in which things are loaded and unloaded on demand. The first build (a
night-time plaza, a skyline, an "awakening") was removed, not kept as an alternative. Decisions
that only concerned it are gone from this list; the ones below describe what exists now.

## Decided for this prototype

### Foundations (unchanged by the refinement)

| # | Decision | Why | Revisit when |
| --- | --- | --- | --- |
| 1 | Three.js, TypeScript and Vite; a fully static site with no server | Matches the Bible's proposal; nothing in Genesis needs a backend | A feature needs secrets (live voice) or identity |
| 2 | Look by click-and-drag, not pointer lock | The cursor stays free and nothing is captured, which is kinder to people new to 3D | Pilot shows people expect mouse-look; could become an option |
| 3 | Drag right turns the view right (game convention) | A choice had to be made; unverified with real users | First observed play sessions |
| 4 | Quinn speaks with pre-recorded lines and captions. Nothing is generated at run time | No keys, no latency, no cost per visit, and the same words every time. A tonal signature remains as the fallback | A live Quinn is approved |
| 5 | Captions cannot be switched off; their size can be changed | Voice must never be the only channel | A caption toggle is asked for |
| 6 | Quinn gives one unprompted nudge after about 40 seconds without progress, then waits to be asked | "Offers graduated hints; comfortable with silence; respects independence" | Pilot feedback on intrusiveness |
| 7 | Every companion action goes through `CompanionGateway`, including the scripted Quinn's | The same controlled door a live agent would use; the engine validates every identifier | Live agent integration |
| 8 | Only preferences are stored, in local storage. No progress, identity, requests or analytics | "The city remembers only what the experience and data policy require" | An approved data policy asks for more |
| 9 | The interface says "QuestWorld" only; no company name or logo | Name and marks are pending rights and brand review | Brand review |
| 10 | Quality adapts downward automatically (high, medium, low) from measured frame time | No settings screen needed; ordinary laptops settle on something smooth | Real device profiling |
| 11 | Guided movement turns the camera for the player | It only happens on the player's explicit request and any input cancels it; slower under reduced motion | Comfort testing |
| 12 | Quinn's voice is ElevenLabs' premade "Jessica" voice (model eleven_v4) | Chosen without a brief: warm, bright, conversational, and a stock voice, so no real person is cloned | The owner hears it |
| 13 | All of Quinn's lines live in one audio file with an index keyed by the line's text | One request instead of forty-six; a test fails if any line lacks a take | Lines are edited often enough to want per-line files |
| 14 | The world is built first; the first activity demonstrates it | Owner's direction: QuestWorld is a place where a lot is possible | Never |

### The Canvas (new with Refinement 1.1)

| # | Decision | Why | Revisit when |
| --- | --- | --- | --- |
| 15 | The world is one white floor and one white sky, fogged to the same white so no horizon line exists | "An infinite white alternate reality." The absence of an edge is what makes it read as infinite | Never |
| 16 | Shape comes from soft shadow and a subtle floor reflection, not from outlines or colour | On white, shadow is the only thing that gives objects weight | Real-GPU profiling of the reflection pass |
| 17 | No bloom, no glow. Red is a surface colour (lacquer, a line, a bead) | "Carefully considered red accents"; glow on white looks like a rendering fault and pulls toward the aesthetic we left | Never |
| 18 | Red is `#E5162B`, a working stand-in | No brand colour has been supplied or approved | Brand review |
| 19 | Everything loadable is a `Program`; a `ProgramHost` holds at most one and swaps them | The refinement's "loading and unloading different environments, simulations, exercises on demand". One at a time keeps every transformation readable | A design needs two programs at once |
| 20 | One materialization effect is shared by everything: a front moving outward from the player, objects rising as it passes, a thin red line at the frontier | The transformation is the signature interaction, so it should be one recognisable gesture, not a different trick per object | Never; tune it, do not multiply it |
| 21 | Loading takes about 4.6 seconds and unloading about 2.2. Under reduced motion both become a fade in place | Long enough to watch, short enough to ask again. Leaving should be quicker than arriving | Pilot feedback |
| 22 | A program is set down relative to where the player stands and faces when it is asked for | It materializes "around them", wherever they have wandered | Programs that need a fixed place |
| 23 | Quinn loads the Colonnade unasked, once, at the start | It shows that loading is possible before the player is asked to request something. After that Quinn only transforms the world when asked | Pilot shows it is unnecessary or too slow |
| 24 | The first Quest's city is a miniature on five plinths, not a place at street scale | The refinement: "an entire miniature city could materialize around them." At table scale the whole pattern of connections is visible at once | Quest 001 design |
| 25 | The exercise is open: any district can be linked to any other, links can be removed, and nothing is marked wrong | The directive forbids quizzes. The player discovers that four links through the Exchange do what ten direct links would; Quinn only remarks on what happened | Subject matter review |
| 26 | Districts have plain invented names (the Exchange, Harbour, Works, Archive, Garden) | Synthetic scenario; nothing maps to real products or customers yet | Subject matter review before Quest 001 |

### Quinn as operator (new with Refinement 1.1)

| # | Decision | Why | Revisit when |
| --- | --- | --- | --- |
| 27 | Quinn's body is a red lacquer sphere in two steel rings | The refinement's reference images; the one round, red, moving thing in a world of white planes | Character design review |
| 28 | The gateway gained `listPrograms`, `loadProgram`, `unloadProgram` and `resetProgram` | Quinn's new powers go through the same validated door as the old ones: the engine checks the identifier against its own list and the current state, and returns a result Quinn must wait for | Live agent tool design |
| 29 | Requests are understood by a small local phrase matcher, not a language model | No service, no key, no data leaves the page, and it works offline. It recognises eight kinds of request and says honestly when it does not understand | A live agent is approved; it replaces this one file |
| 30 | Asking is by typing (`T`), by tapping a suggestion, by the Actions list, or by speaking | The primary way to act is to ask, so asking must never depend on one ability or one device | Never |
| 31 | Spoken requests use the browser's own speech recognition, are off by default, and need agreement to a plain-language disclosure first | It is the only way to offer "natural voice requests" with no backend. In most browsers it sends audio to the browser vendor, so it cannot be silently on. See open item 4 | Policy decision by the owner |
| 32 | The microphone is used only while the player has pressed Speak; the button and Quinn both show listening; pressing again or closing the box stops it | Bible v1.0: explicit action, visible state, stop control | Never |
| 33 | Sound is spatial (HRTF): Quinn's voice comes from Quinn, a program is heard arriving where it arrives | Refinement 1.1 priority. The empty Canvas is nearly silent so that these are noticed | Listening tests |
| 34 | The interface is white, hairline and graphite, with three small buttons, captions and an ask box | "Avoid conventional dashboards, gaming menus and unnecessary visual clutter", while keeping the accessible controls v1.0 requires | Design review |

## Deviations from the Bible, and why

- **External generation services were used** on the owner's instruction (4 December 2026) before
  enterprise approval of those services. Only original, synthetic text and descriptions were
  sent. One generated file is in use: Quinn's voice. Two earlier files (a sculpted model and a
  paving texture made with Higgsfield for the first build) were retired with it and are no
  longer in the repository's working tree; the asset manifest records them.
- **The browser's speech recognition is an external service** in most browsers. It is not used
  unless the player switches it on after reading what it does (decision 31).
- **A hint path and a "walk me there" key** go slightly beyond "clues, not solutions". Both are
  opt-in and only the third and strongest hint draws a path.
- **Quest 001 is represented, not built.** The city program carries the first Quest's central
  idea (reach through a shared exchange) as an open exercise. Its story, roles and business
  mapping are not written.

## Not verified

- **Frame rate on real hardware.** Development ran in a cloud container with software rendering
  (about 5 fps, not representative). The scene is light, but no claim is made about corporate
  laptops until it is measured. The floor reflection draws the scene a second time; it is
  reduced at the medium tier and off at the low tier.
- **Sound and voice, by ear.** The audio graph runs without errors and the recorded lines load
  and are cut at silences, but nobody has listened to any of it. Quinn's voice, its level, the
  cut points and the spatial placement all need a human pass, preferably on headphones.
- **Spoken requests.** Speech recognition cannot run in the headless test browser. The consent
  flow, the listening state and the fallback messages are tested; actual recognition is not.
  Firefox does not offer it at all, in which case the Speak button is not shown.
- **Browsers other than Chromium, touch devices and screen readers.** Not tested.
- **Colour contrast and reduced-motion comfort** have not been reviewed by an accessibility
  specialist. A mostly white screen at full brightness may itself be uncomfortable for some
  people; there is no dimmer alternative yet.

## Open: needs the owner

1. **Repository visibility.** The GitHub repository is public, by the owner's choice for now
   (4 December 2026), so the prototype can be viewed in a browser. The Bible asks for a private,
   approved repository and review before wider sharing; revisit before a pilot.
2. **Name and branding** for anything shown beyond the core team, including the red.
3. **The Matrix as a reference.** It is used as an idea only (a white nowhere into which things
   are loaded). Nothing from the film is reproduced. Anything shown outside the team should
   describe the idea in its own words.
4. **Spoken requests and policy.** Keep the browser's recognition behind its disclosure, remove
   it, or replace it with an approved service.
5. **Quinn's voice.** A stock voice was picked to get started (decision 12). Keep, replace, or
   design a bespoke one.
6. **Review of the generated voice** and the service's terms before anything is shown beyond the
   core team.
7. **Hosting.** Replit is proposed, not approved. As a stopgap for owner review, a workflow
   (`.github/workflows/pages.yml`) can publish the build with GitHub Pages once Pages is switched
   on in the repository settings. That is a public URL with no access control; it is not a pilot
   environment.
8. **Subject matter review** before Quest 001 maps anything to real products or sales practice.
