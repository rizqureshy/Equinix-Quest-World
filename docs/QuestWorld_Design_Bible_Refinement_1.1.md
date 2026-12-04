# EQUINIX QUESTWORLD
## Design Bible: Refinement 1.1
### 4 December 2026 | The Canvas

Status: creative direction given by the project owner. It amends the Design Bible v1.0 (3 December 2026), which stays in this folder unchanged as the record of where the project started. Where the two differ, this document takes precedence. Working concept, not an approved Equinix product or deployment.

---

## The refinement, in the owner's words

> I want to make an important refinement to the QuestWorld Design Bible and our creative direction.
>
> Visually and conceptually, I want QuestWorld to draw inspiration from the Construct and the simulation programs in The Matrix.
>
> Move away from the dark futuristic city aesthetic. Instead, create an infinite white alternate reality with minimalist architectural elements, soft shadows, subtle reflections, metallic surfaces and carefully considered Equinix red accents.
>
> QuestWorld should be capable of loading and unloading different environments, simulations, exercises and interactive experiences on demand.
>
> Quinn becomes more than a companion and navigation guide. Quinn is also the operator of this reality, capable of responding to natural voice requests and initiating controlled transformations of the environment.
>
> Imagine a player standing in an infinite white space and asking Quinn to load an interconnection simulation. An entire miniature city could materialize around them. The player could interact with it, change it, explore it and eventually return to the white world.
>
> The Invisible City remains our first Quest, but the city itself does not need to be a permanently loaded environment.
>
> I want the experience to feel sophisticated, elegant, immersive and almost magical. Avoid conventional dashboards, gaming menus, dark cyberpunk aesthetics and unnecessary visual clutter.
>
> The transformation of reality should become a signature interaction of QuestWorld.
>
> For Genesis, prioritize the white foundational environment, Quinn's presence, object materialization, spatial sound and the ability to load and unload a simple interactive simulation.
>
> Preserve our fundamental directive and business purpose. This refinement concerns the world's creative identity and underlying experience architecture.
>
> Think of QuestWorld as an infinite canvas for experiential learning.

## What does not change

- **The fundamental directive.** We are not building training with gaming elements. We are building genuinely engaging experiences through which business learning happens naturally.
- The creative principles (v1.0 section 01), the business compass (02), the player (05), Quinn's personality and manner (06), the definition of success (11) and the guidance to collaborators (13).
- Every safeguard: synthetic scenarios only, no internal or customer data, no secrets in the client, no cloning of a real person's voice, the microphone only on explicit player action with a visible listening state and a stop control, no leaderboards, quizzes or points, never colour alone, captions, reduced motion.
- Quest 001, "The Invisible City", remains the first Quest. Its learning purpose is unchanged.

## What changes

### The world: from a living city to the Canvas (amends v1.0 section 03)

QuestWorld is an infinite white alternate reality: the Canvas. It is empty until something is asked for. There is no permanent city, no Nexus plaza and no districts to walk between.

What v1.0 called districts and Quests become **programs**: environments, simulations, exercises and interactive experiences that are loaded into the Canvas on demand and taken away again. A program arrives around the player, can be explored and changed, and leaves no trace when it goes. The white world is always the place the player returns to.

The "persistent, extensible metropolis" of v1.0 is replaced by a persistent, extensible *library of programs*. The world feels larger than what is loaded because it has no edge at all.

**Reality shifts are promoted from a creative freedom to the signature interaction.** The moment a program materializes out of the white, and the moment it dissolves back, are the experience's defining images. They must remain readable, reversible and comfortable, with a reduced-motion alternative.

### Visual identity: from digital surrealism to the Construct (replaces v1.0 section 04, visual paragraphs)

Reference: the Construct and the loading programs of *The Matrix*, as an idea (a white nowhere into which anything can be loaded), not as imagery to copy. No characters, scenes, designs or sounds from the film or from the *Jonny Quest* series are used.

- An infinite white space: a floor and a sky that meet without a visible edge.
- Minimalist architectural elements: frames, planes, plinths, posts. Few of them, placed with intent.
- Soft shadows. On white, shadow is what gives things their shape.
- Subtle reflections in a honed floor.
- Metallic surfaces, used sparingly: polished steel against matte white.
- Carefully considered red accents. Red is pigment, not glow: a line, a bead, an edge. Red still means energy or connection and is always paired with shape, motion, text or sound.
- No dark backgrounds, neon, bloom, particles for their own sake, or visual clutter.

Working palette (exploratory, not official brand standards): white #FFFFFF, paper #F1F2F4, steel #C3C9D1, graphite #1D2530 for type, red #E5162B as a working accent. The red is a stand-in pending brand review; no Equinix logo or mark is used.

Interface: as quiet as the world. White, hairline, graphite type. No dashboards and no game menus. The primary way to do something is to ask Quinn for it. A small number of ordinary accessible controls remain (sound, an action list, a pause menu) because v1.0's accessibility and safety requirements still apply.

Sound: the empty Canvas is nearly silent. Sound is spatial: things are heard from where they are, Quinn's voice comes from Quinn, and a program arriving is heard arriving. Sound is never the only channel.

### Quinn: companion and operator (extends v1.0 section 06)

Quinn remains the warm, concise, curious companion of v1.0 and is still not an instructor. Quinn is now also the **operator of this reality**: the one who loads programs, takes them away and puts them back to their starting state when the player asks, in natural words, spoken or typed.

Quinn's manifestation follows the new identity: the one round, red, moving thing in a world of white planes and straight lines.

The controlled-action interface of v1.0 gains controlled transformations of the environment:

- list_programs: what can be loaded, and what is present now.
- load_program(program_id): load a program from the engine's own list.
- unload_program: return to the white world.
- reset_program: put the loaded program back to how it arrived.

The rules of v1.0 apply to these exactly as to the others. The engine authorizes every action, checks identifiers against its own list and the current state, changes one thing at a time and returns a result. Quinn cannot load anything that is not on the list, cannot change quest progress, and never speaks as if something succeeded without confirmation.

Natural voice requests are a goal. Any speech recognition must be opt-in, disclosed before first use, started only by the player, visibly listening, stoppable, and never required: typing the same request, or choosing it from a list, must always work.

### Quest 001: The Invisible City (amends v1.0 section 07)

Still the first Quest, with the same business purpose. The city is no longer a place the player travels to. It is a program: a miniature city that materializes around the player when they ask for an interconnection simulation, which they can explore and change, and which they send away when they are done.

### Genesis priorities (amends v1.0 section 10)

In order: the white foundational environment; Quinn's presence; object materialization; spatial sound; the ability to load and unload a simple interactive simulation.

## How Genesis implements this

See the README for what is built and `docs/DECISIONS.md` for the choices made and their reasons. In brief: the Canvas, two programs (a colonnade of white frames and a miniature interconnection simulation), a materialization effect shared by everything that is loaded, Quinn as operator behind the same validated gateway as before, typed and optional spoken requests understood locally, and spatial audio throughout.

## Open, for the owner

- The red is a working accent. An official brand colour and any use of marks need brand review.
- Spoken requests currently use the browser's built-in speech recognition, which in most browsers sends audio to the browser vendor. It is off until the player agrees to a plain-language disclosure. Whether that is acceptable for company use, or should be replaced by an approved service, is a policy decision.
- "Natural voice" in the full sense (free conversation with Quinn) still needs a live agent, a server-side session and enterprise approval, as v1.0 section 06 describes. Genesis understands a small set of requests locally and says honestly when it does not understand.
