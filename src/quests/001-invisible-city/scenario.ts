/**
 * Quest 001, "The Invisible City": the synthetic scenario and its rules.
 *
 * Everything here is invented for the prototype. Meridian Financial is a fictional company;
 * the participants, their eligibility and the two-credit capacity are a small model to play
 * with, not product availability, pricing or a claim about any real customer. No performance
 * numbers exist anywhere in it: a route is described by the segments it passes through.
 *
 * This file has no rendering and no timing in it, so every rule can be tested directly.
 */

export const ENTITY_IDS = ['meridian', 'payments', 'cloud', 'recovery', 'ai', 'transit_a', 'transit_b'] as const;
export type EntityId = (typeof ENTITY_IDS)[number];

/** The organizations Meridian depends on: the things a connection could be made to. */
export const PARTICIPANTS = ['payments', 'cloud', 'recovery', 'ai'] as const;
export type ParticipantId = (typeof PARTICIPANTS)[number];

/** What the Lens shows about a participant's reachability. Each has its own shape and words. */
export type Reach = 'source' | 'same-facility' | 'platform' | 'unverified' | 'route';

export interface EntityDef {
  id: EntityId;
  /** What it is called once it is known for what it is. */
  name: string;
  /** What it is called before anything identifies it. */
  plainName: string;
  reach: Reach;
  /** The kind of link the scenario allows, if any. */
  link: 'physical' | 'virtual' | null;
}

export const ENTITIES: Record<EntityId, EntityDef> = {
  meridian: { id: 'meridian', name: 'Meridian Financial', plainName: 'Meridian Financial', reach: 'source', link: null },
  payments: { id: 'payments', name: 'Payment processor', plainName: 'The building next door', reach: 'same-facility', link: 'physical' },
  cloud: { id: 'cloud', name: 'Cloud provider', plainName: 'An unmarked building', reach: 'platform', link: 'virtual' },
  recovery: { id: 'recovery', name: 'Recovery provider', plainName: 'An unmarked building', reach: 'unverified', link: null },
  ai: { id: 'ai', name: 'AI provider', plainName: 'An unmarked building', reach: 'platform', link: 'virtual' },
  transit_a: { id: 'transit_a', name: 'First network segment', plainName: 'A relay, some way off', reach: 'route', link: null },
  transit_b: { id: 'transit_b', name: 'Second network segment', plainName: 'A relay, some way off', reach: 'route', link: null },
};

/** Short words for each kind of reach, always shown beside its shape. */
export const REACH_WORDS: Record<Reach, string> = {
  source: 'Your company',
  'same-facility': 'Same facility',
  platform: 'Reachable on the platform',
  unverified: 'Needs verification',
  route: 'On the existing route',
};

/** Abstract decision capacity. Not money, not a rate, not a provisioning limit. */
export const CAPACITY = 2;

/** How a payment request travels today, and how it could travel with a private link. */
export const EXISTING_ROUTE: readonly EntityId[] = ['meridian', 'transit_a', 'transit_b', 'payments'];
export const DIRECT_ROUTE: readonly EntityId[] = ['meridian', 'payments'];
export type RouteMode = 'existing' | 'alternative';

export type Role = 'explorer' | 'cto' | 'seller';

export type ConnectRefusal = 'unknown_entity' | 'not_a_choice' | 'needs_verification' | 'lens_off' | 'already_linked' | 'no_capacity';

export const isEntity = (id: unknown): id is EntityId => typeof id === 'string' && (ENTITY_IDS as readonly string[]).includes(id);
export const isParticipant = (id: unknown): id is ParticipantId => typeof id === 'string' && (PARTICIPANTS as readonly string[]).includes(id);

/** The five things a customer value story is checked against. A reflection, not a test. */
export const STORY_ELEMENTS = ['need', 'dependency', 'connection', 'outcome', 'verify'] as const;
export type StoryElement = (typeof STORY_ELEMENTS)[number];

export const STORY_WORDS: Record<StoryElement, { label: string; ask: string; cues: string[] }> = {
  need: {
    label: 'The business need',
    ask: 'What is Meridian trying to achieve?',
    cues: ['predictab', 'reliab', 'priorit', 'need', 'goal', 'trying to', 'challenge', 'problem', 'matters', 'important', 'worr'],
  },
  dependency: {
    label: 'What it depends on',
    ask: 'Which partner or service does that depend on?',
    cues: ['processor', 'partner', 'provider', 'cloud', 'depend', 'relies', 'rely', 'supplier', 'ecosystem', 'vendor', 'third part'],
  },
  connection: {
    label: 'A connection to explore',
    ask: 'Which connection would you look at first?',
    cues: ['connect', 'link', 'private', 'direct', 'route', 'path', 'reach'],
  },
  outcome: {
    label: 'What it could change',
    ask: 'What would be different for Meridian if it worked?',
    cues: ['so that', 'which means', 'would mean', 'could', 'fewer', 'simpler', 'control', 'visib', 'resilien', 'option', 'enable', 'improve', 'outcome', 'benefit'],
  },
  verify: {
    label: 'What must be verified',
    ask: 'What would you need to check before promising anything?',
    cues: ['verif', 'check', 'confirm', 'validat', 'find out', 'discover', 'assum', 'test', 'measure', 'whether', 'not sure', 'ask'],
  },
};

