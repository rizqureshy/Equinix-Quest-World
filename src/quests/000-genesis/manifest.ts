import type { QuestManifest } from '../../core/QuestRuntime';

/** Ground-plane layout of the arrival plaza, in metres. The Nexus stands at the origin. */
export const LAYOUT = {
  plazaRadius: 38,
  walkRadius: 36.6,
  spawn: { x: 0, z: 30 },
  keystone: { x: -15, z: 15 },
  anchor: { x: 0, z: 6.5 },
  gateway: { x: 35.2, z: 0 },
  /** The miniature city in the Threshold, a few steps in front of where the player arrives. */
  model: { x: 0, z: 22.5 },
} as const;

/**
 * The Threshold: the small patch of white the player can walk in before the city loads,
 * and where Quinn waits during each beat of the first encounter.
 */
export const THRESHOLD = {
  leash: { x: 0, z: 27, r: 6.5 },
  stations: {
    hello: { x: 0.7, y: 1.6, z: 26.4 },
    walk: { x: 1.3, y: 1.55, z: 24.4 },
    model: { x: 1.15, y: 1.6, z: 22.3 },
  },
} as const;

/**
 * Quest 000, "First Light": the arrival experience for the Genesis milestone.
 *
 * It opens in the Threshold, a plain white space where nothing is loaded yet. Quinn meets
 * the player there and shows them the whole city in miniature; stepping into it loads the
 * world around them. This world is being built first, as a place where a lot is possible;
 * the first activity is the practical proof, not the point.
 *
 * The activity is deliberately tiny, and it is a seed of Quest 001: the city already has
 * everything it needs, and nothing in it reaches anything else until the player makes one
 * connection. All content here is original and synthetic.
 */
export const genesisManifest: QuestManifest = {
  id: 'quest-000-first-light',
  title: 'First Light',
  role: 'Newcomer',
  learningOutcome:
    'Feel the difference between a city that merely has infrastructure and one whose parts can reach each other. Nothing new is built; one meaningful connection changes what is possible.',
  zone: 'The Nexus',
  entryPoint: { x: LAYOUT.spawn.x, z: LAYOUT.spawn.z, facingDeg: 0 },

  entities: {
    keystone: {
      label: 'The Keystone',
      description: 'A small monument at the plaza edge that still holds a faint thread of energy.',
    },
    anchor: {
      label: 'The Nexus anchor',
      description: 'A receptacle at the foot of the Nexus where a thread can be connected.',
    },
    model: {
      label: 'The city in miniature',
      description: 'A small model of the whole city, floating in the Threshold. Stepping up to it loads the world.',
    },
    gateway: {
      label: 'The district gateway',
      description: 'An unfinished bridge toward the Interconnection District, which is still forming.',
    },
  },

  initialState: 'threshold',
  completionStates: ['awake'],
  returnDestination: 'nexus',

  states: {
    threshold: {
      objective: 'Nothing is loaded yet. Find Quinn, and the little city.',
      interactions: ['enter-city'],
      destinations: ['model'],
      hints: [
        { text: 'Nothing to solve here. Look around, then come and find me.' },
        {
          text: "See the little city? That's where we're headed. Step up to it.",
          action: { type: 'highlight', target: 'model' },
        },
      ],
      on: { 'enter-city': 'loading' },
    },
    loading: {
      objective: 'The city is loading around you.',
      interactions: [],
      destinations: [],
      hints: [],
      on: { loaded: 'exploring' },
    },
    exploring: {
      objective: 'The city is silent. Something on the plaza is still faintly alive.',
      interactions: ['take-thread'],
      destinations: ['keystone', 'gateway'],
      hints: [
        { text: 'Something over there is still humming. Barely.', action: { type: 'lead', target: 'keystone' } },
        {
          text: "That keystone is holding a thread of energy with nowhere to go. I wonder what it's trying to reach.",
          action: { type: 'highlight', target: 'keystone' },
        },
        {
          text: "Walk up to the keystone and take the thread. I'll light the way.",
          action: { type: 'path', target: 'keystone' },
        },
      ],
      on: { 'take-thread': 'carrying' },
    },
    carrying: {
      objective: 'You are carrying a thread of energy. It wants to reach something.',
      interactions: ['connect-thread', 'drop-thread'],
      destinations: ['anchor', 'keystone'],
      hints: [
        { text: 'A thread needs two ends. What here is big enough to matter?', action: { type: 'lead', target: 'anchor' } },
        {
          text: "The Nexus has been waiting a long time. There's an anchor at its foot.",
          action: { type: 'highlight', target: 'anchor' },
        },
        {
          text: "Carry the thread to the anchor at the foot of the Nexus and connect it. I'll light the way.",
          action: { type: 'path', target: 'anchor' },
        },
      ],
      on: { 'connect-thread': 'awakening', 'drop-thread': 'exploring' },
    },
    awakening: {
      objective: 'The connection is made. Watch.',
      interactions: [],
      destinations: [],
      hints: [{ text: 'Shh. Watch.' }],
      on: { awakened: 'awake' },
    },
    awake: {
      objective: 'The city is awake. Take it in, or release the thread to hear the silence again.',
      interactions: ['release-thread'],
      destinations: ['gateway', 'keystone'],
      hints: [
        { text: 'Take it in. You did that.' },
        {
          text: "That bridge leads to the Interconnection District. It's still forming, so it isn't ready for us yet.",
          action: { type: 'highlight', target: 'gateway' },
        },
        {
          text: "If you're curious, release the thread at the keystone. See what the city was without it.",
          action: { type: 'highlight', target: 'keystone' },
        },
      ],
      on: { 'release-thread': 'releasing', replay: 'awakening' },
    },
    releasing: {
      objective: 'The connection is fading.',
      interactions: [],
      destinations: [],
      hints: [],
      on: { quieted: 'exploring' },
    },
  },

  lines: {
    // Adapted from the Design Bible's proposed first encounter, spread across the Threshold.
    'threshold-hello': [
      "Hey! You're here.",
      "I'm Quinn. Think of me as your companion in this rather unusual place.",
      "Nothing's loaded yet. Have a look around.",
    ],
    'threshold-walk': ['Good. Now come and find me.'],
    'threshold-model': [
      "This is where we're going. All of it, in small.",
      "A lot is possible in there. I could tell you about it, but I'd rather you saw for yourself.",
      "Step up to it when you're ready.",
    ],
    loaded: [
      'Welcome to QuestWorld.',
      'Listen. A whole city, everything it could ever need. And nothing in it is reaching anything else.',
      'Have a look around. Whenever you need me, just call.',
    ],
    took: ["Oh. It came with you. I think it's looking for something to connect to."],
    dropped: ['It slipped back home. Take it again whenever you like.'],
    connected: ['There. One connection, and the whole city heard it.'],
    reflect: [
      'Nothing new was built just now. It was all already here. It only needed to be reachable.',
      "And that's just the first thing this world can do.",
      "Hold on to that thought. There's a district past the bridge that could use it.",
    ],
    released: ['Quiet again. Same city, same towers. Funny how different it feels.'],
    'gateway-dormant': ["A bridge that doesn't go anywhere. Yet."],
    'gateway-awake': ['The Interconnection District. Still forming. Soon.'],
    dismissed: ["I'll stay out of your way. Call if you want me."],
    recalled: ['Back. What did I miss?'],
    'nothing-to-add': ["I've got nothing to add. You're doing fine."],
  },
};
