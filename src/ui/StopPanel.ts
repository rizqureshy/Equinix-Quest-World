import { DEBRIEF, offeringName } from '../debrief/debrief';
import { COMPANY, PLACE } from '../brand';
import { PracticeView, type PracticeHandlers } from './PracticeView';
import { assetUrl } from '../world/assets';

/** What the sheet is given to draw: a stop of the Atrium, or the debrief. */
export interface PanelView {
  id: string;
  name: string;
  title: string;
  /** Whether it does the real thing, shows what it would be, or is waiting for a review. */
  status: 'working' | 'sample' | 'draft';
  statusNote: string;
  body: string[];
  /** Where it stands among the stops, if it is one. */
  index?: number;
  total?: number;
}

const STATUS_WORD = { working: 'Working', sample: 'Sample', draft: 'Draft, not reviewed' } as const;

/** The debrief, as a sheet. Its words come from content/debrief/portfolio.json. */
export const DEBRIEF_VIEW: PanelView = {
  id: 'debrief',
  name: 'Debrief',
  title: 'What you saw, and what it is called',
  status: DEBRIEF.status === 'reviewed' ? 'working' : 'draft',
  statusNote: DEBRIEF.status === 'reviewed' ? `Reviewed by ${DEBRIEF.reviewedBy} on ${DEBRIEF.reviewedOn}.` : DEBRIEF.note,
  body: ['The simulation used plain words on purpose. This sets them beside the real portfolio.'],
};

export interface StopPanelHandlers {
  onClose(): void;
  onEnterSimulation(): void;
  /** The visitor asked for the debrief. */
  onDebrief(): void;
  /** What this visit has done so far, one line each, oldest first. */
  trail(): string[];
  /** Where the learner stands in the course. */
  progress(): { complete: boolean; reported: boolean; parts: { label: string; done: boolean; required: boolean }[] };
  /** What the practice room reports: that a conversation began, and what one touched. */
  practice: PracticeHandlers;
  /** The customer to open the practice room with, if one was asked for. */
  practiceScenario(): string | null;
  /** Returns keyboard focus to the world after a button here has been used. */
  focusWorld(): void;
}

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Record<string, string> = {}, text?: string): HTMLElementTagNameMap[K] => {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  if (text !== undefined) node.textContent = text;
  return node;
};

/** The files in the Library. Both are made by `scripts/handouts.mjs` from invented content. */
const FILES = [
  { file: 'meridian-discovery-brief.pdf', name: 'Meridian discovery brief', about: 'One page: the situation, what to ask, what to verify first.' },
  { file: 'conversation-guide.pdf', name: 'Conversation guide', about: 'Five things worth saying in an opening, with an example of each.' },
];

/**
 * The sheet that shows what one stop of the Atrium does: the film, the files, the practice
 * conversation, the window, the trail. It sits in the same side column as a quest's card, so
 * it follows the same layout rules and never lands on anything.
 */
export class StopPanel {
  private root = el('section', { id: 'stop', role: 'group', 'aria-labelledby': 'stop-title' });
  private key = '';
  private video: HTMLVideoElement | null = null;

  constructor(
    side: HTMLElement,
    private handlers: StopPanelHandlers,
  ) {
    this.root.hidden = true;
    side.append(this.root);
  }

  get open(): boolean {
    return !this.root.hidden;
  }

  update(view: PanelView | null): void {
    const key = view ? view.id : '';
    if (key === this.key) return;
    this.key = key;
    // A film left playing behind a closed panel would be a voice from nowhere.
    this.video?.pause();
    this.video = null;
    this.root.replaceChildren();
    this.root.hidden = !view;
    this.root.dataset.stop = key;
    if (!view) return;

    const close = el('button', { type: 'button', class: 'stop-close', 'aria-label': 'Close' }, '×');
    close.addEventListener('click', () => {
      this.handlers.onClose();
      this.handlers.focusWorld();
    });
    const status = el('p', { class: `stop-status ${view.status}` });
    // A filled mark for what works and an open one for a sample: a shape, not only a colour.
    status.append(
      el('span', { class: 'mark', 'aria-hidden': 'true' }, view.status === 'working' ? '●' : '○'),
      document.createTextNode(`${view.name} · ${STATUS_WORD[view.status]}${view.index ? ` · ${view.index} of ${view.total}` : ''}`),
    );
    this.root.append(close, status, el('h2', { id: 'stop-title' }, view.title));
    for (const line of view.body) this.root.append(el('p', { class: 'stop-body' }, line));

    const body = el('div', { class: 'stop-content' });
    this.root.append(body);
    if (view.id === 'simulation') this.simulation(body);
    else if (view.id === 'film') this.film(body);
    else if (view.id === 'library') this.library(body);
    else if (view.id === 'conversation') this.conversation(body);
    else if (view.id === 'window') this.window(body);
    else if (view.id === 'debrief') this.debrief(body);
    else this.trail(body);

    this.root.append(el('p', { class: 'stop-note' }, view.statusNote));
  }

