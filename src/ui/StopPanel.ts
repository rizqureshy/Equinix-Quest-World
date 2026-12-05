import type { StopView } from '../tour/AtriumTour';
import { CONVERSATION, CUSTOMER } from '../tour/conversation';
import { assetUrl } from '../world/assets';

export interface StopPanelHandlers {
  onClose(): void;
  onEnterSimulation(): void;
  /** What this visit has done so far, one line each, oldest first. */
  trail(): string[];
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

  update(view: StopView | null): void {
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
    status.append(el('span', { class: 'mark', 'aria-hidden': 'true' }, view.status === 'working' ? '●' : '○'), document.createTextNode(`${view.name} · ${view.status === 'working' ? 'Working' : 'Sample'} · ${view.index} of ${view.total}`));
    this.root.append(close, status, el('h2', { id: 'stop-title' }, view.title));
    for (const line of view.body) this.root.append(el('p', { class: 'stop-body' }, line));

    const body = el('div', { class: 'stop-content' });
    this.root.append(body);
    if (view.id === 'simulation') this.simulation(body);
    else if (view.id === 'film') this.film(body);
    else if (view.id === 'library') this.library(body);
    else if (view.id === 'conversation') this.conversation(body);
    else if (view.id === 'window') this.window(body);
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
    for (const f of FILES) {
      const item = el('li');
      const link = el('a', { href: assetUrl(`atrium/${f.file}`), download: f.file });
      link.append(el('span', { class: 'file-name' }, f.name), el('span', { class: 'file-kind' }, 'PDF · download'));
      item.append(link, el('p', {}, f.about));
      list.append(item);
    }
    body.append(list);
  }

  private conversation(body: HTMLElement): void {
    const log = el('ol', { class: 'talk', 'aria-live': 'polite' });
    const choices = el('div', { class: 'talk-choices' });
    body.append(log, choices);
    const turn = (key: string): void => {
      const t = CONVERSATION[key];
      const line = el('li', { class: 'them' });
      line.append(el('span', { class: 'who' }, CUSTOMER), document.createTextNode(t.customer));
      log.append(line);
      choices.replaceChildren();
      if (t.choices) {
        for (const c of t.choices) {
          const say = el('button', { type: 'button' }, c.say);
          say.addEventListener('click', () => {
            const mine = el('li', { class: 'you' });
            mine.append(el('span', { class: 'who' }, 'You'), document.createTextNode(c.say));
            log.append(mine);
            turn(c.to);
          });
          choices.append(say);
        }
      } else {
        if (t.note) log.append(el('li', { class: 'note' }, t.note));
        const again = el('button', { type: 'button' }, 'Try another opening');
        again.addEventListener('click', () => {
          log.replaceChildren();
          turn('start');
        });
        choices.append(again);
      }
      log.scrollTop = log.scrollHeight;
    };
    turn('start');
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
    const lines = this.handlers.trail();
    const list = el('ol', { class: 'trail' });
    for (const line of lines) list.append(el('li', {}, line));
    if (!lines.length) list.append(el('li', {}, 'Nothing yet. Open something and it will be here.'));
    const save = el('button', { type: 'button' }, 'Download my trail');
    save.addEventListener('click', () => {
      const text = ['Equinix QuestWorld: my trail', '(working concept, synthetic content)', '', ...this.handlers.trail().map((l, i) => `${i + 1}. ${l}`), ''].join('\n');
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
