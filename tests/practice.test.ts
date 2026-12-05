import { describe, expect, it } from 'vitest';
import { STORY_ELEMENTS } from '../src/quests/001-invisible-city/scenario';
import { Practice, reachableElements, scenarioProblems } from '../src/practice/Practice';
import { SCENARIOS, scenarioById } from '../src/practice/scenarios';
import { MOVE_CUES, understand } from '../src/practice/understand';
import { MOVES, type Reply, type Scenario } from '../src/practice/types';

const play = (id: string, lines: (string | number)[]): Practice => {
  const p = new Practice(scenarioById(id)!);
  for (const line of lines) {
    const ok = typeof line === 'number' ? p.choose(line) : p.say(line);
    if (!ok) throw new Error(`"${line}" was not taken at: ${p.lines.at(-1)?.text}`);
  }
  return p;
};

/** Always picks the reply that leads furthest towards a customer who wants to continue. */
const best = (s: Scenario): Practice => {
  const p = new Practice(s);
  const good = new Set(['ask-need', 'ask-dependency', 'ask-impact', 'explore-connection', 'compare-honestly', 'cost-value', 'offer-verify', 'acknowledge', 'ask-stakeholders']);
  for (let i = 0; i < 30 && !p.ended; i += 1) {
    const options = p.options;
    // Prefer a sound move that touches something new.
    const at = options.findIndex((r) => good.has(r.move) && (r.covers?.length ?? 0) > 0);
    p.choose(at >= 0 ? at : options.findIndex((r) => good.has(r.move)));
  }
  return p;
};

describe('The practice scenarios', () => {
  it('are all sound: every beat reachable, every reply leading somewhere, no figures', () => {
    expect(SCENARIOS.length).toBeGreaterThanOrEqual(3);
    expect(SCENARIOS.flatMap(scenarioProblems)).toEqual([]);
    expect(new Set(SCENARIOS.map((s) => s.id)).size).toBe(SCENARIOS.length);
  });

  it('are found in content/practice without being listed in code, in their stated order', () => {
    expect(SCENARIOS.map((s) => s.id)).toEqual(['meridian-cto', 'calder-architect', 'orchard-finance']);
    expect(new Set(SCENARIOS.map((s) => s.id)).size).toBe(SCENARIOS.length);
  });

  it('understand every line they offer when it is typed back word for word', () => {
    const misheard: string[] = [];
    for (const s of SCENARIOS) {
      for (const [id, beat] of Object.entries(s.beats)) {
        for (const reply of beat.replies ?? []) {
          if (understand(reply.say, beat.replies!) !== reply) misheard.push(`${s.id}/${id}: ${reply.say}`);
        }
      }
    }
    expect(misheard).toEqual([]);
  });

  it('each let a seller touch all five elements, and say that every customer is invented', () => {
    for (const s of SCENARIOS) {
      expect(reachableElements(s), s.id).toEqual([...STORY_ELEMENTS]);
      expect(s.customer.company, s.id).toMatch(/invented/);
    }
  });

  it('each push back: at least two objections, and at least one way to stall', () => {
    for (const s of SCENARIOS) {
      const beats = Object.values(s.beats);
      expect(new Set(beats.filter((b) => b.objection).map((b) => b.objection)).size, s.id).toBeGreaterThanOrEqual(2);
      expect(beats.some((b) => b.ending === 'stalls'), s.id).toBe(true);
    }
  });

  it('carry the hard cases: the carrier objection, the cost objection, and "it works today"', () => {
    const all = SCENARIOS.flatMap((s) => Object.values(s.beats).map((b) => b.objection ?? '')).join(' | ');
    expect(all).toMatch(/through my carrier/);
    expect(all).toMatch(/What does it cost/);
    expect(all).toMatch(/works today/);
  });

  it('give a second chance after a weak move, rather than ending at once', () => {
    for (const s of SCENARIOS) {
      const p = new Practice(s);
      const weak = p.options.findIndex((r) => r.move === 'pitch' || r.move === 'dismiss');
      expect(weak, s.id).toBeGreaterThanOrEqual(0);
      p.choose(weak);
      expect(p.ended, s.id).toBe(false);
    }
  });

  it('can each be played to a customer who wants to continue, touching all five', () => {
    for (const s of SCENARIOS) {
      const sum = best(s).summary();
      expect(sum.ending, s.id).toBe('continues');
      expect(sum.missing, s.id).toEqual([]);
    }
  });

  it('never run down the public internet or promise a result in a line that is rewarded', () => {
    for (const s of SCENARIOS) {
      for (const beat of Object.values(s.beats)) {
        for (const r of beat.replies ?? []) {
          if (!r.covers?.length) continue;
          expect(r.move, `${s.id}: "${r.say}"`).not.toBe('promise');
          expect(r.move, `${s.id}: "${r.say}"`).not.toBe('dismiss');
          expect(r.say).not.toMatch(/guarantee|faster|unreliable/i);
        }
      }
    }
  });
});

