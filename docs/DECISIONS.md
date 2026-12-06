# Decision log

A concise record of assumptions, deviations and open questions for Genesis and Quest 001.
"Decided here" means decided for this prototype so that work could proceed; it does not mean
approved. The Design Bible's own decision register remains the authority, as amended by
[Refinement 1.1](QuestWorld_Design_Bible_Refinement_1.1.md).

On 4 December 2026 the owner redirected the creative identity from a dark futuristic city to an
infinite white space in which things are loaded and unloaded on demand. The first build (a
night-time plaza, a skyline, an "awakening") was removed, not kept as an alternative. Decisions
that only concerned it are gone from this list; the ones below describe what exists now.

On 5 December 2026 the owner handed over the Quest 001 experience and build brief (v1.1) with a
storyboard, as the source of truth for Quest 001 and for the white world where it supersedes
older material. Decisions 35 onward record how it was built and where the build departs from it.
The brief and storyboard are kept out of this repository, by the owner's decision (see item 9).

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
| 8 | Only preferences are stored, in local storage. No identity, requests or analytics. (Since 5 December the place in one unfinished Quest is also kept there: decision 57) | "The city remembers only what the experience and data policy require" | An approved data policy asks for more |
| 9 | The interface says "QuestWorld" only; no company name or logo | Name and marks are pending rights and brand review | Brand review |
| 10 | Quality adapts downward automatically (high, medium, low) from measured frame time | No settings screen needed; ordinary laptops settle on something smooth | Real device profiling |
| 11 | Guided movement turns the camera for the player | It only happens on the player's explicit request and any input cancels it; slower under reduced motion | Comfort testing |
| 12 | Quinn's voice is the ElevenLabs library voice "Khadija - Warm, Youthful, Conversational" (model eleven_v4, directed `[warmly]`). It replaced the premade "Jessica" on 5 December | The owner heard Jessica and found it sharp and robotic. Three candidates were given the same lines and measured; this one had the least sibilance and the fullest low end. See decision 52 for what kind of voice it is | The owner hears it |
| 13 | Quinn's lines live in one audio file per Quest, with one index keyed by the line's text. The home Quest's file is always held; another is decoded only while its Quest is loaded | A few requests instead of over a hundred, and a long script does not sit in memory as uncompressed sound. A test fails if any line lacks a take or a take is unused | Lines are edited often enough to want per-line files |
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
| 29 | Requests are understood by a small local phrase matcher, not a language model | No service, no key, no data leaves the page, and it works offline. It recognises a short list of requests (thirteen kinds, five of them for Quest 001) and says honestly when it does not understand | A live agent is approved; it replaces this one file |
| 30 | Asking is by typing (`T`), by tapping a suggestion, by the Actions list, or by speaking | The primary way to act is to ask, so asking must never depend on one ability or one device | Never |
| 31 | Spoken requests use the browser's own speech recognition, are off by default, and need agreement to a plain-language disclosure first | It is the only way to offer "natural voice requests" with no backend. In most browsers it sends audio to the browser vendor, so it cannot be silently on. See open item 4 | Policy decision by the owner |
| 32 | The microphone is used only while the player has pressed Speak; the button and Quinn both show listening; pressing again or closing the box stops it | Bible v1.0: explicit action, visible state, stop control | Never |
| 33 | Sound is spatial (HRTF) for the world: a program is heard arriving where it arrives. Quinn's voice is the exception since 5 December: it leans at most a third of the way toward Quinn's side, eases back a little with distance, has its top rounded off and is never passed through the head model | Refinement 1.1 priority. A head model on a voice that is always moving made it thin and processed, which the owner heard as robotic; a companion's voice should simply be close | Listening tests |
| 34 | The interface is white, hairline and graphite, with three small buttons, captions and an ask box | "Avoid conventional dashboards, gaming menus and unnecessary visual clutter", while keeping the accessible controls v1.0 requires | Design review |

### Quest 001: The Invisible City (new with the Quest 001 brief)

