import { describe, expect, it } from 'vitest';
import { DEBRIEF, debriefProblems, offeringName, type Debrief } from '../src/debrief/debrief';
import { DEBRIEF_VIEW } from '../src/ui/StopPanel';

describe('The debrief', () => {
  it('is sound: every product named exists, each has a public source, and nothing is priced', () => {
    expect(debriefProblems(DEBRIEF)).toEqual([]);
  });

  it('maps every moment of the simulation, including the one that maps to nothing', () => {
    expect(DEBRIEF.moments.map((m) => m.id)).toEqual(['same-facility', 'platform', 'unverified', 'wider']);
    expect(DEBRIEF.moments.find((m) => m.id === 'same-facility')?.offerings).toEqual(['cross-connect']);
    expect(DEBRIEF.moments.find((m) => m.id === 'unverified')?.offerings).toEqual([]);
    expect(offeringName('fabric')).toBe('Equinix Fabric');
  });

  it('goes beyond the easy case: several clouds, several cities, and a buyer who is not the CTO', () => {
    const cases = DEBRIEF.harder.map((h) => h.case).join(' | ');
    expect(cases).toMatch(/Several clouds/);
    expect(cases).toMatch(/Several cities/);
    expect(cases).toMatch(/not the CTO/);
    expect(DEBRIEF.harder.find((h) => /internet/.test(h.case))?.point).toMatch(/Often it is/);
  });

  it('says it is a draft everywhere it is shown, until someone has reviewed it', () => {
    expect(DEBRIEF.status).toBe('draft');
    expect(DEBRIEF_VIEW.status).toBe('draft');
    expect(DEBRIEF_VIEW.statusNote).toMatch(/Not reviewed by a product expert/);
    expect(DEBRIEF.pricing).toMatch(/No prices are given here/);
  });

  it('refuses a file that is marked reviewed without a reviewer, or that quotes a price', () => {
    const signed: Debrief = { ...DEBRIEF, status: 'reviewed' };
    expect(debriefProblems(signed)).toContain('a reviewed debrief must say who reviewed it and when');
    const priced: Debrief = { ...DEBRIEF, pricing: 'From $500 a month.' };
    expect(debriefProblems(priced).join()).toMatch(/quotes a figure/);
    const stray: Debrief = { ...DEBRIEF, harder: [{ case: 'x', point: 'y', offerings: ['nonsense'] }] };
    expect(debriefProblems(stray).join()).toMatch(/"nonsense" is named/);
  });
});
