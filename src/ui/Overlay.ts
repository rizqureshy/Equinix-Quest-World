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

export interface TagBox {
  x: number;
  y: number;
  w: number;
  h: number;
  depth: number;
}

/**
 * Finds a place for each name tag so that none covers another and none runs off the side.
 * A tag is anchored by the middle of its bottom edge. Nearer things keep their place; a tag
 * that would cover one already placed is lifted just clear of it.
 */
export function placeTags<T extends TagBox>(tags: readonly T[], width: number, gap = 4): T[] {
  const placed: T[] = [];
  for (const tag of [...tags].sort((a, b) => a.depth - b.depth)) {
    const half = tag.w / 2;
    const x = width > tag.w + 16 ? Math.min(width - half - 8, Math.max(half + 8, tag.x)) : width / 2;
    let y = tag.y;
    for (let tries = 0; tries < placed.length + 1; tries++) {
      const hit = placed.find((o) => Math.abs(o.x - x) < (o.w + tag.w) / 2 + gap && y > o.y - o.h - gap && y - tag.h < o.y + gap);
      if (!hit) break;
      y = hit.y - hit.h - gap;
    }
    placed.push({ ...tag, x, y });
  }
  return placed;
}

/**
 * What a quest shows on top of the world: names that sit beside the things they name, one
 * small card for whatever is being looked at, and a quiet line saying who the player is.
 * No dashboard: everything here is either attached to an object or a single line of text.
 */
export class Overlay {
  private labelLayer = el('div', { id: 'spatial', 'aria-hidden': 'true' });
  private labels = new Map<string, { root: HTMLElement; key: string; w: number; h: number }>();
  /** Where the read-once things go: the card and the list after the player's answer. */
  private side = el('div', { id: 'side' });
  private sideBox: DOMRect | null = null;
  private sideAge = 0;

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
    this.side.append(this.card, this.story);
    root.prepend(this.labelLayer, this.side);
    // Where the player is in the quest sits in the top row, which reflows around it.
    (root.querySelector('#top') ?? root).prepend(this.status);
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

  update(camera: THREE.Camera, width: number, height: number, labels: LabelSpec[], card: CardView | null, status: QuestStatusView | null, story: StoryCheck | null, openLabel: string | null = null): void {
    this.updateLabels(camera, width, height, labels, card?.id ?? openLabel);
    this.updateStatus(status);
    this.updateCard(card);
    this.updateStory(story);
  }

  private updateLabels(camera: THREE.Camera, width: number, height: number, labels: LabelSpec[], cardId: string | null): void {
    const live = new Set<string>();
    const shown: { root: HTMLElement; x: number; y: number; w: number; h: number; depth: number }[] = [];
    for (const spec of labels) {
      live.add(spec.id);
      let entry = this.labels.get(spec.id);
      if (!entry) {
        entry = { root: el('div', { class: 'tag' }), key: '', w: 0, h: 0 };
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
        entry.w = entry.root.offsetWidth;
        entry.h = entry.root.offsetHeight;
      }
      // The card is read to one side now, so the tag stays to show which thing it is about.
      entry.root.classList.toggle('is-open', spec.id === cardId);
      const p = this.project(spec.at, camera, width, height);
      const onScreen = p !== null && p.x > -20 && p.x < width + 20 && p.y > 0 && p.y < height + 20;
      const alpha = p && onScreen ? spec.alpha * Math.min(1, Math.max(0, (84 - p.depth) / 20)) : 0;
      entry.root.style.opacity = alpha.toFixed(2);
      if (p && alpha > 0.01) shown.push({ root: entry.root, x: p.x, y: p.y, w: entry.w || 120, h: entry.h || 30, depth: p.depth });
    }
    // Where the side sheet is, measured now and then rather than on every frame.
    if (--this.sideAge <= 0) {
      this.sideAge = 12;
      const box = this.side.getBoundingClientRect();
      this.sideBox = box.height > 4 ? box : null;
    }
    const covered = this.sideBox;
    for (const place of placeTags(shown, width)) {
      place.root.style.transform = `translate(${place.x.toFixed(1)}px, ${place.y.toFixed(1)}px) translate(-50%, -100%)`;
      // A name that would sit under the sheet, or hard against it, is left out: half a label is worse than none.
      if (covered && place.x + place.w / 2 > covered.left - 8 && place.x - place.w / 2 < covered.right + 8 && place.y > covered.top - 8 && place.y - place.h < covered.bottom + 8) {
        place.root.style.opacity = '0';
      }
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
    if (status.chapter && status.chapter !== this.chapter.textContent) {
      // The chapter has turned: the line marks it for a moment, where it will not be in the way.
      this.chapter.classList.remove('is-new');
      void this.chapter.offsetWidth;
      this.chapter.classList.add('is-new');
    }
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

  private updateCard(card: CardView | null): void {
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
        // The E key does what the card offers, so the card says so and no second prompt is needed.
        this.cardPrimary.replaceChildren(el('kbd', { 'aria-hidden': 'true' }, 'E'), document.createTextNode(card.primary?.label ?? ''));
        this.cardPrimary.setAttribute('aria-label', card.primary?.label ?? '');
        this.cardSecondary.hidden = !card.secondary;
        this.cardSecondary.textContent = card.secondary?.label ?? '';
      }
    }
    if (!card) return;
    this.cardRun.primary = card.primary?.run ?? null;
    this.cardRun.secondary = card.secondary?.run ?? null;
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
