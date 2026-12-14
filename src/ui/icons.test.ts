import { describe, expect, it } from 'vitest';
import { UPGRADE_IDS } from '../game/balance';
import { ICON_SIZE, iconPath, iconSvg } from './icons';

const GRUPPEN = ['zellen', 'versorgung', 'freizeit', 'sicherheit', 'verwaltung', 'personal'] as const;

describe('Icons', () => {
  it('jedes Upgrade und jede Gruppe hat ein Icon', () => {
    for (const id of [...UPGRADE_IDS, ...GRUPPEN]) expect(iconPath(id).length, id).toBeGreaterThan(0);
  });

  it('alle Icons sind 9×9 und nur aus # und .', async () => {
    const src = (await import('./icons?raw')).default as string;
    const blocks = [...src.matchAll(/\[\s*((?:'[#.]+',\s*)+)\]/g)];
    expect(blocks.length).toBeGreaterThan(15);
    for (const b of blocks) {
      const rows = [...b[1].matchAll(/'([#.]+)'/g)].map((m) => m[1]);
      expect(rows.length).toBe(ICON_SIZE);
      for (const r of rows) expect(r.length).toBe(ICON_SIZE);
    }
  });

  it('SVG ist ein ganzzahliges Pixelraster', () => {
    expect(iconSvg('pumpe')).toContain(`viewBox="0 0 ${ICON_SIZE} ${ICON_SIZE}"`);
  });
});