describe('A practice conversation', () => {
  it('opens with the customer speaking', () => {
    const p = new Practice(scenarioById('meridian-cto')!);
    expect(p.lines).toEqual([{ who: 'customer', text: expect.stringMatching(/why are you here/) }]);
    expect(p.ended).toBe(false);
    expect(p.options.length).toBe(3);
  });

  it('follows a seller who asks, explores and offers to verify, all in their own words', () => {
    const p = play('meridian-cto', [
      'Before I say anything, what are you trying to achieve with payments?',
      'Who does settlement depend on?',
      'There might be a more direct path between the two of you. Worth exploring?',
      'It does work. But can you see it and explain it to the board today?',
      'Before I promise anything, let us confirm they can connect.',
    ]);
    expect(p.ended).toBe(true);
    const s = p.summary();
    expect(s.ending).toBe('continues');
    expect(s.missing).toEqual([]);
    expect(s.objections).toEqual([{ objection: 'It works today. Why change it?', note: expect.stringMatching(/Granted what works/) }]);
    expect(s.turns).toBe(5);
  });

  it('lets a seller who led with the product recover by asking', () => {
    const p = play('meridian-cto', ['We have a platform that fixes that.', 'Fair. What are you trying to do?']);
    expect(p.lines.at(-1)?.text).toMatch(/settle the same way/);
    expect(p.summary().notes).toEqual([expect.stringMatching(/Led with a product/), 'Recovered by asking.']);
  });

  it('stalls a seller who keeps promising, and says so without a mark', () => {
    const p = play('meridian-cto', [0, 2, 1]);
    expect(p.ended).toBe(true);
    const s = p.summary();
    expect(s.ending).toBe('stalls');
    expect(s.objections[0]).toEqual({ objection: 'Can you promise that?', note: null });
    expect(JSON.stringify(s)).not.toMatch(/score|points|grade|\bpass\b|\bfail\b/i);
    expect(p.choose(0)).toBe(false);
    expect(p.say('one more thing')).toBe(false);
  });

  it('says it did not follow a line it cannot place, and the turn stays with the seller', () => {
    const p = new Practice(scenarioById('calder-architect')!);
    expect(p.say('Lovely weather for it.')).toBe(false);
    expect(p.missed).toBe(1);
    expect(p.lines.at(-1)).toEqual({ who: 'customer', text: 'I do not follow. Put that more plainly?' });
    expect(p.options.length).toBe(3);
    expect(p.say('What is on your list this year? What are you trying to do?')).toBe(true);
    expect(p.missed).toBe(0);
  });

  it('meets the carrier objection in the harder scenario and can answer it honestly', () => {
    const p = play('calder-architect', [
      'What is on your list for the network this year?',
      'What path does it take today?',
      'Could we look at where they could meet directly?',
    ]);
    expect(p.lines.at(-1)?.objection).toMatch(/through my carrier/);
    expect(p.say('That works well for one cloud. How many of those links would you need for all three?')).toBe(true);
    expect(p.summary().objections[0].note).toMatch(/Granted that their way works/);
  });

  it('does not take a denied promise for a promise', () => {
    const p = play('orchard-finance', [0, 'What does a slow morning cost you?', 1]);
    expect(p.lines.at(-1)?.objection).toBe('And if it does not work?');
    expect(p.say('I cannot guarantee anything until we find out where the scans go.')).toBe(true);
    expect(p.lines.at(-1)?.text).toMatch(/outside reading service/);
  });

  it('keeps nothing once it is thrown away, and limits how much it will take', () => {
    const p = new Practice(scenarioById('meridian-cto')!);
    p.say(`What do you need? ${'x'.repeat(2000)}`);
    expect(p.lines[1].text.length).toBeLessThanOrEqual(400);
    expect(Object.keys(p).sort()).not.toContain('history');
  });
});

describe('Understanding a typed line', () => {
  const reply = (move: Reply['move'], cues?: string[]): Reply => ({ move, say: '', to: 'x', ...(cues ? { cues } : {}) });

  it('has words for every move', () => {
    for (const m of MOVES) expect(MOVE_CUES[m].length, m).toBeGreaterThan(3);
  });

  it('tells a question about need from a pitch and a promise', () => {
    const options = [reply('ask-need'), reply('pitch'), reply('promise')];
    expect(understand('What are you trying to achieve?', options)?.move).toBe('ask-need');
    expect(understand('We offer a product with great features', options)?.move).toBe('pitch');
    expect(understand('I guarantee it will be faster', options)?.move).toBe('promise');
    expect(understand('hm', options)).toBeNull();
    expect(understand('The weather is nice', options)).toBeNull();
  });

  it('only ever answers with a reply that is on offer', () => {
    expect(understand('I guarantee it', [reply('ask-need'), reply('offer-verify')])).toBeNull();
  });

  it('weighs an author\'s own words above the general ones', () => {
    const options = [reply('pitch'), reply('ask-need', ['in the room'])];
    expect(understand('Our platform is great, but who should be in the room?', options)?.move).toBe('ask-need');
  });

  it('reads "I cannot promise" and "no guarantee" as the opposite of a promise', () => {
    const options = [reply('promise'), reply('offer-verify')];
    expect(understand("I can't guarantee that before we check which of them can connect", options)?.move).toBe('offer-verify');
    expect(understand('We will not promise anything; I promise only to find out', options)?.move).toBe('offer-verify');
  });

  it('hears a denial through the whole clause, and no further', () => {
    const options = [reply('pitch'), reply('ask-dependency')];
    // Said and then set aside in the same breath: not a pitch.
    expect(understand('I am not here to tell you about our platform. How many clouds does your traffic move between?', options)?.move).toBe('ask-dependency');
    expect(understand("I don't want to walk you through our product today", options)).toBeNull();
    // A "not" in an earlier clause does not reach a pitch made after it.
    expect(understand('It is not cheap, but our platform does all of that', options)?.move).toBe('pitch');
    expect(understand('No problem. Let me show you our platform', options)?.move).toBe('pitch');
    expect(understand('I do not know your numbers yet but we offer exactly this', options)?.move).toBe('pitch');
  });
});
