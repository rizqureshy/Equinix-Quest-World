import data from '../../content/debrief/portfolio.json';

export interface Offering {
  id: string;
  name: string;
  /** What it is, from the public description. */
  what: string;
  /** When it tends to fit. A judgement, for a product expert to correct. */
  fits: string;
  /** A question that finds out whether it fits. */
  ask: string;
  /** What must be checked before it is proposed. */
  verify: string;
  /** The public page the description was written from. */
  source: string;
}

export interface Debrief {
  /** "draft" until a product expert has signed it; then "reviewed", with who and when. */
  status: 'draft' | 'reviewed';
  reviewedBy: string | null;
  reviewedOn: string | null;
  note: string;
  /** What happened in the simulation, and what it is called. */
  moments: { id: string; saw: string; means: string; offerings: string[] }[];
  offerings: Offering[];
  /** The cases the simulation does not show. */
  harder: { case: string; point: string; offerings: string[] }[];
  pricing: string;
  sources: { label: string; url: string }[];
}

/**
 * The debrief: what the simulation showed, set beside the real portfolio. It is a file in
 * `content/debrief/`, so a product expert can correct it without touching code. Until one
 * has, it says "draft" wherever it is shown.
 */
export const DEBRIEF = data as Debrief;

/** Everything wrong with a debrief file, in words an author can act on. */
export function debriefProblems(d: Debrief): string[] {
  const problems: string[] = [];
  const ids = new Set(d.offerings.map((o) => o.id));
  if (ids.size !== d.offerings.length) problems.push('two offerings share an id');
  if (d.status !== 'draft' && d.status !== 'reviewed') problems.push('status must be "draft" or "reviewed"');
  if (d.status === 'reviewed' && (!d.reviewedBy || !d.reviewedOn)) problems.push('a reviewed debrief must say who reviewed it and when');
  if (d.status === 'draft' && d.reviewedBy) problems.push('a draft cannot name a reviewer; set status to "reviewed"');
  for (const o of d.offerings) {
    for (const key of ['name', 'what', 'fits', 'ask', 'verify', 'source'] as const) if (!o[key]) problems.push(`offering "${o.id}" needs "${key}"`);
    if (o.source && !/^https:\/\//.test(o.source)) problems.push(`offering "${o.id}" needs a public https source`);
  }
  for (const m of [...d.moments, ...d.harder]) {
    for (const id of m.offerings) if (!ids.has(id)) problems.push(`"${id}" is named but is not one of the offerings`);
  }
  // A training exercise is not a price book, and it measures nothing.
  const text = JSON.stringify([d.moments, d.offerings.map((o) => [o.what, o.fits, o.ask, o.verify]), d.harder, d.pricing]);
  if (/[$€£]\s*\d/.test(text) || /\d+\s*(ms|milliseconds|%|percent|x faster|times faster)/i.test(text)) problems.push('the debrief quotes a figure; it carries no prices or performance numbers');
  return problems;
}

export const offeringName = (id: string): string => DEBRIEF.offerings.find((o) => o.id === id)?.name ?? id;