| # | Decision | Why | Revisit when |
| --- | --- | --- | --- |
| 35 | Quest 001 is entered by asking Quinn for "the Invisible City". Genesis stays the home Quest: `QuestRuntime.enter` puts Quest 001 in force when its program loads and `leave` returns to Genesis when it unloads | The brief asks to build on the foundation and keep Genesis intact. In this world, choosing something is asking Quinn for it | There are enough Quests to need a way of choosing between them |
| 36 | The scenario's rules live in one small model (`scenario.ts`) with no rendering in it; the program only draws what the model says, and the Quest holds no rules | The brief: "use a deterministic simulation model separate from rendering". It is also what makes the rules testable | Never |
| 37 | Connecting and removing take the player's own confirmation on the inspect card. The companion gateway gained tools to inspect, toggle the Lens, replay a route, preview a connection, step back and pass on the reflection. It has no tool that makes or removes a connection | The brief: "consequential simulation actions require player confirmation". Leaving the tool out is stronger than checking a flag | A live agent design asks for a confirmed-by-player handshake |
| 38 | A route is shown as the places it passes through. The packet takes the same time over every segment, so three segments take three times as long as one | The brief forbids invented latency or savings. The count of steps is the only honest quantity the scenario has | Subject matter review supplies approved claims |
| 39 | The capacity is two abstract "connections", shown as two beads and in words. No currency | The brief: "abstract capacity credits, not real pricing" | Never |
| 40 | Before the Lens nothing but Meridian is named. With it, each building has a name, a kind of reach in words and its own mark (■ source, ◆ same facility, ◇ through the platform, ? needs verification, ○ on the existing route, ● connected). Lines are grey solid (today's route), red dashed (could be connected), red solid (connected) and grey dotted (needs verification), with a legend | "Never signal with colour alone"; the brief's legend requirement | Accessibility review |
| 41 | The Lens is offered by Quinn after the player has watched a payment and looked at one of the networks it crossed; `L` or asking turns it on, and it can be turned off again | The brief's order of discovery: the question comes before the instrument that answers it | Pilot shows the wait is unclear |
| 42 | The story moves on when the player sends a payment after connecting something, whatever they connected. Only the payment link changes the route; Quinn says plainly when a link is real but not on the payment's path | The brief: no punishment, do not reward the number of connections, "why does it matter" comes from consequence | Subject matter review |
| 43 | The city "awakens" in proportion to what was connected: the linked buildings light, and each gains one line saying what the link makes possible, worded as a possibility | The brief: the awakening reflects the player's choices and claims stay conditional | Subject matter review of the wording |
| 44 | The seller view adds a ring of anonymous building clusters with dashed lines between them, around the same city. The player does not move | "Meridian is one customer among many" without a camera move the player did not ask for | Cinematic staging is designed |
| 45 | The reflection is free text, compared in the page with word lists for five elements. Quinn replies with one thing to add (what must be verified, first). A panel lets the player mark the elements themselves. Only the set of elements is kept, and only until the Quest is reset | The brief: not a quiz, offer one improvement, do not retain reflection data by default. A word list cannot judge an answer, so the player has the last word | A live agent is approved, or a facilitator wants a different debrief |
| 46 | Quinn's Quest 001 lines are adapted from the brief's proposed script and recorded in the same voice | Deterministic scripted cues for the core beats, as the brief asks | The owner hears them |
| 47 | In the experience the instrument is called "the Lens", and the company is named once, in the line "You are an Equinix seller" | The brief calls it the Equinix Lens and casts the player as an Equinix seller, and also says the name and branding are conceptual and not cleared. This keeps the company name to the one place the story needs it | Brand review; it is a one-line change either way |

### The view, the story and the second voice (new on 5 December, after the owner played it)

| # | Decision | Why | Revisit when |
| --- | --- | --- | --- |
| 48 | The view has a height, from eye level (0) through an overview (0.5) to nearly overhead (1). Raised, the camera sits behind and above the player and looks down past them; a ring and arrowhead on the floor show where they stand and face. Scroll, pinch, `O`, `-`/`=`, Page Up/Down and a View button all change it | The owner: "we need a height as well for our viewer so we can have a top view of things". Walking and looking work the same at every height, so nothing is taken away | Comfort testing; touch devices |
| 49 | The world suggests a height and the player's own choice always wins. Each program declares the height it reads best from; the view eases there when it arrives and back to eye level when it goes, and rises further for the seller's wider picture and the finished miniature city. Once the player sets a height, suggestions inside that program are ignored. A menu setting turns suggestions off | The owner: a zoomed-out view "so the user do not have to do a lot of movement themselves but still free to roam". The brief forbids taking control unexpectedly, so the rise is slow (about a second and a half), happens only at moments when the world itself is changing, never turns the player, and snaps instead of gliding under reduced motion | Pilot shows the rise is unwelcome, or is missed |
| 50 | Looking is eased: the view follows the pointer over about a tenth of a second instead of instantly, and keyboard turning is slower | The owner found the camera jarring. The same change found a fault: the first instant of leaving eye level pointed the camera at the floor | Comfort testing |
| 51 | Each Quest is told in chapters, declared on the states that open them. A chapter is announced once, as a title card that fades in near the top for about five seconds, takes no input and blocks nothing. Cards keep the world's time (they wait while the menu is open), a chapter not yet announced is overtaken by the next so a card never trails the story, and the names in the world dim while one is read. Quest 001 also shows its three realizations as the CTO's own thoughts, each at the moment it is earned, and closes with an ending card. Quinn's script for both Quests was rewritten around a premise: the board will ask where the payments go | The owner asked for both experiences to be "more defined and slightly dramatic and story driven". Cards give the shape; the premise gives a reason to care. Nothing is unskippable because nothing waits | Pilot; subject matter review of the premise |
| 52 | The new voice is a stock voice from the ElevenLabs library's "professional" category: a voice artist's own voice, offered through the library. The first was one of the service's premade voices | It measured best of the three tried. Nobody's voice was cloned for this project. Whether a library voice of this kind is acceptable is for the owner and the pending review (open item 5); the premade "Sarah" was tested alongside and can be recorded instead | The owner decides |
| 53 | On the existing route the payment goes faint and grey between the two networks that are not Meridian's, and that stretch of the route is drawn broken. On a direct link it stays red and solid. Its pace is the same everywhere | The drama the brief allows is about visibility and choice, not speed: it forbids invented latency and forbids implying that other networks are bad. Quinn says "Nothing wrong with it. You just can't see inside" | Subject matter review |

### Layout, and not losing the player's place (new on 5 December, after the owner's second play)

The owner reported overlapping, crowded text and that "the program glitched and ended twice"
during the Invisible City. Two causes of the ending were found. Neither could be confirmed as
the one the owner saw, so both were closed.

| # | Decision | Why | Revisit when |
| --- | --- | --- | --- |
| 54 | Nothing on screen has a fixed place of its own any more. The top of the view is one grid (where you are, a tip, the controls) that sits in a row when there is room and stacks when there is not. The card for the thing looked at and the list after the player's answer are read in one column at the side, or as a sheet above the captions on a narrow screen. The `E` prompt is the top of the bottom stack. A title card starts below whatever the top row holds and keeps to the width the side column leaves. This replaces "the card sits beside the thing it describes" | Photographed at 1280, 760 and 390 pixels wide, the old layout put title cards on top of open cards, the status box under the buttons and tips, and the prompt across the middle of the scene. Fixed positions cannot be made safe for every window; a layout that reflows can | A designer reviews it |
| 55 | Name tags are placed each frame so that none covers another and none runs off the side: nearer things keep their place and a tag that would cover one is lifted clear. Tags hide while a title card is read. The tag of the thing whose card is open gets a dark outline | Tags touched and stacked from above, and showed through title cards | Many more named things |
| 56 | When the view is raised, the whole picture slides up by at most an eighth of its height so that the ring marking where the player stands is not behind the captions. The allowance for the captions is fixed, so the picture does not move when Quinn speaks | The ring is how the player knows where they are from above | Comfort testing |
| 57 | The player's place in one unfinished Quest is kept in the browser: the state, what was looked at and connected, and which of Quinn's once-only lines were said. Nothing typed or spoken, no reflection, nothing identifying. It is rewritten as the player goes and removed when the Quest is finished or cleared, on leaving from the menu, or after twelve hours. On the title screen it becomes "Continue the Invisible City, chapter N of 7". Everything read back is checked against the scenario's own rules | Every update published to the owner's test page reloads a page that is open, and a reload used to mean starting again from the empty Canvas. The same is true of an accidental refresh. This widens decision 8, which the owner should accept or reverse (open item 12) | The owner, or a data policy, says otherwise |
| 58 | Clearing away, replacing or restarting a Quest that is part-way through is asked about on screen first, by whatever route it was requested; nothing happens until the player answers, the safe answer has the focus, and Quinn says nothing until it is done. A Quest that is untouched or finished is not asked about | The brief: consequential actions need the player's confirmation. One mistaken word used to end the Quest with no way back | Pilot |
| 59 | A request is understood with regard to where the player is. Inside the Invisible City, "city", "simulation" and "exercise" mean that city; the miniature one is asked for as "the small city" or "the interconnection simulation". Words such as close, end, leave, clear and remove take the world away only when they are nearly all that was said, are said of the whole place ("end this"), or name a program | "Show me the whole city" inside the Invisible City loaded the other city in its place, and "the end of the route" cleared the world | A language model replaces the word lists |
| 60 | Where a title card and the sheet would land on each other, which happens on a phone when the sheet is tall, the sheet steps back for the few seconds the card is up and returns when it has gone; the card arrives a moment after the sheet has left. A name tag that would sit under the sheet or hard against it is left out, and tags return only once a card has finished leaving | Photographs of a phone-sized view showed a chapter title and the ending drawn over the list of five things. A card lasts seconds and cannot be operated; the sheet can wait | A player misses a card they had just opened |
| 61 | Coming back to a kept place does not undo a request for quiet: Quinn stays back until called, and the chapter is still announced on screen | The full test run caught the resume calling Quinn over although the player had asked for quiet | Never: it is the player's setting |
| 62 | A chapter that turns part-way through a Quest is no longer a card in the middle of the view. The Quest's line of status at the top left changes and is marked for about three seconds (ink, with a rule drawn under it), and a screen reader is told. Where there is no line of status, in Genesis, it is one small line under the controls. A Quest's opening, the three realizations and the ending are still cards, and none goes up while a payment is travelling, the Lens is sweeping, the wider picture is arriving or a program is loading: they wait until it has finished. This amends decision 51 | The owner, after playing: the title appears as the payment is sent, and it distracts from the animation it is about | The owner finds the realizations in the way too |
| 63 | The title screen offers a guided demo of the Invisible City. The player is not moved: they stay where the city arrived, which is where it reads best, and the story shows each thing in turn (Meridian, a network the payment crossed, the building next door, one other). The player clicks to send, to turn on the Lens, to look at any building, to connect, to step back and to finish. Which connection to make is never decided for them, and nothing is connected for them. It can be finished without typing; answering in words is still offered. It keeps no place in the browser and leaves a kept place alone | The owner asked for a version that is walked through automatically, where they are simply clicking and connecting. A first version strolled the player to each thing; the view it produced was hard to read, so the player stays put | The owner wants to be walked there after all |
| 64 | The pill that says what `E` would do is now a control: clicking it does the same thing | It said "or click" and could not be clicked. The demo depends on it | Never |

## Departures from the Quest 001 brief

- **The view rises by itself at four moments, and nowhere else** (decision 49): when a program
  arrives, when it leaves, when the miniature city is finished, and when the player steps back
  to see like a seller. It never turns the player, it stops as soon as they choose a height, and
  it can be switched off. There is still no follow camera and no cinematic that takes control.
- **A premise the brief does not contain**: "tomorrow the board will ask where the payments go".
  It is invented, like the rest of the scenario, to give the first chapter a reason to matter.
- **The three realizations are put on screen as the CTO's thoughts.** The brief calls them the
  emotional spine and leaves how they arrive to the build.
- **No `confirm_connection` tool for the companion** (decision 37). The player confirms.
- **The reflection is checked by word lists, not understood** (decision 45). It will miss good
  answers phrased unusually and accept poor ones that use the right words.
- **Quinn's existing ElevenLabs Agent is not used.** The brief allows it for optional contextual
  questions "if available". Nothing here connects to a live agent; Quinn is scripted and
  answers a fixed list of requests. Whether to add one is open item 10.
- **"The Lens", not "the Equinix Lens"**, in what the player sees and hears (decision 47).
- **Scene 1 is the existing arrival.** There is no separate opening for Quest 001; it starts
  from the Canvas, when asked for.
- **The storyboard's exact compositions are not reproduced.** It was read as a narrative, as the
  handoff asks.

## Deviations from the Bible, and why

- **External generation services were used** on the owner's instruction (4 December 2026) before
  enterprise approval of those services. Only original, synthetic text and descriptions were
  sent. One generated asset is in use: Quinn's voice. It was recorded in three sessions (two on
  4 December, and the Quest 001 script on 5 December after the owner said to), then recorded
  again in full on 5 December with a different voice after the owner found the first one sharp
  (decisions 12 and 52). Two earlier files (a sculpted model and a
  paving texture made with Higgsfield for the first build) were retired with it and are no
  longer in the repository's working tree; the asset manifest records them.
