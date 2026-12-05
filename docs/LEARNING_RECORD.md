# What is recorded, and how a learning system hears about it

## What counts as done

| Part | Done when | Needed for completion |
| --- | --- | --- |
| The Invisible City | The simulation's ending is reached | Yes |
| A practice conversation | One conversation is played to an ending, good or stalled | Yes |
| The debrief | It is opened | No |
| The tour | All six stops have been opened | No |

Completion is "finished the simulation and played one conversation to an end". It is one line,
`REQUIRED` in `src/learning/LearningRecord.ts`, and is a decision for whoever owns the
training. How well the conversation went is **not** part of it: the room is for practice, and
a learner who knows they are being marked stops trying things.

Alongside, the record notes which of the five elements of a customer value story (the need,
what it depends on, a connection to explore, what it could change, what must be verified) the
learner's practice conversations have touched, across all of them.

There is no score, no pass mark, no ranking and no record of anything typed or said.

## Where it goes

Nowhere, unless the page was launched by a learning system. The page looks for the standard
SCORM interface on the windows above it and the window that opened it. If it finds one, the
title screen says so to the learner in a sentence, and the page writes:

| What | SCORM 1.2 | SCORM 2004 |
| --- | --- | --- |
| Completed or not | `cmi.core.lesson_status` = `completed` / `incomplete` | `cmi.completion_status` |
| Each part above | `cmi.objectives.n.id` = `activity.invisible-city`, `activity.practice`, `activity.debrief`, `activity.tour`, with status | Same ids, `completion_status` |
| Each element touched | `cmi.objectives.n.id` = `element.need`, `element.dependency`, `element.connection`, `element.outcome`, `element.verify` | Same |
| Time in this sitting | `cmi.core.session_time` | `cmi.session_time` |

It never writes a score (`cmi.core.score.*`), never writes `passed` or `failed`, and never
writes free text. A course completed on an earlier visit stays completed. If no learning
system is found, nothing is written anywhere and the page behaves exactly as before.

The learner can see the same facts under "Your trail" and download them as a text file. That
download is theirs; the page does not send it.

## Making the package

```bash
VITE_PROFILE=enterprise npm run scorm
```

writes `scripts/out/questworld-scorm12.zip`: the built site with the `imsmanifest.xml` a
learning system reads. Import it as a SCORM 1.2 course. Completion should be set to follow the
course's own status; there is no score to set a pass mark against.

## What has and has not been tested

- Tested: against a stand-in for both interfaces, in unit tests (`tests/learning.test.ts`) and
  in a real browser with a pretend learning system on the page (`npm run smoke`).
- Tested: the package is well formed, lists every file, and launches from its root.
- **Not tested: import into a real learning system.** Systems differ in how they frame a
  course, in whether they allow it to open a new window, and in how they treat objectives.
  Importing it into the company's own, on its own address, is the first thing to do.
- xAPI (the newer standard, which can say more) is not built. The record is separate from
  the reporter, so a second reporter can be added beside `src/learning/Scorm.ts`.

## Changing what completion means

Edit `REQUIRED` in `src/learning/LearningRecord.ts` and the table at the top of this page.
The unit tests state the present rule and will need the same change.
