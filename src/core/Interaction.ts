import type { Vec2 } from './navigation';

export interface Interactable extends Vec2 {
  id: string;
  /** Height of the point the player should look at, in metres. */
  y: number;
  /** How close the player must be to use it. */
  range: number;
  /** Prompt for the current situation, or null when it cannot be used right now. */
  prompt(): string | null;
  onInteract(): void;
}

/**
 * Finds what the player is attending to: the nearest usable thing that is close
 * and roughly in front of them. Proximity plus facing, so it works without precise aiming.
 */
export class InteractionSystem {
  private items = new Map<string, Interactable>();
  private focusedId: string | null = null;

  add(item: Interactable): void {
    this.items.set(item.id, item);
  }

  get(id: string): Interactable | undefined {
    return this.items.get(id);
  }

  get focused(): Interactable | null {
    return this.focusedId ? (this.items.get(this.focusedId) ?? null) : null;
  }

  /** Recomputes focus. Returns true when the focused item or its prompt may have changed. */
  update(player: Vec2, forward: Vec2): boolean {
    let best: Interactable | null = null;
    let bestDist = Infinity;
    for (const item of this.items.values()) {
      if (item.prompt() === null) continue;
      const dx = item.x - player.x;
      const dz = item.z - player.z;
      const dist = Math.hypot(dx, dz);
      if (dist > item.range) continue;
      const facing = dist < 1e-6 ? 1 : (dx * forward.x + dz * forward.z) / dist;
      // Very close things count even at the edge of view; farther ones must be in front.
      if (dist > 1.8 && facing < 0.3) continue;
      if (dist < bestDist) {
        best = item;
        bestDist = dist;
      }
    }
    const nextId = best ? best.id : null;
    const changed = nextId !== this.focusedId;
    this.focusedId = nextId;
    return changed;
  }

  /** Uses the focused item, if any. */
  interact(): boolean {
    const item = this.focused;
    if (!item || item.prompt() === null) return false;
    item.onInteract();
    return true;
  }

  clearFocus(): void {
    this.focusedId = null;
  }
}