  private simulation(body: HTMLElement): void {
    const go = el('button', { type: 'button', class: 'primary' }, 'Step into the Invisible City');
    go.addEventListener('click', () => {
      this.handlers.onEnterSimulation();
      this.handlers.focusWorld();
    });
    body.append(go, el('p', { class: 'stop-aside' }, 'About three minutes. You only click: the walking is done for you.'));
    // The debrief names real products, so it is offered only where the company is named.
    if (COMPANY) {
      const read = el('button', { type: 'button', class: 'secondary' }, 'Read the debrief');
      read.addEventListener('click', () => this.handlers.onDebrief());
      body.append(read, el('p', { class: 'stop-aside' }, 'What the simulation showed, set beside the real portfolio.'));
    }
  }

  private debrief(body: HTMLElement): void {
    const names = (ids: string[]): HTMLElement | null => {
      if (!ids.length) return null;
      const row = el('p', { class: 'chips' });
      for (const id of ids) {
        const chip = el('button', { type: 'button', class: 'chip' }, offeringName(id));
        chip.addEventListener('click', () => {
          const target = body.querySelector<HTMLDetailsElement>(`details[data-offering="${id}"]`);
          if (!target) return;
          target.open = true;
          target.scrollIntoView({ block: 'nearest' });
          target.querySelector('summary')?.focus();
        });
        row.append(chip);
      }
      return row;
    };
    const section = (title: string): HTMLElement => {
      const box = el('section', { class: 'debrief-part' });
      box.append(el('h3', {}, title));
      body.append(box);
      return box;
    };

    const saw = section('In the simulation');
    for (const m of DEBRIEF.moments) {
      const item = el('div', { class: 'moment' });
      item.append(el('p', { class: 'saw' }, m.saw), el('p', {}, m.means));
      const chips = names(m.offerings);
      if (chips) item.append(chips);
      saw.append(item);
    }

    const all = section('The portfolio, briefly');
    for (const o of DEBRIEF.offerings) {
      const d = el('details', { 'data-offering': o.id });
      d.append(el('summary', {}, o.name));
      const dl = el('dl');
      for (const [term, text] of [['What it is', o.what], ['When it fits', o.fits], ['Ask', o.ask], ['Verify first', o.verify]] as const) dl.append(el('dt', {}, term), el('dd', {}, text));
      d.append(dl);
      all.append(d);
    }

    const hard = section('Beyond the easy case');
    for (const h of DEBRIEF.harder) {
      const item = el('div', { class: 'moment' });
      item.append(el('p', { class: 'saw' }, h.case), el('p', {}, h.point));
      const chips = names(h.offerings);
      if (chips) item.append(chips);
      hard.append(item);
    }

    section('Prices').append(el('p', {}, DEBRIEF.pricing));

    const src = section('Written from');
    const list = el('ul', { class: 'sources' });
    for (const s of DEBRIEF.sources) {
      const item = el('li');
      item.append(el('a', { href: s.url, target: '_blank', rel: 'noopener noreferrer' }, s.label));
      list.append(item);
    }
    src.append(list);

    const pdf = el('a', { class: 'file-link', href: assetUrl('atrium/portfolio-map.pdf'), download: 'portfolio-map.pdf' }, 'Download this as a page (PDF)');
    body.append(pdf);
  }

  private film(body: HTMLElement): void {
    const video = el('video', { controls: '', playsinline: '', preload: 'metadata', poster: assetUrl('atrium/invisible-city.jpg'), 'aria-label': 'The Invisible City, a short film captured from the simulation' });
    video.append(
      el('source', { src: assetUrl('atrium/invisible-city.mp4'), type: 'video/mp4' }),
      // The same film for a browser built without H.264.
      el('source', { src: assetUrl('atrium/invisible-city.webm'), type: 'video/webm' }),
      el('track', { kind: 'captions', srclang: 'en', label: 'English', src: assetUrl('atrium/invisible-city.vtt'), default: '' }),
    );
    this.video = video;
    body.append(video, el('p', { class: 'stop-aside' }, 'Silent, with captions. Forty seconds.'));
  }

