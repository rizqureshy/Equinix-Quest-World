import * as THREE from 'three';
import type { CardView, LabelSpec, QuestStatusView, StoryCheck } from '../quests/001-invisible-city/InvisibleCityQuest';
import { STORY_ELEMENTS, STORY_WORDS, type Reach, type StoryElement } from '../quests/001-invisible-city/scenario';

export interface OverlayHandlers {
  onCardClose(): void;
  onStoryToggle(element: StoryElement): void;
  onStoryClose(): void;
  /** Returns keyboard focus to the world after a button here has been used. */
  focusWorld(): void;
}

/** A shape for each kind of reach, so that what something is never rests on colour. */
const GLYPH: Record<Reach | 'linked', string> = {
  source: '■',
  'same-facility': '◆',
  platform: '◇',
  unverified: '?',
  route: '○',
  linked: '●',
};

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Record<string, string> = {}, text?: string): HTMLElementTagNameMap[K] => {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  if (text !== undefined) node.textContent = text;
  return node;
};

/**
 * What a quest shows on top of the world: names that sit beside the things they name, one
 * small card for whatever is being looked at, and a quiet line saying who the player is.
 * No dashboard: everything here is either attached to an object or a single line of text.
 */
export class Overlay {
  private labelLayer = el('div', { id: 'spatial', 'aria-hidden': 'true' });
  private labels = new Map<string, { root: HTMLElement; key: string }>();

  private status = el('aside', { id: 'quest-status', 'aria-label': 'Where you are in this quest' });
  private chapter = el('p', { id: 'quest-chapter' });
  private role = el('p', { id: 'quest-role' });
  private capacity = el('p', { id: 'quest-capacity' });
  private legend = el('ul', { id: 'quest-legend', 'aria-label': 'What the lines mean' });
  private statusKey = '';

  private card = el('section', { id: 'card', role: 'group', 'aria-labelledby': 'card-title', 'aria-live': 'polite' });
  private cardTag = el('p', { id: 'card-tag' });
  private cardTitle = el('h2', { id: 'card-title' });
  private cardBody = el('div', { id: 'card-body' });
  private cardNote = el('p', { id: 'card-note' });
  private cardPrimary = el('button', { id: 'card-primary', type: 'button', class: 'primary' });
  private cardSecondary = el('button', { id: 'card-secondary', type: 'button' });
  private cardKey = '';
  private cardRun: { primary: (() => void) | null; secondary: (() => void) | null } = { primary: null, secondary: null };

  private story = el('section', { id: 'story', 'aria-labelledby': 'story-heading' });
  private storyList = el('ul', { id: 'story-list' });
  private storyKey = '';

  private point = new THREE.Vector3();

  constructor(
    root: HTMLElement,
    private handlers: OverlayHandlers,
  ) {
    this.status.hidden = true;
    this.status.append(this.chapter, this.role, this.capacity, this.legend);
    const sample = (kind: string, text: string): HTMLLIElement => {
      const li = el('li');
      li.append(el('span', { class: `line ${kind}` }), el('span', {}, text));
      return li;
    };
    this.legend.append(
      sample('existing', 'The way payments travel today'),
      sample('possible', 'Could be connected'),
      sample('active', 'Connected'),
      sample('unverified', 'Needs verification'),
    );

    this.card.hidden = true;
    const close = el('button', { id: 'card-close', type: 'button', 'aria-label': 'Close' }, '×');
    const buttons = el('div', { class: 'card-buttons' });
    buttons.append(this.cardPrimary, this.cardSecondary);
    this.card.append(close, this.cardTag, this.cardTitle, this.cardBody, this.cardNote, buttons);
    close.addEventListener('click', () => {
      handlers.onCardClose();
      handlers.focusWorld();
    });
    this.cardPrimary.addEventListener('click', () => {
      this.cardRun.primary?.();
      handlers.focusWorld();
    });
    this.cardSecondary.addEventListener('click', () => {
      this.cardRun.secondary?.();
      handlers.focusWorld();
    });

    this.story.hidden = true;
    const done = el('button', { id: 'story-close', type: 'button' }, 'Done');
    done.addEventListener('click', () => {
      handlers.onStoryClose();
      handlers.focusWorld();
    });
    this.story.append(
      el('h2', { id: 'story-heading' }, 'Your opening, beside five things worth saying'),
      this.storyList,
      el('p', { class: 'panel-note' }, 'Mark the ones you covered. Nobody is scoring this, and nothing you wrote is kept.'),
      done,
    );

    // Underneath the rest of the HUD, so that a card never covers the action list, the
    // request line or Quinn's captions.
    root.prepend(this.labelLayer, this.status, this.card, this.story);
  }

  get cardOpen(): boolean {
    return !this.card.hidden;
  }

  /** Projects a world point to the screen. Returns false when it is behind the viewer. */
  private project(at: THREE.Vector3, camera: THREE.Camera, width: number, height: number): { x: number; y: number; depth: number } | null {
    this.point.copy(at).applyMatrix4(camera.matrixWorldInverse);
    const depth = -this.point.z;
    if (depth <= 0.2) return null;
    this.point.applyMatrix4(camera.projectionMatrix);
    return { x: (this.point.x * 0.5 + 0.5) * width, y: (-this.point.y * 0.5 + 0.5) * height, depth };
  }

  update(camera: THREE.Camera, width: number, height: number, labels: LabelSpec[], card: CardView | null, status: QuestStatusView | null, story: StoryCheck | null): void {
    this.updateLabels(camera, width, height, labels, card?.id ?? null);
    this.updateStatus(status);
    this.updateCard(camera, width, height, card);
    this.updateStory(story);
  }

