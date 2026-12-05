# Clearance: what a reviewer needs to know

For security, privacy, brand, legal and learning-technology reviewers. It says what the page
does, what it does not, what each review is being asked to decide, and what cannot be settled
in code. Nothing here has been approved by anyone. Where a claim can be checked by a command,
the command is named.

## The short version

- It is a static web page. There is no server of the project's own, no account, no sign-in,
  no database and no analytics.
- There are two builds from the same source. The **concept build** (`npm run build`) is the
  working demonstration and includes two things that have not been reviewed: a voice made by
  an outside speech service, and spoken requests recognised by the browser's own service. The
  **enterprise build** (`npm run build:enterprise`) leaves both out and carries a content
  security policy that forbids the page from talking to anywhere but the place it is served
  from. `npm run check:enterprise` builds it, plays it and proves each of those (14 checks).
- A pilot should use the enterprise build, on hosting the company controls.

## What data exists, and where it goes

| Data | Where it lives | Leaves the browser? | How to check |
| --- | --- | --- | --- |
| Preferences (volume, captions, reduced motion, view) | Browser storage, key `questworld.settings.v1` | No | `src/core/Settings.ts` |
| The learner's place in one unfinished simulation: stage, what was looked at and connected | Browser storage, key `questworld.visit.v1`. Removed on finishing, on leaving, or after twelve hours | No | `src/core/VisitStore.ts` |
| What the learner types in the practice room or to Quinn | Memory only, matched against word lists in the page. Gone on reload | No. It is in the "call notes" file only if the learner chooses to download their own | `src/practice/understand.ts`, `src/operator/intents.ts` |
| What was done: which parts were finished, which of five elements a practice conversation touched, time spent | Memory only | **Only if a learning system launched the page**, and then only to that system, through the SCORM interface it provides. No words, no score | `src/learning/`, [LEARNING_RECORD.md](LEARNING_RECORD.md) |
| The learner's voice (concept build only, only after pressing the microphone and agreeing to a notice) | Not held by the page | **Yes, by the browser**: most browsers send the audio to the browser maker to be turned into text | `src/operator/SpeechInput.ts`. Absent from the enterprise build |
| Name, email, employee number, device identifiers | Never asked for, never read | No. A learning system knows who launched it; the page does not ask | |

No cookies are set. Nothing is sent to the project's authors or to any third party by the page.

## What comes from outside the company

| Thing | In the concept build | In the enterprise build |
| --- | --- | --- |
| three.js (MIT), the only shipped library | Yes | Yes |
| Quinn's voice: generated speech from ElevenLabs, a library voice, synthetic script. Nobody's voice was cloned | Yes | **No** (Quinn is captions) |
| Browser speech recognition | Offered, off until agreed to | **No** |
| Fonts, analytics, embedded players, maps, tag managers | None | None |
| Links out | The debrief links to public product pages; they open only if clicked | Same |

The full list of software, with licences, is [THIRD_PARTY.md](THIRD_PARTY.md) (`npm run licences`).
`npm audit` reported no known vulnerabilities on 5 December 2026. Provenance of every media
file is in `public/assets/manifest.json`.

## What each review is asked to decide

**Security.** Hosting location and access control for a pilot (see "Not settled in code").
Whether the content security policy in `vite.config.ts` is acceptable as written; it is
delivered as a `<meta>` tag because a static host may not allow headers, and the same policy
should be set as a response header where the host allows it, with `frame-ancestors` added for
the learning system's address (a `<meta>` policy cannot carry that directive). Whether browser
storage of the two keys above is acceptable on managed devices.

**Privacy.** Whether the completion record sent to the learning system (finished or not, four
activities, five elements touched, time) is acceptable; it is the least that makes completion
reportable and is described field by field in LEARNING_RECORD.md. Whether learners need a
notice. Whether spoken requests may ever be offered, and through which service.

**Brand.** The name "Equinix QuestWorld", the use of the company name in a learning product,
the red, and the name "Lens". The company name is a single setting: `VITE_BRAND= npm run build`
produces a build with no company name on screen and without the debrief and the portfolio
page (which name products); `npm run check:enterprise` builds it that way too and reads
every stop of the tour to confirm. The two sample PDFs in the repository were printed with
the name at their head; `VITE_BRAND= npm run handouts` reprints them without it. The film
does not carry the name.

**Legal.** Terms of the speech service for the generated voice (concept build only), and
whether a library voice of that kind is acceptable. The idea borrowed from a well-known film
(a white nowhere into which things are loaded) is described in the project's own words and
reproduces nothing; a reviewer should confirm that reading.

**Product and subject experts.** Every line a learner reads is in
[review/CONTENT_REVIEW.md](review/CONTENT_REVIEW.md) (`npm run review-pack`). The debrief is
marked "draft" on screen and on paper until someone signs it in `content/debrief/portfolio.json`.

**Learning technology.** A SCORM 1.2 package is made by `npm run scorm`. It has been tested
against a stand-in for a learning system's interface, **not against a real one**. Import into
the company's system, on its domain, is the test that matters.

**Accessibility.** An automated audit runs in the test suite (see the README). It is not a
substitute for a review with a screen reader and with people who use one. Not done.

## Not settled in code

These need a person with authority; no change to the source can do them.

1. **The repository is public.** It was made public by the owner so that the demonstration
   could be viewed. A pilot should be built from a private, company-controlled repository.
2. **Hosting.** No hosting has been approved. The concept build's test page is a private page
   visible only to the owner. A public GitHub Pages workflow exists and runs only by hand.
3. **Brand review** has not happened.
4. **No seller, no subject expert and no accessibility specialist has used it.** See
   [PILOT.md](PILOT.md) for a small, cheap way to find out whether it works.
5. **Real devices.** It has been tested in one desktop browser engine (Chromium), at three
   window sizes and with touch emulation. Not on Safari, not on a phone in the hand, not on a
   managed corporate laptop, not behind a corporate proxy.
6. **All content is synthetic.** Meridian, Calder and Orchard are invented companies. No
   internal or customer material is in the repository, and none should be added to a public one.