- **The browser's speech recognition is an external service** in most browsers. It is not used
  unless the player switches it on after reading what it does (decision 31).
- **A hint path and a "walk me there" key** go slightly beyond "clues, not solutions". Both are
  opt-in and only the third and strongest hint draws a path.
- **The company name appears once in the interface** (decision 47), where decision 9 says it
  does not. Decision 9 still holds everywhere else.

### The Atrium: what this place can do (new on 5 December, at the owner's request)

The owner asked for a demonstration of the possibilities: "Welcome to the Equinix Quest World,
let me take you what is possible here: simulations, training videos, downloadable assets,
conversational trainings with a built-in browser". The owner approved a plan in which every
part is honestly labelled, and chose to capture the film from the simulation.

| # | Decision | Why | Revisit when |
| --- | --- | --- | --- |
| 65 | A fourth program, the Atrium: six plinths in an arc, each with a small white emblem and one red part, for a simulation, a film, files, a conversation, a window and a trail. It is reached from the title ("See what is possible") or by asking Quinn. It holds no content; the tour does | The owner's request. A place to stand and look at the range, in the world's own language, rather than a menu | More than about eight stops |
| 66 | Every stop says in words whether it is **working** or a **sample**, on its name tag and on its sheet, with a sentence saying exactly what is real. The mark beside it is filled or open, so it is not colour alone. The conversation and the window are samples | Nobody should take a sample for a product, and nothing here may imply an approved service | Never |
| 67 | The film in the Screening room is frames of the simulation itself, stepped one at a time and encoded (`npm run film`): 40 seconds, silent, with a captions track. Nothing was generated and no outside service was used | The owner chose this over a generated film. It is free, it is exact, and it can be remade whenever the simulation changes | Narration is approved |
| 68 | The two PDFs in the Library are printed from pages in `content/handouts/`, written from the invented Meridian scenario. They repeat the brief's cautions (verify before promising; a shorter path is not a measured result) and state at the foot that everything in them is invented | Downloadable material was asked for. Real collateral may not be used | Real, reviewed material is supplied |
| 69 | *(Superseded by decision 76.)* The practice conversation was a fixed tree of seven turns with an invented CTO. Each ending is one sentence saying what that opening did. Nothing is scored, counted or kept | The Bible: no quizzes. A live conversation needs decisions that have not been made (open item 10) | A live Quinn is approved |
| 70 | The window shows a page that ships with QuestWorld, inside its own style scope. It does not load outside sites | Most sites refuse to be shown inside another page, and loading an arbitrary one would send a visitor's address to a third party. It is labelled a sample for that reason | An approved internal page is named |
| 71 | The trail is a list in the page's memory: stops opened, realizations reached, a Quest finished. It is never stored, and the copy to download is made in the page | Decision 8. A record of a visit is the first thing that would become telemetry if it were kept | The owner approves keeping progress |
| 72 | Opening a stop turns the view to it, a little past it where the sheet takes the side of the screen. It does not walk the visitor, and any input of their own stops the turn | With six things in an arc, the sheet would otherwise cover the one it is about. The turn answers the visitor's own click; it is not a camera taking control. This is the one place the view is turned for the visitor, which decision 49 otherwise rules out | Anyone finds it disorienting |
| 73 | A new line of Quinn's is a caption only until the owner approves recording it, and is named in a unit test as awaiting a recording so that no other line can go unrecorded unnoticed. The list is empty since decision 93 | Generated voice is a paid asset and needs the owner's approval each time | Never: the rule stands for the next new line |
| 74 | "Equinix" stands above "QuestWorld" on the title screen and the Atrium is introduced as "Equinix QuestWorld", by the owner's statement on 5 December ("This is Equinix Quest-World"). The line "Working concept with synthetic content. Not an approved product or deployment" stays on the title screen, and the handouts and the trail say the same | The owner named it. Brand and rights review is still the owner's to arrange (open items 2 and 11) | Brand review |
| 75 | The engine can be held still and stepped by an exact amount of time from the diagnostics object (`?debug` only). The film is made this way | A film captured in real time under software rendering would be five frames a second | Never |