  private library(body: HTMLElement): void {
    const list = el('ul', { class: 'files' });
    // The portfolio map names real products, so it is offered only where the company is named.
    const files = COMPANY ? [...FILES, { file: 'portfolio-map.pdf', name: 'From the simulation to the portfolio', about: `What the simulation showed, beside the public portfolio. ${STATUS_WORD[DEBRIEF_VIEW.status]}.` }] : FILES;
    for (const f of files) {
      const item = el('li');
      const link = el('a', { href: assetUrl(`atrium/${f.file}`), download: f.file });
      link.append(el('span', { class: 'file-name' }, f.name), el('span', { class: 'file-kind' }, 'PDF · download'));
      item.append(link, el('p', {}, f.about));
      list.append(item);
    }
    body.append(list);
  }

  private conversation(body: HTMLElement): void {
    new PracticeView(body, this.handlers.practice, this.handlers.practiceScenario());
  }

  private window(body: HTMLElement): void {
    const frame = el('div', { class: 'pane' });
    const bar = el('div', { class: 'pane-bar', 'aria-hidden': 'true' });
    bar.append(el('span', { class: 'dots' }, '● ● ●'), el('span', { class: 'address' }, 'questworld / field-notes'));
    const page = el('div', { class: 'pane-page', tabindex: '0', role: 'document', 'aria-label': 'Field notes: a page shown inside QuestWorld' });
    frame.append(bar, page);
    body.append(frame);
    // The page is a file of our own, shown in its own style scope so it cannot disturb the HUD.
    const scope = page.attachShadow({ mode: 'open' });
    scope.innerHTML = '<p style="font: 0.85rem system-ui; color: #667; padding: 1rem">Opening the page…</p>';
    fetch(assetUrl('atrium/field-notes.html'))
      .then((r) => (r.ok ? r.text() : Promise.reject(new Error(String(r.status)))))
      .then((html) => {
        if (this.key === 'window') scope.innerHTML = html;
      })
      .catch(() => {
        scope.innerHTML = '<p style="font: 0.85rem system-ui; color: #667; padding: 1rem">The page could not be opened.</p>';
      });
  }

  private trail(body: HTMLElement): void {
    // Where the learner stands: a filled or an open mark and the words, never colour alone.
    const progress = this.handlers.progress();
    const parts = el('ul', { class: 'progress', 'aria-label': 'Where you stand in the course' });
    for (const part of progress.parts) {
      const item = el('li', { class: part.done ? 'on' : 'off' });
      item.append(el('span', { class: 'mark', 'aria-hidden': 'true' }, part.done ? '●' : '○'), document.createTextNode(`${part.label}${part.done ? '' : part.required ? ' · still to do' : ' · optional'}`));
      parts.append(item);
    }
    const reported = progress.reported ? ' This is reported to the learning system you came from.' : ' Nobody is told: this was not launched from a learning system.';
    body.append(parts, el('p', { class: 'stop-aside progress-note' }, `${progress.complete ? 'Course complete.' : 'The course is complete when the simulation is finished and one conversation has been played to an end.'}${reported}`));
    const lines = this.handlers.trail();
    const list = el('ol', { class: 'trail' });
    for (const line of lines) list.append(el('li', {}, line));
    if (!lines.length) list.append(el('li', {}, 'Nothing yet. Open something and it will be here.'));
    const save = el('button', { type: 'button' }, 'Download my trail');
    save.addEventListener('click', () => {
      const now = this.handlers.progress();
      const text = [
        `${PLACE}: my trail`,
        '(working concept, synthetic content)',
        '',
        now.complete ? 'Course complete.' : 'Course not yet complete.',
        ...now.parts.map((p) => `  ${p.done ? '[x]' : '[ ]'} ${p.label}`),
        '',
        ...this.handlers.trail().map((l, i) => `${i + 1}. ${l}`),
        '',
      ].join('\n');
      const url = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
      const a = el('a', { href: url, download: 'questworld-trail.txt' });
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      this.handlers.focusWorld();
    });
    body.append(list, save);
  }
}
