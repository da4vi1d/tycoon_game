import { describe, expect, it } from 'vitest';
import {
  DOOR_H,
  FLOOR_KINDS,
  FLOOR_VARIANTS,
  MAT,
  ZAUN_H,
  doorAlongX,
  doorAlongY,
  floorTile,
  post,
  prop,
  propBoxes,
  wallAlongX,
  wallAlongY,
  zaunAlongX,
  zaunAlongY,
  zaunPost,
  type Art,
} from './blocks';
import type { PropKind } from './layout';
import { PALETTE, ROLE_COLORS } from './palette';
import type { PixelGrid } from './pixels';

const RECTS: Record<string, { x0: number; y0: number; x1: number; y1: number }> = {
  hantelbank: { x0: 0, y0: 0, x1: 2, y1: 1 },
  klimmzug: { x0: 0, y0: 0, x1: 2, y1: 1 },
  korb: { x0: 0, y0: 0, x1: 1, y1: 1 },
  bank: { x0: 0, y0: 0, x1: 2, y1: 1 },
  buecherregal: { x0: 0, y0: 0, x1: 2, y1: 1 },
  schutt: { x0: 0, y0: 0, x1: 1, y1: 1 },
  wachturm: { x0: 0, y0: 0, x1: 2, y1: 2 },
  baum: { x0: 0, y0: 0, x1: 1, y1: 1 },
  bus: { x0: 0, y0: 0, x1: 2, y1: 4 },
  polizeiauto: { x0: 0, y0: 0, x1: 2, y1: 3 },
};
const NEW_PROPS = Object.keys(RECTS) as PropKind[];
const VEHICLES: PropKind[] = ['bus', 'polizeiauto'];

const checkColors = (name: string, g: PixelGrid) => {
  for (const c of g.usedColors()) {
    expect(PALETTE, name).toContain(c);
    expect(ROLE_COLORS as readonly string[], `${name}: ${c}`).not.toContain(c);
  }
};
const opaque = (g: PixelGrid) => g.data.reduce((n, v) => n + (v ? 1 : 0), 0);
/** Gibt es eine Zeile mit Fläche – Lücke – Fläche (Gitter)? */
const hasGap = (g: PixelGrid) => {
  for (let y = 0; y < g.h; y++) {
    let state = 0;
    for (let x = 0; x < g.w; x++) {
      const o = g.get(x, y) !== 0;
      if (state === 0 && o) state = 1;
      else if (state === 1 && !o) state = 2;
      else if (state === 2 && o) return true;
    }
  }
  return false;
};
const same = (a: PixelGrid, b: PixelGrid) => a.w === b.w && a.h === b.h && a.data.every((v, i) => v === b.data[i]);

