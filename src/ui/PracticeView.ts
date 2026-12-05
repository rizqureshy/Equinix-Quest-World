import { PLACE } from '../brand';
import { STORY_ELEMENTS, STORY_WORDS } from '../quests/001-invisible-city/scenario';
import { Practice } from '../practice/Practice';
import { SCENARIOS } from '../practice/scenarios';
import type { Scenario, Summary } from '../practice/types';

export interface PracticeHandlers {
  /** A conversation was begun with this customer. */
  started(scenario: Scenario): void;
  /** A conversation reached an ending. Carries what it touched, never what was typed. */
  finished(scenario: Scenario, summary: Summary): void;
}

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Record<string, string> = {}, text?: string): HTMLElementTagNameMap[K] => {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  if (text !== undefined) node.textContent = text;
  return node;
};

/** What a finished conversation is called, in words. */
export const endingWords = (s: Summary): string => (s.ending === 'continues' ? 'The customer wants to go on.' : 'The customer has stopped listening. It happens. Try another way in.');

/** The notes a seller can take away: what the conversation touched, never their own words. */
export function callNotes(scenario: Scenario, s: Summary): string {
  const mark = (on: boolean): string => (on ? '[x]' : '[ ]');
  return [
    `${PLACE}: practice notes`,
    '(working concept, invented customer; nothing here describes a real company)',
    '',
    `Customer: ${scenario.customer.name}, ${scenario.customer.role}, ${scenario.customer.company}`,
    `How it ended: ${endingWords(s)}`,
    '',
    'What your conversation touched:',
    ...STORY_ELEMENTS.map((e) => `  ${mark(s.covered.includes(e))} ${STORY_WORDS[e].label}`),
    '',
    ...(s.objections.length ? ['Objections you met:', ...s.objections.map((o) => `  "${o.objection}"  ${o.note ?? 'Left unanswered.'}`), ''] : []),
    ...(s.notes.length ? ['What happened, in order:', ...s.notes.map((n) => `  - ${n}`), ''] : []),
    'Questions to keep handy:',
    ...STORY_ELEMENTS.map((e) => `  - ${STORY_WORDS[e].ask}`),
    '',
    'Your own words are not here. They were never kept.',
    '',
  ].join('\n');
}

/**
 * The practice room: a customer who answers what you say and pushes back. You can type a
 * line in your own words or pick one. At the end it says what the conversation touched, as
 * observations. What is typed stays in this object and goes when the sheet closes.
 */
export class PracticeView {
  private session!: Practice;
  private shown = 0;
  private picker = el('div', { class: 'practice-pick', role: 'group', 'aria-label': 'Choose a customer' });
  private brief = el('p', { class: 'practice-brief' });
  private log = el('ol', { class: 'talk', 'aria-live': 'polite', 'aria-label': 'The conversation', tabindex: '0' });
  private form = el('form', { class: 'talk-say' });
  private input = el('input', { type: 'text', maxlength: '400', autocomplete: 'off', 'aria-label': 'Say it in your own words', placeholder: 'Say it in your own words' });
  private lines = el('details', { class: 'talk-lines' });
  private choices = el('div', { class: 'talk-choices' });
  private after = el('div', { class: 'practice-after' });

  constructor(
    root: HTMLElement,
    private handlers: PracticeHandlers,
    first: string | null = null,
  ) {
    const send = el('button', { type: 'submit' }, 'Say');
    this.form.append(this.input, send);
    this.form.addEventListener('submit', (e) => {
      e.preventDefault();
      const text = this.input.value;
      if (!text.trim()) return;
      this.input.value = '';
      const followed = this.session.say(text);
      // After two lines it could not follow, the lines to pick from open by themselves.
      if (!followed && this.session.missed >= 2) this.lines.open = true;
      this.render();
    });
    this.lines.append(el('summary', {}, 'Or pick a line'), this.choices);
    root.append(
      this.picker,
      this.brief,
      this.log,
      this.form,
      this.lines,
      this.after,
      el('p', { class: 'stop-aside' }, 'What you type stays in this page. It is not stored or sent anywhere.'),
    );
    this.begin(SCENARIOS.find((s) => s.id === first) ?? SCENARIOS[0]);
  }

