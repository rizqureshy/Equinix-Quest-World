import type { QuestManifest } from '../../core/QuestRuntime';

/** How far from where they arrive the player may wander. The white goes on; the walk does not. */
export const WALK_RADIUS = 90;

/**
 * Quest 000, "First Light": the Genesis milestone.
 *
 * QuestWorld is an infinite white canvas. Nothing is here until it is asked for, and Quinn
 * is the one who brings it: an operator of this reality as much as a companion in it.
 * The quest is the first use of that power: ask for a small simulation of an unconnected
 * city, make it reachable, and send it away again.
 *
 * The world comes first; this activity is the practical proof of what the world can do.
 * It is a seed of Quest 001, "The Invisible City": everything is already there, and nothing
 * in it reaches anything else until a connection is made. All content is original and synthetic.
 */
export const genesisManifest: QuestManifest = {
  id: 'quest-000-first-light',
  title: 'First Light',
  role: 'Newcomer',
  learningOutcome:
    'Feel the difference between places that merely exist and places that can reach each other, and notice that meeting in one shared place connects everyone with far fewer threads than connecting each pair.',
  zone: 'The Canvas',
  entryPoint: { x: 0, z: 0, facingDeg: 0 },

  entities: {
    exchange: { label: 'The Exchange', description: 'The place in the middle of the miniature city. Its post holds a thread.' },
    harbour: { label: 'The Harbour', description: 'A low district of sheds and a few tall cranes. Its post holds a thread.' },
    works: { label: 'The Works', description: 'A dense district of mid-height blocks. Its post holds a thread.' },
    archive: { label: 'The Archive', description: 'A district that steps upward in terraces. Its post holds a thread.' },
    garden: { label: 'The Garden', description: 'A sparse district with open ground between its buildings. Its post holds a thread.' },
    next: { label: 'The nearest place still out of reach', description: 'Whichever post is closest among those not yet reachable.' },
  },

  initialState: 'canvas',
  completionStates: ['awake'],
  returnDestination: 'canvas',

  states: {
    canvas: {
      objective: 'An empty white world. Ask Quinn for something.',
      interactions: [],
      destinations: [],
      hints: [
        { text: "Nothing's here until you ask for it. That's the fun part." },
        { text: 'Try asking me for the Invisible City.' },
      ],
      on: { 'simulation-loaded': 'quiet' },
    },
    quiet: {
      objective: 'A small city. Every place in it has what it needs, and none can reach another.',
      interactions: ['take-thread'],
      destinations: ['exchange', 'harbour', 'works', 'archive', 'garden', 'next'],
      hints: [
        { text: 'See the little posts? Each one is holding a thread.', action: { type: 'lead', target: 'next' } },
        { text: 'A thread needs two ends. Take one, and carry it to another post.', action: { type: 'highlight', target: 'next' } },
        { text: "Start with the one in the middle. I'll light the way.", action: { type: 'path', target: 'exchange' } },
      ],
      on: { 'take-thread': 'carrying', 'simulation-unloaded': 'canvas' },
    },
    carrying: {
      objective: 'You are carrying a thread. It wants another post to land on.',
      interactions: ['connect-thread', 'drop-thread'],
      destinations: ['exchange', 'harbour', 'works', 'archive', 'garden', 'next'],
      hints: [
        { text: "It's looking for another post. Any of them will do.", action: { type: 'lead', target: 'next' } },
        { text: "Try somewhere that can't be reached yet.", action: { type: 'highlight', target: 'next' } },
        { text: "Carry it over there and connect it. I'll light the way.", action: { type: 'path', target: 'next' } },
      ],
      on: { settle: 'quiet', 'all-connected': 'awake', 'threads-cleared': 'quiet', 'simulation-unloaded': 'canvas' },
    },
    awake: {
      objective: 'Every place can reach every other. Change it, or ask Quinn to clear it away.',
      interactions: ['take-thread'],
      destinations: ['exchange', 'harbour', 'works', 'archive', 'garden'],
      hints: [
        { text: 'Take it in. You did that.' },
        { text: 'Try taking a thread away. See who goes quiet.', action: { type: 'highlight', target: 'exchange' } },
      ],
      on: { 'take-thread': 'carrying', 'threads-cleared': 'quiet', 'simulation-unloaded': 'canvas' },
    },
  },

  lines: {
    // The first encounter, adapted from the Design Bible's proposed text.
    hello: ["Hey! You're here.", "I'm Quinn. I look after this place.", "Not that there's much to look after yet. Have a look around."],
    demo: ['Watch this.'],
    'demo-done': ['There. Somewhere to stand.', 'I can load almost anything here. Places, problems, whole cities.', 'Go on. Ask me for something.'],

    // Quinn as operator: answers to requests.
    'load-city': ['One city, coming up.'],
    'load-colonnade': ['The colonnade. Good choice.'],
    'load-invisible-city': ['The Invisible City. Watch.'],
    // Scene 1 of Quest 001: the invitation, offered once Quinn has shown what loading is.
    'invite-001': ["I've been looking at a business with some rather interesting infrastructure.", 'Want to see what I found? Ask me for the Invisible City.'],
    'city-ready': [
      'There. A whole city, in small.',
      'Everything it could ever need. And nothing in it is reaching anything else.',
      'Have a look around. Whenever you need me, just call.',
    ],
    'colonnade-ready': ['There it is. Walk through, if you like.'],
    clearing: ['Clearing it away.'],
    cleared: ['Back to white. Ask me for something else whenever you like.'],
    'threads-cleared': ['Threads gone. Same city, quiet again.'],
    'op-busy': ['One thing at a time. Give me a second.'],
    'op-already': ["It's already here. Look around."],
    'op-nothing': ["Nothing to clear. It's just us and the white."],
    'op-nothing-to-reset': ["There's nothing to put back."],
    'op-unknown': ["I can't load that one yet. Try the interconnection simulation, or the colonnade."],
    'op-list': ['Right now I can load three things. The colonnade, the interconnection simulation, and the Invisible City.', 'More soon.'],
    'op-not-now': ["I can't do that just now."],
    'op-unheard': ["I didn't catch that. Try again, or type it."],

    // The simulation.
    took: ["Oh. It came with you. I think it's looking for somewhere to land."],
    dropped: ['Back in its cup. Take it again whenever you like.'],
    'first-link': ['There. Those two can reach each other now.'],
    through: ["See that? You never connected those two. They found each other through the middle."],
    unlinked: ['Gone. See who went quiet?'],
    connected: ['There. Everyone can reach everyone.'],
    reflect: [
      'Nothing new was built just now. It was all already here. It only needed to be reachable.',
      "And that's just the first thing this world can do.",
      "Ask me to clear it when you're done. The canvas is yours.",
    ],
    dismissed: ["I'll stay out of your way. Call if you want me."],
    recalled: ['Back. What did I miss?'],
    'nothing-to-add': ["I've got nothing to add. You're doing fine."],
  },
};
