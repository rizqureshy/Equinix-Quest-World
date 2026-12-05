import type { QuestManifest, QuestStateDef } from '../../core/QuestRuntime';

/** The program that carries this quest. Loading it enters the quest; unloading it leaves. */
export const INVISIBLE_CITY_PROGRAM = 'invisible-city';

const EVERYWHERE = ['meridian', 'payments', 'cloud', 'recovery', 'ai', 'transit_a', 'transit_b'];

/** Every state can be put back to the start, and can be inspected. */
const state = (def: Omit<QuestStateDef, 'destinations' | 'on'> & { on: Record<string, string> }): QuestStateDef => ({
  ...def,
  interactions: ['inspect', ...def.interactions],
  destinations: EVERYWHERE,
  on: { ...def.on, 'quest-reset': 'loaded' },
});

/**
 * Quest 001, "The Invisible City". Discover what was always there.
 *
 * The player is cast as the CTO of Meridian Financial, a fictional enterprise whose payments
 * work but are less predictable than they would like. They follow one payment request, are
 * shown the same city through the Lens, choose where to spend a small amount of connection
 * capacity, watch what follows, and finish by looking at it as a seller would.
 *
 * Three realizations are the spine: "I never knew we were this close", "Why aren't we
 * already connected?", "What else could we make possible?".
 *
 * Quinn's lines are adapted from the proposed script in the Quest 001 brief. All content is
 * synthetic. The Lens is a fiction of this world, not a product, and nothing here is a claim
 * about real footprints, eligibility, performance or price.
 */