  private updateLabels(camera: THREE.Camera, width: number, height: number, labels: LabelSpec[], cardId: string | null): void {
    const live = new Set<string>();
    for (const spec of labels) {
      live.add(spec.id);
      let entry = this.labels.get(spec.id);
      if (!entry) {
        entry = { root: el('div', { class: 'tag' }), key: '' };
        this.labelLayer.append(entry.root);
        this.labels.set(spec.id, entry);
      }
      const key = `${spec.title}|${spec.sub}|${spec.reach}`;
      if (key !== entry.key) {
        entry.key = key;
        entry.root.replaceChildren();
        const title = el('span', { class: 'tag-title' });
        if (spec.reach) title.append(el('span', { class: `glyph ${spec.reach}` }, GLYPH[spec.reach]));
        title.append(document.createTextNode(spec.title));
        entry.root.append(title);
        if (spec.sub) entry.root.append(el('span', { class: 'tag-sub' }, spec.sub));
      }
      const p = this.project(spec.at, camera, width, height);
      // The thing being looked at is named by its card; its tag steps aside.
      const alpha = p && spec.id !== cardId ? spec.alpha * Math.min(1, Math.max(0, (84 - p.depth) / 20)) : 0;
      entry.root.style.opacity = alpha.toFixed(2);
      if (p && alpha > 0.01) entry.root.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px) translate(-50%, -100%)`;
    }
    for (const [id, entry] of this.labels) {
      if (!live.has(id)) {
        entry.root.remove();
        this.labels.delete(id);
      }
    }
  }

  private updateStatus(status: QuestStatusView | null): void {
    const key = status ? `${status.chapter}|${status.role}|${status.capacity?.left}|${status.lens}` : '';
    if (key === this.statusKey) return;
    this.statusKey = key;
    this.status.hidden = !status;
    if (!status) return;
    this.chapter.hidden = !status.chapter;
    this.chapter.textContent = status.chapter ?? '';
    this.role.textContent = status.role;
    this.capacity.hidden = !status.capacity;
    if (status.capacity) {
      const { left, total } = status.capacity;
      this.capacity.replaceChildren(
        el('span', { class: 'beads', 'aria-hidden': 'true' }, '●'.repeat(left) + '○'.repeat(total - left)),
        document.createTextNode(`${left} of ${total} connections left to make`),
      );
    }
    this.legend.hidden = !status.lens;
  }

  private updateCard(camera: THREE.Camera, width: number, height: number, card: CardView | null): void {
    const key = card ? JSON.stringify([card.id, card.title, card.tag, card.body, card.note, card.primary?.label, card.secondary?.label]) : '';
    if (key !== this.cardKey) {
      this.cardKey = key;
      this.card.hidden = !card;
      if (card) {
        this.cardTag.hidden = !card.tag;
        this.cardTag.replaceChildren();
        if (card.tag && card.reach) this.cardTag.append(el('span', { class: `glyph ${card.reach}` }, GLYPH[card.reach]), document.createTextNode(card.tag));
        this.cardTitle.textContent = card.title;
        this.cardBody.replaceChildren(...card.body.map((line) => el('p', {}, line)));
        this.cardNote.hidden = !card.note;
        this.cardNote.textContent = card.note ?? '';
        this.cardPrimary.hidden = !card.primary;
        this.cardPrimary.textContent = card.primary?.label ?? '';
        this.cardSecondary.hidden = !card.secondary;
        this.cardSecondary.textContent = card.secondary?.label ?? '';
      }
    }
    if (!card) return;
    this.cardRun.primary = card.primary?.run ?? null;
    this.cardRun.secondary = card.secondary?.run ?? null;

    // The card sits beside the thing it describes, and stays on screen wherever that is.
    const w = this.card.offsetWidth || 300;
    const h = this.card.offsetHeight || 200;
    const p = this.project(card.at, camera, width, height);
    let x = p ? p.x + 26 : width - w - 20;
    let y = p ? p.y - h * 0.35 : height * 0.3;
    if (p && x + w > width - 16) x = p.x - 26 - w;
    x = Math.min(width - w - 16, Math.max(16, x));
    y = Math.min(height - h - 210, Math.max(64, y));
    this.card.style.transform = `translate(${x.toFixed(0)}px, ${Math.max(64, y).toFixed(0)}px)`;
  }

  private updateStory(story: StoryCheck | null): void {
    const key = story ? STORY_ELEMENTS.map((e) => (story.marked.has(e) ? '1' : '0')).join('') : '';
    if (key === this.storyKey) return;
    const focused = document.activeElement instanceof HTMLElement ? document.activeElement.dataset.element : undefined;
    this.storyKey = key;
    this.story.hidden = !story;
    if (!story) return;
    this.storyList.replaceChildren(
      ...STORY_ELEMENTS.map((element) => {
        const marked = story.marked.has(element);
        const words = STORY_WORDS[element];
        const button = el('button', { type: 'button', 'aria-pressed': String(marked), 'data-element': element });
        button.append(el('span', { class: 'mark', 'aria-hidden': 'true' }, marked ? '✓' : '○'), el('span', { class: 'what' }, words.label));
        if (!marked) button.append(el('span', { class: 'ask' }, words.ask));
        button.addEventListener('click', () => this.handlers.onStoryToggle(element));
        const li = el('li');
        li.append(button);
        return li;
      }),
    );
    if (focused) this.storyList.querySelector<HTMLElement>(`[data-element="${focused}"]`)?.focus();
  }
}
