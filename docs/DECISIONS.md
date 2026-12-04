# Decision log

A concise record of assumptions, deviations and open questions for the Genesis milestone.
"Decided here" means decided for this prototype so that work could proceed; it does not mean
approved. The Design Bible's own decision register remains the authority.

## Decided for this prototype

| # | Decision | Why | Revisit when |
| --- | --- | --- | --- |
| 1 | Three.js, TypeScript and Vite; a fully static site with no server | Matches the Bible's proposal; nothing in Genesis needs a backend | A feature needs secrets (live voice) or identity |
| 2 | All geometry, textures and sound are generated in code; no asset files | Bible: procedural first, no paid generations, playable with placeholders before polish | Hero assets are commissioned |
| 3 | Look by click-and-drag, not pointer lock | The cursor stays free and nothing is captured, which is kinder to people new to 3D | Pilot shows people expect mouse-look; could become an option |
| 4 | Drag right turns the view right (game convention), not "grab the scene" (map convention) | A choice had to be made; unverified with real users | First observed play sessions |
| 5 | The one interaction is carrying a thread and connecting it, not pressing a switch | It is the smallest physical form of "make a connection" and a seed of Quest 001's mechanic | Quest 001 design |
| 6 | The arrival is itself a small Quest ("Quest 000: First Light") | Exercises the Quest manifest and runtime seam on the simplest possible content | Never; cheap to keep |
| 7 | One awakening timeline drives every visual and sound; reversing it quiets the city | Deterministic, replayable, and easy to tune beat by beat | Never |
| 8 | Quinn speaks in captions plus a synthesized tonal signature | No voice provider at this milestone; captions are required anyway | Recorded ElevenLabs clips are approved |
| 9 | Captions cannot be switched off; their size can be changed | Without recorded voice they are the only channel for Quinn's words | Recorded voice exists |
| 10 | Quinn gives one unprompted nudge after about 40 seconds without progress, then waits to be asked | "Offers graduated hints; comfortable with silence; respects independence" | Pilot feedback on intrusiveness |
| 11 | Every companion action goes through `CompanionGateway`, including the scripted Quinn's | The same controlled door a live agent would use; the engine validates every identifier | Live agent integration |
| 12 | Only preferences are stored, in local storage. No progress, identity or analytics | "The city remembers only what the experience and data policy require" | An approved data policy asks for more |
| 13 | The interface says "QuestWorld" only; no company name, logo or brand colours | Name and marks are pending rights and brand review | Brand review |
| 14 | Quality adapts downward automatically (high, medium, low) from measured frame time | No settings screen needed; ordinary laptops settle on something smooth | Real device profiling |
| 15 | `leadToward` was added to the companion interface | Lets Quinn drift toward something instead of pointing at it; gentler than a highlight | Live agent tool design |
| 16 | Guided movement turns the camera for the player | It only happens on the player's explicit request and any input cancels it; slower under reduced motion | Comfort testing |

## Deviations from the Bible, and why

- **Quinn's first words** are the Bible's proposed text, split into four caption lines.
- **A hint path and a "walk me there" key** go slightly beyond "clues, not solutions". Both are
  opt-in and only the third and strongest hint draws a path.
- **Crimson is used generously in the awake state.** It is confined to pathways, the ring and
  window accents, but the before/after contrast is deliberately strong. This is a taste call for
  the owner.

## Not verified

- **Frame rate on real hardware.** Development ran in a cloud container with software rendering
  (about 5 fps, not representative). The scene is light (about 70 draw calls, about 25,000
  triangles at the low tier), but no claim is made about corporate laptops until it is measured.
- **Sound, by ear.** The audio graph runs without errors and produces signal, but nobody has
  listened to it. Levels, timbre and mix need a human pass.
- **Browsers other than Chromium, touch devices and screen readers.** Not tested.
- **Colour contrast and reduced-motion comfort** have not been reviewed by an accessibility
  specialist.

## Open: needs the owner

1. **Repository visibility.** The GitHub repository is public, by the owner's choice for now
   (4 December 2026), so the prototype can be viewed in a browser. The Bible asks for a private,
   approved repository and review before wider sharing; revisit before a pilot.
2. **Name and branding** for anything shown beyond the core team.
3. **Whether the Design Bible itself belongs in the repository.**
4. **Quinn's voice direction** before any ElevenLabs voice design or generation (which costs credits).
5. **Which hero assets**, if any, are worth generating in Higgsfield (the Nexus, Quinn, the Keystone).
6. **Hosting.** Replit is proposed, not approved. As a stopgap for owner review, the build is
   published with GitHub Pages by `.github/workflows/pages.yml`. That is a public URL with no
   access control; it is not a pilot environment.
7. **Subject matter review** before Quest 001 maps anything to real products or sales practice.
