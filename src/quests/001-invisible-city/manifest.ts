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
      chapter: { title: 'Meridian Financial', line: 'Everything works. Nobody can say where the payments go.' },
      objective: "You are Meridian Financial's CTO. Payments work, but not predictably, and tomorrow the board will ask where they go. Look at the business, then send a payment request and watch it.",
      interactions: ['send-payment'],
      hints: [
        { text: "Start with your own tower. It's the tall one.", action: { type: 'lead', target: 'meridian' } },
        { text: 'Have a look at Meridian, then send a payment request from there.', action: { type: 'highlight', target: 'meridian' } },
        { text: "Go to Meridian's post and send a payment. I'll light the way.", action: { type: 'path', target: 'meridian' } },
      ],
      on: { 'payment-sent': 'follow_data' },
    }),
    follow_data: state({
      chapter: { title: 'Follow the payment', line: 'One request leaves your tower. Stay with it.' },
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
      chapter: { title: 'Something is hidden', line: 'Quinn has noticed the building next door.' },
      objective: 'Quinn has noticed something about the building next door, and is offering another way of looking at the city.',
      interactions: ['send-payment', 'toggle-lens'],
      hints: [
        { text: 'Let me show you something. Turn on the Lens.', action: { type: 'highlight', target: 'payments' } },
        { text: 'Press L, or just ask me for the Lens.' },
      ],
      on: { 'lens-on': 'lens' },
    }),
    lens: state({
      chapter: { title: 'The Lens', line: 'The same city. Now you can see who is in it.' },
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
      chapter: { title: 'Two connections', line: 'Meridian can afford two. The board asked about payments.' },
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
      chapter: { title: 'The city answers', line: 'One choice, and the options change.' },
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
      chapter: { title: 'See like a seller', line: 'Step back. Meridian is one customer among many.' },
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

  // The three realizations are shown as the CTO's own thoughts, at the moment each is earned.
  beats: {
    'so-close': { kind: 'thought', label: "Meridian's CTO", title: 'I never knew we were this close.' },
    'why-not': { kind: 'thought', label: "Meridian's CTO", title: "Why aren't we already connected?" },
    'what-else': { kind: 'thought', label: "Meridian's CTO", title: 'What else could we make possible?' },
    ending: { kind: 'ending', label: 'The Invisible City', title: 'It was there the whole time.', line: 'Play it again, change your answer, or ask Quinn to clear it away.' },
  },

  lines: {
    // Chapter one: the city has arrived, and the player is given a reason to care.
    ready: [
      'This is Meridian Financial. Tonight, you are its CTO.',
      "Payments work. They're just less predictable than anyone would like, and nobody can say why.",
      "Tomorrow, the board will ask you where the payments actually go. Let's find out before they do.",
    ],
    'inspected-meridian': ["That's you. Send one payment request, and don't take your eyes off it."],

    // Chapter two: follow the payment.
    follow: ['There it goes. Stay with it.', "Out of your building, and into someone else's network. Then another.", "It got there. But for part of that journey, you couldn't see it at all."],
    segment: ["Someone else's network. Nothing wrong with it. You just can't see inside."],

    // Chapter three: something is hidden.
    hidden: ['Now. Here is what nobody at Meridian has noticed.', 'Look at the building right beside your tower.', 'Let me show you this city the way I see it.'],

    // Chapter four: the Lens.
    'lens-on': ['Nothing moved. Every building is exactly where it was.', 'What changed is what you can see. These are the organizations Meridian depends on.', 'Go and look at the one next door.'],
    'lens-off': ['Lens off. Same city.'],
    close: ['The payment processor. Same facility. A few steps from your own door.', 'They were here the whole time.'],

    // Chapter five: connect with purpose.
    choose: ['So. Several doors, and Meridian can afford to open two.', 'The board asked about payments. Where would you start, and why?'],
    'linked-payments': ['Connected. Now send that payment again, and watch which way it goes.'],
    'linked-cloud': ["A private way to the cloud provider. Worth having. But payments won't travel any differently."],
    'linked-ai': ['A private way to the AI provider. Interesting, for later. Payments still take the long way round.'],
    unverified: ["That one I can't promise. Someone would have to verify it first."],
    'no-capacity': ["That's both of them spent. Take one back if you'd like to try something else."],
    removed: ['Taken back. Nothing is lost by trying.'],
    'sent-direct': ['There. Straight across. You watched it the whole way.', "So why weren't they already connected?"],
    'sent-same': ["It went the same way as before. The link you made is real. It just isn't on the payment's path."],
    'sent-old': ["That's the way it used to go. Still there, if you want to compare."],

    // Chapter six: the city answers.
    awaken: ['Look up. Look at what you changed.', "It isn't just one new line. This business has options it didn't have before.", 'So what else could Meridian do, with the right relationships?'],
    'offer-seller': ["When you're ready, step back with me. There's something bigger to see."],

    // Chapter seven: see like a seller.
    seller: [
      'Now step back. Further.',
      'Meridian was one customer. Any of these might be holding something nobody has noticed yet.',
      'So. If you were sitting with Meridian tomorrow, how would you open that conversation?',
    ],
    'reflect-short': ['Give me a little more. How would you open it?'],
    'reflect-verify': ["That's an opening I'd listen to.", "One thing I'd add. What would you need to verify before promising anything?"],
    'reflect-need': ["Good. I'd start one step earlier, though. What is Meridian actually trying to achieve?"],
    'reflect-dependency': ['I like it. Which partner or service does that depend on? Name it, and it lands harder.'],
    'reflect-connection': ["That's the need. Now, which connection would you look at first?"],
    'reflect-outcome': ['Nearly. What would be different for Meridian if it worked? Say that part out loud.'],
    'reflect-all': ["That's a real conversation.", 'A need, who it depends on, a connection to explore, what it could change, and what to check first.'],
    ending: ['You came in seeing buildings. You are leaving seeing what could run between them.', 'Play it again, or ask me to clear it away. The canvas is yours.'],

    // Quinn as operator, inside this quest.
    'threads-cleared': ['Back to the start. Same city, nothing connected.'],
    'op-not-now': ['Not just yet. One thing at a time.'],
  },
};
