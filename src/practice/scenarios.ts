import meridian from '../../content/practice/meridian-cto.json';
import calder from '../../content/practice/calder-architect.json';
import orchard from '../../content/practice/orchard-finance.json';
import type { Scenario } from './types';

/**
 * The practice conversations, in the order they are offered. Each is a file in
 * `content/practice/`, written and changed without touching code: see docs/AUTHORING.md.
 * `npm run check-content` and the unit tests refuse a file that would not play.
 */
export const SCENARIOS: readonly Scenario[] = [meridian, calder, orchard] as unknown as Scenario[];

export const scenarioById = (id: string): Scenario | undefined => SCENARIOS.find((s) => s.id === id);