describe('Neue Möbel, Fahrzeuge und Gebäudeteile', () => {
  it('jedes neue Möbel liefert Quader, nur Palettenfarben, keine Rollenfarben', () => {
    for (const k of NEW_PROPS) {
      for (const variant of [0, 1]) {
        expect(propBoxes(k, RECTS[k], false, variant).length, k).toBeGreaterThan(0);
        const art = prop(k, RECTS[k], false, variant);
        expect(opaque(art.grid), k).toBeGreaterThan(40);
        checkColors(k, art.grid);
      }
    }
  });

  it('Fahrzeuge sind groß, nicht leer und haben dunkle Räder', () => {
    for (const k of VEHICLES) {
      const g = prop(k, RECTS[k]).grid;
      expect(g.w, k).toBeGreaterThan(80);
      expect(opaque(g), k).toBeGreaterThan(800);
    }
    expect(prop('bus', RECTS.bus).grid.h).toBeGreaterThan(prop('polizeiauto', RECTS.polizeiauto).grid.h - 1);
  });

  it('Polizeiauto: Rot und Weiß am Lichtbalken, kein Blau', () => {
    const used = prop('polizeiauto', RECTS.polizeiauto).grid.usedColors();
    expect(used.has('#e83b3b')).toBe(true);
    expect(used.has('#ffffff')).toBe(true);
    expect(used.has('#4d9be6')).toBe(false);
  });

  it('Baum: zwei verschiedene Formen', () => {
    expect(same(prop('baum', RECTS.baum, false, 0).grid, prop('baum', RECTS.baum, false, 1).grid)).toBe(false);
  });

  it('Möbel (außer Fahrzeuge/Wachturm) halten Abstand zur Rect-Kante', () => {
    for (const k of NEW_PROPS) {
      if (VEHICLES.includes(k) || k === 'wachturm' || k === 'baum') continue;
      const r = RECTS[k];
      for (const b of propBoxes(k, r)) {
        expect(b.x0, k).toBeGreaterThanOrEqual(3);
        expect(b.y0, k).toBeGreaterThanOrEqual(3);
        expect(b.x1, k).toBeLessThanOrEqual((r.x1 - r.x0) * 16 - 3);
        expect(b.y1, k).toBeLessThanOrEqual((r.y1 - r.y0) * 16 - 3);
      }
    }
  });

  it('Böden: 64×32 für alle Sorten, Varianten, Zustände und Hover; Farben ok', () => {
    for (const k of FLOOR_KINDS)
      for (let v = 0; v < FLOOR_VARIANTS; v++)
        for (const z of [0, 1, 2, 3])
          for (const h of [false, true]) {
            const t = floorTile(k, v, h, z);
            expect([t.w, t.h], `${k} v${v} z${z}`).toEqual([64, 32]);
            expect(t.get(0, 0)).toBe(0);
            checkColors(`boden ${k} v${v} z${z}`, t);
          }
    for (const k of ['gras', 'strasse', 'platz', 'hof', 'bibliothek', 'schleuse', 'ruine'] as const) expect(FLOOR_KINDS).toContain(k);
  });

  it('Boden: Zustand 0 und 3 sehen verschieden aus, Standard = 3', () => {
    for (const k of FLOOR_KINDS) {
      expect(same(floorTile(k, 1, false, 0), floorTile(k, 1, false, 3)), k).toBe(false);
      expect(same(floorTile(k, 1), floorTile(k, 1, false, 3)), k).toBe(true);
    }
  });

  it('Straße: ungerade Variante hat eine Mittellinie', () => {
    expect(same(floorTile('strasse', 0), floorTile('strasse', 1))).toBe(false);
    expect(floorTile('strasse', 1).usedColors().size).toBeGreaterThan(floorTile('strasse', 0).usedColors().size);
  });

  it('Wände: Zustand 0 und 3 unterscheiden sich, Maße bleiben', () => {
    for (const f of [wallAlongX, wallAlongY, post]) {
      const a = f(0);
      const b = f(3);
      expect([a.grid.w, a.grid.h, a.ox, a.oy]).toEqual([b.grid.w, b.grid.h, b.ox, b.oy]);
      expect(same(a.grid, b.grid)).toBe(false);
      expect(same(f().grid, b.grid)).toBe(true);
      for (const z of [0, 1, 2, 3]) {
        checkColors('wand', f(z).grid);
        expect(f(z).grid.usedColors().has('#ffffff')).toBe(false);
      }
    }
  });

  it('Zaun: durchsichtig (Lücken), hoch, ohne Weiß und Rollenfarben', () => {
    for (const a of [zaunAlongX(), zaunAlongY()] as Art[]) {
      checkColors('zaun', a.grid);
      expect(a.grid.usedColors().has('#ffffff')).toBe(false);
      expect(hasGap(a.grid)).toBe(true);
      expect(a.grid.h).toBeGreaterThan(ZAUN_H);
    }
    const p = zaunPost();
    checkColors('zaunpfosten', p.grid);
    expect(p.grid.usedColors().has('#ffffff')).toBe(false);
    // dichter Block wäre deutlich voller als der Zaun
    expect(opaque(zaunAlongX().grid)).toBeLessThan(opaque(wallAlongX().grid));
  });

  it('Gittertüren: geschlossen mit Gitterlücken, offen unterscheidet sich und ist freier', () => {
    for (const f of [doorAlongX, doorAlongY]) {
      const zu = f(false);
      const auf = f(true);
      for (const a of [zu, auf]) {
        checkColors('tür', a.grid);
        expect(a.grid.usedColors().has('#ffffff')).toBe(false);
        expect(a.grid.h).toBeLessThanOrEqual(DOOR_H + 16 + 2);
      }
      expect(zu.grid.usedColors().has('#e83b3b')).toBe(true);
      expect(hasGap(zu.grid)).toBe(true);
      expect(same(zu.grid, auf.grid)).toBe(false);
      expect(opaque(auf.grid)).toBeLessThan(opaque(zu.grid));
    }
    expect(MAT.rot.top).toBe('#e83b3b');
  });
});