export const invisibleCityManifest: QuestManifest = {
  id: 'quest-001-invisible-city',
  title: 'The Invisible City',
  role: 'CTO of Meridian Financial (fictional), then a seller',
  learningOutcome:
    'Tell apart hosting infrastructure, discovering who is already within reach, and actually making a connection; choose a connection for a business reason; and open a customer conversation that names the need, the dependency, a connection to explore, what it could change and what must be verified.',
  zone: 'The Canvas, with the Invisible City loaded',
  entryPoint: { x: 0, z: 0, facingDeg: 0 },

  entities: {
    meridian: { label: 'Meridian Financial', description: 'The fictional company the player is CTO of. The source of the payment request.' },
    payments: { label: 'the payment processor', description: 'The building beside Meridian. In this scenario, in the same facility and eligible for a private physical link.' },
    cloud: { label: 'the cloud provider', description: 'A participant reachable through the platform in this scenario; eligible for a virtual connection.' },
    recovery: { label: 'the recovery provider', description: 'A participant whose reachability needs verification. It cannot be connected in this scenario.' },
    ai: { label: 'the AI provider', description: 'A participant reachable through the platform in this scenario; eligible for a virtual connection.' },
    transit_a: { label: 'the first network segment', description: 'An intermediate network the payment request passes through today. Not a connection choice.' },
    transit_b: { label: 'the second network segment', description: 'A second intermediate network on the existing route. Not a connection choice.' },
  },

  initialState: 'loaded',
  completionStates: ['complete'],
  returnDestination: 'canvas',

  states: {
    loaded: state({
      objective: "You are Meridian Financial's CTO. Payments work, but not predictably. Look at the business, then send a payment request and watch it.",
      interactions: ['send-payment'],
      hints: [
        { text: "Start with your own tower. It's the tall one.", action: { type: 'lead', target: 'meridian' } },
        { text: 'Have a look at Meridian, then send a payment request from there.', action: { type: 'highlight', target: 'meridian' } },
        { text: "Go to Meridian's post and send a payment. I'll light the way.", action: { type: 'path', target: 'meridian' } },
      ],
      on: { 'payment-sent': 'follow_data' },
    }),
    follow_data: state({
      objective: 'A payment request is on its way. See where it goes, and look at one of the networks it passes through.',
      interactions: ['send-payment'],
      hints: [
        { text: 'Watch where it goes. You can send it again from Meridian.' },
        { text: 'It passed through two networks on the way. Have a look at one of them.', action: { type: 'highlight', target: 'transit_a' } },
        { text: "The first network segment is out past your tower. I'll light the way.", action: { type: 'path', target: 'transit_a' } },
      ],
      on: { 'route-understood': 'hint' },
    }),
    hint: state({
      objective: 'Quinn has noticed something about the building next door, and is offering another way of looking at the city.',
      interactions: ['send-payment', 'toggle-lens'],
      hints: [
        { text: 'Let me show you something. Turn on the Lens.', action: { type: 'highlight', target: 'payments' } },
        { text: 'Press L, or just ask me for the Lens.' },
      ],
      on: { 'lens-on': 'lens' },
    }),
    lens: state({
      objective: 'The Lens is on. The buildings have not moved. Find out who is in them and which can be reached.',
      interactions: ['send-payment', 'toggle-lens'],
      hints: [
        { text: 'Now you can see who is who. Look at the building next door.', action: { type: 'lead', target: 'payments' } },
        { text: 'Look at the payment processor, and at one of the others.', action: { type: 'highlight', target: 'payments' } },
        { text: "The dashed lines are possibilities, not connections. Go and look at one. I'll light the way.", action: { type: 'path', target: 'payments' } },
      ],
      on: { discovered: 'connect' },
    }),
    connect: state({
      objective: 'Meridian can afford two connections. Payments are the priority. Choose one, then send a payment again and see what changed.',
      interactions: ['send-payment', 'toggle-lens', 'connect', 'remove'],
      hints: [
        { text: 'Which connection would help payments? Start there.' },
        { text: 'Pick a dashed line, connect it, then send a payment again.', action: { type: 'highlight', target: 'payments' } },
        { text: "Connect the building next door, then send a payment from Meridian. I'll light the way.", action: { type: 'path', target: 'payments' } },
      ],
      on: { 'consequence-seen': 'awaken' },
    }),
    awaken: state({
      objective: 'The city is answering to what you chose. Look at what a connection made possible, change your mind if you like, then step back with Quinn.',
      interactions: ['send-payment', 'toggle-lens', 'connect', 'remove', 'see-like-seller'],
      hints: [
        { text: 'Look at something you connected. See what it opened up.' },
        { text: "You can take a connection back and try another. Nothing's lost." },
        { text: "When you're ready, ask me to step back and I'll show you the bigger picture." },
      ],
      on: { 'seller-shift': 'seller' },
    }),
    seller: state({
      objective: 'You are a seller now, and Meridian is one customer among many. How would you open the conversation with them tomorrow?',
      interactions: ['send-payment', 'toggle-lens', 'connect', 'remove', 'reflect'],
      hints: [
        { text: 'Press T and tell me how you would open it. A sentence or two is plenty.' },
        { text: 'What do they need? Who does it depend on? What would you check first? Start anywhere.' },
      ],
      on: { reflected: 'complete' },
    }),
    complete: state({
      objective: 'You began by seeing buildings. Play it again, change your answer, or ask Quinn to clear it away.',
      interactions: ['send-payment', 'toggle-lens', 'connect', 'remove', 'reflect'],
      hints: [{ text: 'Ask me to start it over, or to clear it away. Or just keep looking.' }],
      on: {},
    }),
  },

  lines: {
    // Scene 2: the city has arrived.
    ready: [
      'Meet Meridian Financial.',
      "Everything here works. But payments are a little less predictable than they'd like.",
      "You're their CTO for the next few minutes. Let's find out what's happening.",
    ],
    'inspected-meridian': ["That's you. Send a payment request, and watch where it goes."],

    // Scene 3: follow the data.
    follow: ['Follow that payment request.', 'It gets there. But notice how many different network segments it passes through.', 'What do you actually know about that path?'],
    segment: ["Someone else's network. Nothing wrong with that. You just can't see into it."],

    // Scene 4: something is hidden.
    hidden: ["Here's the interesting part. Your payment partner may be much closer than you think.", 'Let me show you a different way of looking at this city.'],

    // Scene 5: the Lens.
    'lens-on': ["The buildings haven't changed. What you can see has.", "These are some of the organizations Meridian depends on. Let's see which ones we can actually reach."],
    'lens-off': ['Lens off. Same city.'],
    close: ['Same facility. They were next door the whole time.'],

    // Scene 6: connect with purpose.
    choose: ['We could explore several connections. But Meridian has limited resources.', 'Payments are the immediate priority. Which connection would you investigate first, and why?'],
    'linked-payments': ['Connected. Send that payment again, and see which way it goes.'],
    'linked-cloud': ["That's a private way to the cloud provider. Useful. It won't change how payments travel, though."],
    'linked-ai': ['A private way to the AI provider. Interesting for later. Payments still take the long road.'],
    unverified: ["That one I can't promise. Someone would have to verify it first."],
    'no-capacity': ["That's both of them spent. Take one back if you'd like to try something else."],
    removed: ['Taken back. Nothing is lost by trying.'],
    'sent-direct': ["There. One step, not three. So why weren't they already connected?"],
    'sent-same': ["It went the same way as before. The link you made is real. It just isn't on the payment's path."],
    'sent-old': ["That's the way it used to go. Still there, if you want to compare."],

    // Scene 7: the city awakens.
    awaken: ["Look at what you've changed. It's not just a new connection.", "You've changed the options available to this business.", 'What else could Meridian do with the right relationships?'],
    'offer-seller': ["When you're ready, step back with me. There's a bigger picture."],

    // Scene 8: see like a seller.
    seller: [
      'You just found a possibility inside an infrastructure estate that already existed.',
      'Now imagine what you might discover with another customer.',
      'If you were speaking to Meridian tomorrow, how would you open that conversation?',
    ],
    'reflect-short': ['Give me a little more. How would you open it?'],
    'reflect-verify': ["That's an opening I'd listen to.", "One thing I'd add. What would you need to verify before promising anything?"],
    'reflect-need': ["Good. I'd start one step earlier, though. What is Meridian actually trying to achieve?"],
    'reflect-dependency': ['I like it. Which partner or service does that depend on? Name it, and it lands harder.'],
    'reflect-connection': ["That's the need. Now, which connection would you look at first?"],
    'reflect-outcome': ['Nearly. What would be different for Meridian if it worked? Say that part out loud.'],
    'reflect-all': ["That's a real conversation.", 'A need, who it depends on, a connection to explore, what it could change, and what to check first.'],
    ending: ["You began by seeing buildings. I think you're finishing by seeing possibilities.", 'Play it again, or ask me to clear it away. The canvas is yours.'],

    // Quinn as operator, inside this quest.
    'threads-cleared': ['Back to the start. Same city, nothing connected.'],
    'op-not-now': ['Not just yet. One thing at a time.'],
  },
};