/** Which story elements a piece of text appears to touch. Plain word matching, kept local. */
export function storyElements(text: string): StoryElement[] {
  const t = ` ${text.toLowerCase().replace(/\s+/g, ' ')} `;
  return STORY_ELEMENTS.filter((e) => STORY_WORDS[e].cues.some((cue) => t.includes(cue)));
}

/** Openings a seller might choose, offered to anyone who would rather pick than write. */
export const DISCOVERY_PROMPTS = [
  'Which of your partners matter most to payments, and do you know where they are hosted?',
  'If payments had a private route to your processor, what would that change for you? We would need to verify they can be reached.',
  'What do you depend on that you have never checked the path to?',
] as const;

export interface ModelSave {
  lens: boolean;
  role: Role;
  lastRoute: RouteMode | null;
  sent: number;
  inspected: string[];
  withLens: string[];
  links: string[];
}

/**
 * The state of the simulation. Every change goes through a method here, and each method
 * enforces the rules itself, so nothing outside can put the model into a state it forbids.
 */
export class InvisibleCityModel {
  lensEnabled = false;
  role: Role = 'cto';
  /** How the most recent payment request travelled, or null if none has been sent. */
  lastRoute: RouteMode | null = null;
  paymentsSent = 0;
  private inspected = new Set<EntityId>();
  private inspectedWithLens = new Set<EntityId>();
  private links = new Set<ParticipantId>();

  get activeLinks(): ParticipantId[] {
    return PARTICIPANTS.filter((p) => this.links.has(p));
  }

  get creditsRemaining(): number {
    return CAPACITY - this.links.size;
  }

  isLinked(id: string): boolean {
    return isParticipant(id) && this.links.has(id);
  }

  hasInspected(id: EntityId, withLens = false): boolean {
    return (withLens ? this.inspectedWithLens : this.inspected).has(id);
  }

  get inspectedIds(): EntityId[] {
    return ENTITY_IDS.filter((e) => this.inspected.has(e));
  }

  inspect(id: EntityId): void {
    this.inspected.add(id);
    if (this.lensEnabled) this.inspectedWithLens.add(id);
  }

  setLens(enabled: boolean): void {
    this.lensEnabled = enabled;
  }

  /** Why a connection to `id` cannot be made right now, or null if it can. */
  canConnect(id: unknown): ConnectRefusal | null {
    if (!isEntity(id)) return 'unknown_entity';
    if (!isParticipant(id)) return 'not_a_choice';
    // Opportunities are only visible, and so only selectable, through the Lens.
    if (!this.lensEnabled) return 'lens_off';
    if (ENTITIES[id].link === null) return 'needs_verification';
    if (this.links.has(id)) return 'already_linked';
    if (this.creditsRemaining <= 0) return 'no_capacity';
    return null;
  }

  /** Makes a simulated link. Returns the refusal, or null when the link now exists. */
  connect(id: unknown): ConnectRefusal | null {
    const refusal = this.canConnect(id);
    if (refusal) return refusal;
    this.links.add(id as ParticipantId);
    return null;
  }

  /** Takes a link away and returns its capacity. False if there was no such link. */
  remove(id: unknown): boolean {
    return isParticipant(id) && this.links.delete(id);
  }

  /** How a payment request would travel now. Only the payment link changes it. */
  get routeMode(): RouteMode {
    return this.links.has('payments') ? 'alternative' : 'existing';
  }

  route(mode: RouteMode = this.routeMode): readonly EntityId[] {
    return mode === 'alternative' ? DIRECT_ROUTE : EXISTING_ROUTE;
  }

  /** Whether a route can be shown: the alternative exists only while the payment link does. */
  canSend(mode: RouteMode): boolean {
    return mode === 'existing' || this.links.has('payments');
  }

  /** Records that a payment request was sent, and returns the route it took. */
  send(mode: RouteMode = this.routeMode): readonly EntityId[] | null {
    if (!this.canSend(mode)) return null;
    this.paymentsSent += 1;
    this.lastRoute = mode;
    return this.route(mode);
  }

  /** What has been looked at and connected, as plain data. Nothing the player wrote or said. */
  save(): ModelSave {
    return {
      lens: this.lensEnabled,
      role: this.role,
      lastRoute: this.lastRoute,
      sent: this.paymentsSent,
      inspected: [...this.inspected],
      withLens: [...this.inspectedWithLens],
      links: [...this.links],
    };
  }

