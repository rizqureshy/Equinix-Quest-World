/**
 * Who can reach whom. The whole rule of the interconnection simulation, with no rendering:
 * nodes, the threads between them, and what follows from those threads.
 */
export class CityGraph {
  private links = new Set<string>();

  constructor(readonly nodes: readonly string[]) {}

  private key(a: string, b: string): string {
    return a < b ? `${a}|${b}` : `${b}|${a}`;
  }

  private known(id: string): boolean {
    return this.nodes.includes(id);
  }

  has(a: string, b: string): boolean {
    return this.links.has(this.key(a, b));
  }

  /** Adds the thread between two nodes, or removes it if it is already there. */
  toggle(a: string, b: string): 'added' | 'removed' | 'refused' {
    if (a === b || !this.known(a) || !this.known(b)) return 'refused';
    const key = this.key(a, b);
    if (this.links.delete(key)) return 'removed';
    this.links.add(key);
    return 'added';
  }

  clear(): void {
    this.links.clear();
  }

  get size(): number {
    return this.links.size;
  }

  pairs(): [string, string][] {
    return [...this.links].map((k) => k.split('|') as [string, string]);
  }

  /** Groups of nodes that can all reach one another, directly or through others. */
  components(): string[][] {
    const parent = new Map(this.nodes.map((n) => [n, n]));
    const find = (n: string): string => {
      let root = n;
      while (parent.get(root) !== root) root = parent.get(root)!;
      parent.set(n, root);
      return root;
    };
    for (const [a, b] of this.pairs()) parent.set(find(a), find(b));
    const groups = new Map<string, string[]>();
    for (const n of this.nodes) {
      const root = find(n);
      groups.set(root, [...(groups.get(root) ?? []), n]);
    }
    return [...groups.values()];
  }

  reachable(a: string, b: string): boolean {
    return a === b || this.components().some((group) => group.includes(a) && group.includes(b));
  }

  /** A node is alive once it can reach at least one other. */
  alive(node: string): boolean {
    return this.components().some((group) => group.length > 1 && group.includes(node));
  }

  /** True when every node can reach every other. */
  get allConnected(): boolean {
    return this.components().length === 1;
  }

  /** Pairs of nodes that can reach each other without a thread of their own: through someone else. */
  indirectPairs(): number {
    let count = 0;
    for (const group of this.components()) {
      for (let i = 0; i < group.length; i++) {
        for (let j = i + 1; j < group.length; j++) if (!this.has(group[i], group[j])) count++;
      }
    }
    return count;
  }

  /** The closest node (by the given distance) that `from` cannot reach yet. */
  nearestUnreached(from: string | null, distance: (node: string) => number): string | null {
    let best: string | null = null;
    let bestD = Infinity;
    for (const n of this.nodes) {
      if (n === from) continue;
      if (from ? this.reachable(from, n) : this.alive(n)) continue;
      const d = distance(n);
      if (d < bestD) {
        best = n;
        bestD = d;
      }
    }
    return best;
  }
}