  private begin(scenario: Scenario): void {
    this.session = new Practice(scenario);
    this.shown = 0;
    this.log.replaceChildren();
    this.after.replaceChildren();
    this.lines.open = false;
    this.picker.replaceChildren();
    for (const s of SCENARIOS) {
      const b = el('button', { type: 'button', 'aria-pressed': String(s.id === scenario.id) });
      b.textContent = s.tab;
      b.title = s.title;
      b.addEventListener('click', () => this.begin(s));
      this.picker.append(b);
    }
    this.brief.replaceChildren(
      el('strong', {}, `${scenario.title}. `),
      el('span', { class: 'level' }, `${scenario.level}. `),
      document.createTextNode(`${scenario.customer.role}, ${scenario.customer.company}. ${scenario.situation}`),
    );
    this.handlers.started(scenario);
    this.render();
  }

  private render(): void {
    const { lines, scenario } = this.session;
    for (; this.shown < lines.length; this.shown += 1) {
      const line = lines[this.shown];
      const item = el('li', { class: line.who === 'customer' ? 'them' : 'you' });
      item.append(el('span', { class: 'who' }, line.who === 'customer' ? `${scenario.customer.name}${line.objection ? ' · objection' : ''}` : 'You'), document.createTextNode(line.text));
      this.log.append(item);
    }
    this.log.scrollTop = this.log.scrollHeight;

    const ended = this.session.ended;
    this.form.hidden = ended;
    this.lines.hidden = ended;
    this.choices.replaceChildren();
    if (!ended) {
      this.session.options.forEach((reply, i) => {
        const say = el('button', { type: 'button' }, reply.say);
        say.addEventListener('click', () => {
          this.session.choose(i);
          this.render();
        });
        this.choices.append(say);
      });
      return;
    }
    if (this.after.childElementCount) return;
    const summary = this.session.summary();
    this.handlers.finished(scenario, summary);
    this.showSummary(scenario, summary);
  }

  private showSummary(scenario: Scenario, s: Summary): void {
    const box = el('section', { class: 'practice-summary', 'aria-label': 'What this conversation did' });
    box.append(el('h3', {}, 'What this conversation did'), el('p', { class: 'ending' }, endingWords(s)));
    const list = el('ul', { class: 'elements' });
    for (const e of STORY_ELEMENTS) {
      const on = s.covered.includes(e);
      const item = el('li', { class: on ? 'on' : 'off' });
      // A filled or an open mark, and the word beside it: never colour alone.
      item.append(el('span', { class: 'mark', 'aria-hidden': 'true' }, on ? '●' : '○'), document.createTextNode(`${STORY_WORDS[e].label} · ${on ? 'touched' : 'not yet'}`));
      list.append(item);
    }
    box.append(list);
    if (s.objections.length) {
      box.append(el('h4', {}, 'Objections you met'));
      const met = el('ul', { class: 'met' });
      for (const o of s.objections) {
        const item = el('li');
        item.append(el('span', { class: 'said' }, `“${o.objection}”`), document.createTextNode(` ${o.note ?? 'Left unanswered.'}`));
        met.append(item);
      }
      box.append(met);
    }
    const next = s.missing[0];
    box.append(el('p', { class: 'next' }, next ? `Next time, try asking: “${STORY_WORDS[next].ask}”` : s.ending === 'continues' ? 'All five touched. Try a harder customer.' : 'All five touched, and it still stalled: look at how the objections were answered.'));

    const row = el('div', { class: 'practice-actions' });
    const again = el('button', { type: 'button' }, 'Try again');
    again.addEventListener('click', () => this.begin(scenario));
    const other = el('button', { type: 'button' }, 'Another customer');
    other.addEventListener('click', () => this.begin(SCENARIOS[(SCENARIOS.indexOf(scenario) + 1) % SCENARIOS.length]));
    const notes = el('button', { type: 'button' }, 'Download my call notes');
    notes.addEventListener('click', () => {
      const url = URL.createObjectURL(new Blob([callNotes(scenario, s)], { type: 'text/plain' }));
      const a = el('a', { href: url, download: `practice-notes-${scenario.id}.txt` });
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
    });
    row.append(again, other, notes);
    box.append(row);
    this.after.append(box);
    box.scrollIntoView({ block: 'nearest' });
  }
}