  /**
   * Puts back what `save` gave. The data has been outside the program, so every part is
   * checked and anything the rules would not allow is dropped. False if it is not a save at all.
   */
  restore(data: unknown): boolean {
    if (typeof data !== 'object' || data === null) return false;
    const d = data as Record<string, unknown>;
    const list = <T extends string>(value: unknown, allowed: readonly T[]): T[] =>
      Array.isArray(value) ? allowed.filter((a) => value.includes(a)) : [];
    this.reset();
    this.role = d.role === 'seller' ? 'seller' : 'cto';
    this.lastRoute = d.lastRoute === 'existing' || d.lastRoute === 'alternative' ? d.lastRoute : null;
    this.paymentsSent = typeof d.sent === 'number' && Number.isFinite(d.sent) ? Math.max(0, Math.min(999, Math.floor(d.sent))) : 0;
    for (const id of list(d.inspected, ENTITY_IDS)) this.inspected.add(id);
    for (const id of list(d.withLens, ENTITY_IDS)) this.inspectedWithLens.add(id);
    // Links go back through the same rule as any other, so capacity and eligibility still hold.
    this.lensEnabled = true;
    for (const id of list(d.links, PARTICIPANTS)) if (this.canConnect(id) === null) this.links.add(id);
    this.lensEnabled = d.lens === true;
    return true;
  }

  /** True when nothing has been done yet: there is nothing for a reset to put back. */
  get pristine(): boolean {
    return this.links.size === 0 && this.inspected.size === 0 && this.paymentsSent === 0 && !this.lensEnabled;
  }

  reset(): void {
    this.lensEnabled = false;
    this.role = 'cto';
    this.lastRoute = null;
    this.paymentsSent = 0;
    this.inspected.clear();
    this.inspectedWithLens.clear();
    this.links.clear();
  }
}

/** What an inspect card says. Built from the model, so it can never disagree with the rules. */
export interface CardContent {
  id: EntityId;
  title: string;
  /** A short tag under the title: the kind of reach, when it is known. */
  tag: string | null;
  reach: Reach | null;
  body: string[];
}

export function describe(id: EntityId, model: InvisibleCityModel): CardContent {
  const def = ENTITIES[id];
  const lens = model.lensEnabled;
  const sent = model.paymentsSent > 0;
  const linked = model.isLinked(id);
  const card = (title: string, body: string[], known = lens): CardContent => ({
    id,
    title,
    tag: known ? REACH_WORDS[def.reach] : null,
    reach: known ? def.reach : null,
    body,
  });

  switch (id) {
    case 'meridian': {
      const body = ['Digital payments, cloud workloads, a recovery plan and some curiosity about AI.', 'Everything works. Payments are less predictable than they would like.'];
      if (model.activeLinks.length) body.push(`Private connections made: ${model.activeLinks.map((p) => ENTITIES[p].name.toLowerCase()).join(', ')}.`);
      return card(def.name, body, true);
    }
    case 'payments':
      if (linked) return card(def.name, ['Connected by a private link inside the same facility.', 'Payment requests now have a second way to get here. What that changes in practice would need measuring.'], true);
      if (lens) return card(def.name, ['In this scenario the processor is present in the same facility as Meridian.', 'Eligible for a private physical link.']);
      if (sent) return card('Where the payment arrives', ['Your payment processor answers from here.', 'The request crossed two other networks to arrive.']);
      return card(def.plainName, ['Nothing on the outside says who is inside.']);
    case 'cloud':
      if (linked) return card(def.name, ['Connected by a virtual connection.', 'Private access to supported cloud workloads. It does not change how payments travel.'], true);
      if (lens) return card(def.name, ['Reachable through the platform in this scenario.', 'Eligible for a virtual connection.']);
      return card(def.plainName, ['Nothing on the outside says who is inside.']);
    case 'ai':
      if (linked) return card(def.name, ['Connected by a virtual connection.', 'A private way to explore supported AI services. It does not change how payments travel, and it promises no result.'], true);
      if (lens) return card(def.name, ['Reachable through the platform in this scenario.', 'Eligible for a virtual connection.']);
      return card(def.plainName, ['Nothing on the outside says who is inside.']);
    case 'recovery':
      if (lens) {
        return card(def.name, [
          'It may be reachable, but nothing here confirms it. It cannot be connected in this scenario.',
          'A recovery design would also need diverse routes, agreements and testing.',
        ]);
      }
      return card(def.plainName, ['Nothing on the outside says who is inside.']);
    case 'transit_a':
    case 'transit_b':
      if (sent || lens) {
        return card(
          def.name,
          ['The payment request passes through here.', "In this scenario Meridian has no view of what happens inside. That is not a fault. It is simply someone else's network."],
          true,
        );
      }
      return card(def.plainName, ['Not part of Meridian. Nothing is passing through it yet.']);
  }
}
