import type { Scenario } from './types';

/**
 * The practice conversations. Each is a file in `content/practice/`, and every file there is
 * offered: adding a customer is adding a file, with no code to touch. See docs/AUTHORING.md.
 * `npm run check-content` and the unit tests refuse a file that would not play.
 */
const files = import.meta.glob<Scenario>('../../content/practice/*.json', { eager: true, import: 'default' });

export const SCENARIOS: readonly Scenario[] = Object.entries(files)
  .sort(([a, x], [b, y]) => (x.order ?? 1e9) - (y.order ?? 1e9) || a.localeCompare(b))
  .map(([, scenario]) => scenario);

export const scenarioById = (id: string): Scenario | undefined => SCENARIOS.find((s) => s.id === id);