### Ready to be judged as enablement (new on 5 December, on the branch `claude/enablement-ready`)

The owner asked for a full development of the eight things that would stop a head of
enablement. Each row is one answer, with what it does not answer.

| # | Decision | Why | Revisit when |
|---|---|---|---|
| 76 | The Atrium's scripted sample is replaced by a **practice room**: three invented customers (a CTO, a network architect with three clouds, a finance director), each a tree of beats in a file, with objections in the middle and ways back from a wrong turn. The learner types what they would say or picks a line. The ending says which of the five elements the conversation touched and what each answer to an objection did. Nothing is scored | The conversation is the skill; the simulation is the setup. The first version had the proportions the wrong way round | A live customer is approved (78) |
| 77 | A typed line is matched to one of the moves on offer by word lists in the page (`src/practice/understand.ts`), with a guard so that "I cannot guarantee that" is not read as a promise. Nothing typed leaves the browser. It will sometimes misread; when it cannot read a line at all the customer says so in character and the learner can pick | It needs no service, no key and no decision about where a seller's words may be sent. It is honest about being a script: the stop says "the customer is scripted" | A reviewed language model is available behind a server |
| 78 | A **live customer is not built**. The seam is: anything offering `lines`, `options`, `say` and `summary` can stand where `Practice` stands (EXTENDING.md) | It needs a server to hold a key and an approved outside service. Both are the owner's decisions (open item 10) | Those decisions are made |
| 79 | The **hard cases live in the practice room and the debrief, not in a second 3D world**: several clouds, several cities, "why not the cloud's own private link through my carrier", "what does it cost", "prove it", a buyer who is not a CTO | The simulation's world and stages are code, and a second one is weeks of building and testing. A conversation is where those cases are actually met | A second simulation is commissioned |
| 80 | A **debrief** sets what the simulation showed beside the real portfolio: six offerings, each with what it is, when it fits, what to ask and what to verify first. It was written from the company's public pages, is marked "Draft, not reviewed by a product expert" on screen and on paper, and carries no prices. It is offered when the simulation ends and from the Simulations stop | A seller cannot sell "a shorter way". The plain words were right for the simulation and are not enough afterwards | A product expert signs it: `status`, `reviewedBy`, `reviewedOn` in `content/debrief/portfolio.json` |
| 81 | **Completion is recorded, and reported to a learning system that launched the page** (SCORM 1.2 and 2004). Completion is: the simulation finished and one practice conversation played to an end. Reported: completed or not, the four parts, the five elements touched, time. Never a score, never pass or fail, never words. If nothing launched the page, nothing is written anywhere. The learner is told on the title screen | Enablement cannot fund what it cannot count. This **widens decision 8** ("nothing stored") and departs from the Bible's "no telemetry by default"; it was done because the owner asked for it, and it is the least that makes completion reportable | Privacy review; or the owner wants a different rule (`REQUIRED`, one line) |
| 82 | The company name is **one setting** (`VITE_BRAND`, default "Equinix"). A build with it empty shows no company name and no debrief | Brand review has not happened (open items 2, 11). One setting can be changed in a minute; a name written into forty files cannot | Brand review |
| 83 | An **enterprise build** (`VITE_PROFILE=enterprise`) leaves out the generated voice and spoken requests, and carries a content security policy that lets the page talk only to where it was served from. `npm run check:enterprise` builds it, plays it and checks every request | The two unreviewed outside services are exactly what a security review would stop on. Quinn is captions in that build | The voice and speech input are cleared |
| 84 | **Practice customers are picked up from `content/practice/` without touching code**, and `npm run check-content` says in plain words what is wrong with one. The first run of the check found five offered lines that, typed back, were not understood as themselves; they were fixed | Content designers have to be able to add a customer. A check that speaks their language is what makes that safe | Never |
| 85 | Every learner-facing line is written to one document for reviewers (`npm run review-pack`), and CLEARANCE.md says what data exists, where it goes and what each review is asked to decide | Nobody can sign what they cannot read in one place | Never |
| 86 | A **pilot kit**: a two-week protocol for 8 to 12 sellers with a waiting group, two invented briefs that are not in the course, and a one-page blind scoring sheet against the five elements. Its thresholds are proposals to be fixed before it starts | It is the cheapest honest test of whether what a seller says changes | The pilot is run |
| 87 | A third way in on the title screen goes **straight to the practice room**, and a link can name a customer (`?go=practice&customer=calder-architect`). The link puts focus on the button and starts nothing by itself | Immersive training is used once. The part worth coming back to before a real call is five minutes with a customer, not a walk through a tour | Repeat use is measured in the pilot |
| 88 | An automated accessibility audit (axe-core, WCAG 2.1 A and AA), a keyboard-only run and a touch run on a phone-sized screen are a command (`npm run check:access`). The first run found that the conversation's transcript could scroll but could not be reached by keyboard; fixed | A floor, so that regressions are caught. It is not a review by people who use assistive technology | An accessibility specialist reviews it |
| 89 | **The world is authored, not generated on request.** Experiences are designed and built in advance, here in the development environment, and Quinn loads them. A learner asking for an arbitrary thing and having an AI form it live is not a goal | Decided by the owner on 6 December 2026: the platform's worth is refined, controlled experiences, not behaving like a generation tool. It also keeps product content reviewable before anyone sees it | The owner says otherwise |
| 90 | **The tour is a run against a clock.** "Take the tour" on the title screen starts ninety seconds in which Quinn drives: the customer's business arrives, a payment goes out of sight, the Lens, one connection, the wider picture; then a practice conversation plays itself to its ending, the debrief opens, and the film, the papers, the page and the trail go past. A clock counts down "until the call", the world moves at one and a half times its usual speed, and it ends in the Atrium with everything free to explore. Everything it does is a call a visitor could make themselves, made sooner | The owner asked for "a high speed, high stakes demo where Quinn takes you on the tour". The first tour (decision 65) was a quiet gallery to click through: accurate, and not that. The stake is a seller's own: someone is about to call | The owner has watched it |
| 91 | In the Run the view turns and changes height without the visitor doing it. It never walks them anywhere, turns slowly (under four degrees a second), can be held with Space or the Pause button and left with Escape or the Skip button at any moment, and with reduced motion on it does not turn at all and changes height at once | The Quest 001 brief says "no forced flying camera" and "never require an unskippable long cinematic". This is a tour the visitor chose from the title screen, not a Quest, and it keeps to the second of those to the letter | Anyone finds it uncomfortable |
| 92 | Being shown is not doing. A conversation the Run plays, a debrief it opens and stops it passes are not written to the trail, the learning record or the browser, and Quinn says each stop afresh afterwards | Otherwise ninety seconds of watching would report a practice conversation as done to a learning system | Never |
| 93 | **The Atrium and the Run are recorded** (2026-12-06, on the owner's "go ahead"): 29 lines in ten takes, once each, same voice and service as the rest, 1,533 credits. The Atrium's 14 lines are directed `[warmly]` like everything before them. The Run's 15 are directed `[briskly, with quiet urgency]`: they come out about a fifth lower in pitch and a little quicker. One of them ("That was the easy part. Now someone has to say it.") came out hushed, close to a whisper. The new lines' sibilance is held to what the 120 earlier lines carry, by turning the top of the voice down only in the moments it exceeds that; the earlier lines are untouched. The second line of the Run now starts 0.6 s later so the first can finish, and a unit test fails if any recorded Run line would be cut off by the next | The Run is meant to be urgent and was silent. A different direction for it was a judgement made without hearing the result | The owner listens and wants the Run read differently: re-record its five takes (about 800 credits) |

## Not verified

- **The layout on real devices.** It was photographed in headless Chromium at three window
  sizes through the whole of Quest 001, and those pictures were looked at. It has not been
  seen on a phone, in Safari or Firefox, with large captions switched on at a narrow width, or
  with a long request typed into the ask box.
- **The Atrium, by eye and by hand.** It was photographed at three window sizes and the long
  test opens every stop, plays the film for a moment and fetches both downloads. The film was
  watched as a sheet of stills and seen playing in the sheet in headless Chromium, not watched
  through by a person, and not tried in Safari or Firefox. The PDFs were looked at as pictures;
  they have not been opened on a phone.
- **Everything on the enablement branch, with people.** No seller has played a practice
  conversation, no product expert has read the debrief, no manager has used the scoring sheet,
  and the SCORM package has not been imported into a real learning system (it was tested
  against a pretend one in the page). The word matching was tried on the lines offered and on
  a few dozen written for the tests, not on what real sellers type.
- **The enablement branch on real devices.** One browser engine (Chromium), three window
  sizes, and a phone emulated with touch. Not Safari, not a phone in the hand, not a managed
  laptop behind a corporate proxy, not a screen reader.
- **The Run, by eye.** It was played through in headless Chromium at a fixed step, its state
  checked every few seconds and fifteen moments photographed and looked at. Nobody has watched
  it at real speed on a real display, so whether ninety seconds feels urgent or merely fast,
  and whether the turning is comfortable, is not known.
- **The Run and the Atrium, by ear.** Quinn's 29 new lines (decision 93) were checked by
  measurement only: every cut sits in at least 0.16 s of silence, every line is at the same
  spoken level, the Atrium lines match the earlier ones in pitch and brightness, and each Run
  line ends before the next begins. Whether "briskly, with quiet urgency" sounds urgent or
  merely different from the Quinn of a minute earlier, and whether the one hushed line works,
  needs a person with headphones.
- **Which of the two causes ended the owner's session.** Both were reproduced and closed
  (decisions 57 to 59); the owner has not yet said which they saw.

- **Frame rate on real hardware.** Development ran in a cloud container with software rendering
  (about 5 fps, not representative). The scene is light, but no claim is made about corporate
  laptops until it is measured. The floor reflection draws the scene a second time; it is
  reduced at the medium tier and off at the low tier.
- **Sound and voice, by ear.** The audio graph runs without errors and the recorded lines load,
  but nobody has listened to the new recording. The 120 lines were cut from 43 takes at the
  silences between them, using the word timings the service returned; every cut sits in at least
  a fifth of a second of silence, and none was checked by ear. The new voice was chosen by
  measuring spectra, which shows it is less bright and less sibilant than the old one, not that
  it sounds right for Quinn. The direction `[warmly]`, the levels, the softer playback and the
  sounds that go with the title cards all need a human pass, preferably on headphones.
- **The raised view, by hand.** Its geometry is unit-tested and the smoke test changes height by
  key, button and wheel, but pinch on a touch screen is untested and nobody has yet judged
  whether the rise feels comfortable on a real display at a real frame rate.
- **Spoken requests.** Speech recognition cannot run in the headless test browser. The consent
  flow, the listening state and the fallback messages are tested; actual recognition is not.
  Firefox does not offer it at all, in which case the Speak button is not shown.
- **Browsers other than Chromium, touch devices and screen readers.** Not tested. The Quest 001
  card and legend are ordinary HTML with labels, but have not been heard through a screen reader.
- **Quest 001 with real people.** Whether the three realizations land, whether ten minutes is
  right, and whether the reflection prompt invites an answer are untested.
- **Quest 001's business content.** Written from the brief's synthetic scenario. No subject
  matter expert has reviewed the wording of what each connection "could" make possible.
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
5. **Quinn's voice.** Now a library voice chosen by measurement after the first was found sharp
   (decisions 12 and 52). Keep it, switch to the premade alternative that was tested, or design
   a bespoke one. It is a voice artist's library voice rather than a premade one, which the
   owner should decide on knowingly.
6. **Review of the generated voice** and the service's terms before anything is shown beyond the
   core team.
7. **Hosting.** Replit is proposed, not approved. A workflow (`.github/workflows/pages.yml`)
   can publish the build with GitHub Pages. Until 5 December 2026 it ran on every push; because
   the Quest 001 brief says "no external deployment until explicitly approved", it now runs
   only when started by hand (Actions > Publish to GitHub Pages > Run workflow). The published
   page therefore still shows Genesis without Quest 001 until the owner runs it. It is a public
   URL with no access control; it is not a pilot environment.
8. **Subject matter review** of Quest 001's wording before it is shown as sales enablement.
9. **The brief and storyboard.** Decided by the owner on 5 December 2026: they stay out of
   this repository. It is public, the brief refers to internal business direction, and the
   storyboard carries conceptual branding. Still open: an approved private place to keep them.
10. **A live Quinn.** Whether to put a live voice agent in front of the scripted Quinn. It needs
    two decisions first: whether a player's voice may be sent to the provider, and a small
    server to issue short-lived session credentials so that no key is in the page.
11. **"Equinix" in the experience** (decision 47), and the name "Lens". On 5 December the owner
    said "This is Equinix Quest-World", and the name now stands on the title screen and in the
    Atrium (decision 74). Review of the name and the red by whoever owns the brand is still open.
12. **Keeping the player's place in the browser** (decision 57). It was added without asking,
    to stop a reload costing the owner their place while testing. It holds no words and
    nothing identifying, but it is progress, which decision 8 said would not be stored. Keep
    it, or have it removed.
13. **Quinn's voice in the Atrium and in the Run**: recorded on 2026-12-06 with the owner's
    approval (decision 93). What remains is the owner listening to it: the Run is read in a
    different manner from the rest, and one line came out hushed.
14. **The learning record** (decision 81). It reports completion to a learning system that
    launched the page. Built because the owner asked for it; a privacy review should confirm
    the fields, and the owner should confirm what "complete" means.
15. **Who signs the debrief** (decision 80), and who reviews the practice customers. The review
    pack is ready; the reviewers are not named.
16. **Where a pilot would be hosted, and from which repository.** This one is public.
    CLEARANCE.md lists what each review needs.
