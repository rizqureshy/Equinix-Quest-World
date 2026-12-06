import { PLACE } from '../../brand';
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
/**
 * What Quinn adds when asked what can be loaded, now that there is a tour as well. Like the
 * lines under `load-atrium` and `atrium-*`, it is a caption only until recording it is approved.
 */
export const ATRIUM_ALSO = 'And I can show you round. Ask for the tour.';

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
      chapter: { title: 'The Canvas', line: 'Nothing is here until someone asks for it.' },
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
      chapter: { title: 'A city in small', line: 'Everything it needs. Nothing it can reach.' },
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
      chapter: { title: 'Everyone, reachable', line: 'Nothing new was built. It was all already here.' },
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
    hello: ['There you are.', "I'm Quinn. I look after this place.", "It's quiet, I know. It's waiting for someone to ask it for something."],
    demo: ['Watch this.'],
    'demo-done': ['There. Somewhere to stand.', 'Whatever I load here is real for as long as you want it. Places, problems, whole cities.', 'So. What shall we bring into the world?'],

    // Quinn as operator: answers to requests.
    'load-city': ['One city, coming up.'],
    'load-colonnade': ['The colonnade. Good choice.'],
    'load-invisible-city': ['The Invisible City. Stand back a little.'],
    // Scene 1 of Quest 001: the invitation, offered once Quinn has shown what loading is.
    'invite-001': ["There's a business I've been watching. Good people, with one problem they can't see.", "Ask me for the Invisible City, and I'll show you."],
    'city-ready': [
      'There. A whole city, small enough to walk around.',
      'Every place in it has everything it needs. And not one of them can reach another.',
      'See the posts? Each one is holding a thread. Go and pick one up.',
    ],
    'colonnade-ready': ['There it is. Walk through, if you like.'],
    // The Atrium: Quinn shows what this place can do. Each line is said once, when its stop is first opened.
    'load-atrium': ['Let me show you round.'],
    'atrium-ready': [`Welcome to ${PLACE}.`, 'Everything here is something this place can do.', 'Click any one of them. Or let me take you round.'],
    'atrium-simulation': ['A whole business, small enough to walk around.', "You don't read about its problem. You step in and find it."],
    'atrium-film': ["A screening room. This one I filmed myself, in the Invisible City."],
    'atrium-library': ['Things to take with you. They are yours. They download.'],
    'atrium-conversation': ['A room to practise in. The customer answers, and pushes back.', 'This one is scripted. A live one would listen.'],
    'atrium-window': ['A window. A page can open here without you leaving.'],
    'atrium-trail': ["And this is you. Where you've been, what you noticed."],
    'atrium-done': ["That's the tour. Ask me for any of it, whenever you like."],
    // The Run: the same place, at speed, against a clock. Short enough to be read as it goes.
    'run-start': ['A customer calls in ninety seconds. Stay close.'],
    'run-city': ['This is their business. All of it, at once.'],
    'run-payment': ['A payment leaves. Watch where it goes.'],
    'run-lost': ['It arrives. Nobody can say which way it went.'],
    'run-lens': ['Now look properly.'],
    'run-next-door': ['Their processor. Same building. The whole time.'],
    'run-connect': ['One connection. Same payment, in sight all the way.'],
    'run-many': ['And they are one customer among many.'],
    'run-talk': ['That was the easy part. Now someone has to say it.'],
    'run-pushback': ['The customer pushes back. Stay with what they need.'],
    'run-names': ['What you saw has names. Here they are.'],
    'run-take': ['A film. Papers. A page. Your own trail.'],
    'run-all': ['It all arrives when you ask, and leaves when you are done.'],
    'run-ten': ['Ten seconds.'],
    'run-go': ['They are on the line. You know what to ask.'],
    clearing: ['Clearing it away.'],
    cleared: ['Back to white. It never minds starting again.', 'Ask me for something else whenever you like.'],
    'threads-cleared': ['Threads gone. Same city, silent again.'],
    'op-busy': ['One thing at a time. Give me a second.'],
    'op-already': ["It's already here. Look around."],
    'op-nothing': ["Nothing to clear. It's just us and the white."],
    'op-nothing-to-reset': ["There's nothing to put back."],
    'op-unknown': ["I can't load that one yet. Try the interconnection simulation, or the colonnade."],
    // The last line came with the Atrium and is not recorded yet (see ATRIUM_ALSO).
    'op-list': ['Right now I can load three things. The colonnade, the interconnection simulation, and the Invisible City.', 'More soon.', ATRIUM_ALSO],
    'op-not-now': ["I can't do that just now."],
    'op-unheard': ["I didn't catch that. Try again, or type it."],

    // The simulation.
    took: ['Oh. It came with you. It wants somewhere to land.'],
    dropped: ['Back in its cup. Take it again whenever you like.'],
    'first-link': ['There. Two places just found each other.'],
    through: ['Now look. You never joined those two. They found each other through the middle.'],
    unlinked: ['Gone. Look who went quiet.'],
    connected: ["That's it. Everyone can reach everyone."],
    reflect: [
      'And you built nothing. It was all already here. It only needed to be reachable.',
      "Hold on to that. There's a city where it matters.",
      "Ask me for the Invisible City when you're ready.",
    ],
    dismissed: ["I'll stay out of your way. Call if you want me."],
    recalled: ['Back. What did I miss?'],
    'nothing-to-add': ["I've got nothing to add. You're doing fine."],
  },
};
