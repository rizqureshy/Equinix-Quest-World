# Writing content without a developer

Two kinds of content are plain files that anyone can edit: the practice customers, and the
debrief. After any change, run

```bash
npm run check-content
```

It says in ordinary words what is wrong ("beat 'price' leads to 'proof', which does not
exist") and what is merely worth a look. If it says "Everything would play", it will. Then
run `npm run review-pack` so the reviewers' document carries the new text.

Everything written must be invented. No real customer, person, price or measurement.

## A practice customer

Each file in `content/practice/` is one customer. **Adding a file adds a customer**; there
is nothing else to register. The quickest start is to copy `meridian-cto.json`.

```json
{
  "id": "tarn-ops",
  "order": 4,
  "title": "The operations head who did not ask for the call",
  "tab": "Operations",
  "level": "Harder: not a technical buyer",
  "customer": { "name": "Jo Renwick", "role": "Head of operations", "company": "Tarn Haulage (invented)" },
  "situation": "What the seller knows going in. Two or three sentences.",
  "unclear": "What the customer says when they cannot follow a typed line.",
  "start": "open",
  "beats": {
    "open": {
      "customer": "What the customer says first.",
      "replies": [
        { "move": "ask-need", "say": "What would you like tracking to do?", "to": "need", "covers": ["need"], "note": "Asked for the need first." },
        { "move": "pitch", "say": "Let me tell you about our platform.", "to": "pitched", "note": "Went to a product before the problem was said." }
      ]
    },
    "need": { "customer": "...", "replies": [ ... ] },
    "pitched": { "customer": "...", "objection": "Why are you telling me this?", "replies": [ ... ] },
    "good-end": { "customer": "Bring your engineer on Thursday.", "ending": "continues" },
    "bad-end": { "customer": "Send me something. I have to go.", "ending": "stalls" }
  }
}
```

**A beat** is one thing the customer says, and what the seller may do about it.

- `customer`: their words. Short. People do not speak in paragraphs.
- `objection`: if this line is the customer pushing back, the name the summary will list it
  under. Leave it out otherwise.
- `replies`: two to four things the seller might do. A beat with no replies is an ending and
  must say `"ending": "continues"` or `"ending": "stalls"`.

**A reply** is one move.

- `move`: what kind of thing it is. One of: `ask-need`, `ask-impact`, `ask-dependency`,
  `ask-stakeholders`, `explore-connection`, `compare-honestly`, `cost-value`, `offer-verify`,
  `acknowledge`, `fact`, `pitch`, `promise`, `dismiss`. A beat may not offer the same move
  twice, because a typed line could not tell them apart.
- `say`: the line offered to someone who would rather pick than write.
- `to`: the beat it leads to.
- `covers`: which of the five elements this turn touches: `need`, `dependency`,
  `connection`, `outcome`, `verify`. Only give credit where the turn really does it.
- `note`: one sentence saying what the turn did. An observation ("Asked who it depends
  on"), never a mark ("Good!").
- `cues`: optional. Words a learner might type that mean this reply, in this conversation.
  The check tells you when a reply needs them.

### How typed lines are understood

A learner can type what they would say. The page matches it to one of the replies on offer
by looking for ordinary phrases (the lists are in `src/practice/understand.ts`) plus any
`cues` you gave. It is word matching, done in the browser; nothing typed is sent anywhere.
It will sometimes misread a line. When it cannot read one at all, the customer says the
`unclear` line and the learner can pick instead. A sentence such as "I cannot guarantee
that" or "I am not here to tell you about our platform" is not read as a promise or a pitch,
and a line that could equally be a promise or an offer to check is read as the offer.

### What makes a good one

- Write the customer first, all the way down the best path, then add the ways it goes wrong.
- Give every wrong turn a way back. A seller who pitches too early and then recovers has
  practised more than one who never slipped.
- Put the objection a seller actually dreads in the middle, not at the end.
- At least one path must touch all five elements, and at least one ending must be a good one.
- No figures. No speeds, savings, percentages or prices. The check refuses them, because a
  practice customer must not teach a seller to quote numbers nobody measured.
- Do not write the internet, a carrier or a cloud provider as the villain. The honest answer
  to "why not what I have?" starts by granting what works.

## The debrief

`content/debrief/portfolio.json` sets what the simulation showed beside the real portfolio.

- `moments`: what was seen, what it means, and which offerings it points to.
- `offerings`: each with `what` it is, when it `fits`, what to `ask`, what to `verify`
  first, and the public `source` it was written from.
- `harder`: the cases the simulation leaves out.
- `pricing`: one statement. There are no prices in this file and the check refuses any.
- `status`: `"draft"` until a product expert has read it. To sign it, set `"status":
  "reviewed"` and fill in `reviewedBy` and `reviewedOn`. The word "draft" then leaves the
  screen and the PDF (`npm run handouts` reprints it).

## What still needs a developer

- The 3D simulation itself. The Invisible City's world, stages and connections are code
  (`src/quests/001-invisible-city/`); its words are in `manifest.ts` beside it and can be
  edited with care, but a second simulation is a build, not a file.
- New kinds of move, or a sixth element.
- A customer played by a language model instead of a script (see EXTENDING.md).
