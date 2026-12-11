import { describe, expect, it } from 'vitest';
import { propBoxes, sortBoxes, type Box } from './blocks';

const ROOM = { x0: 0, y0: 0, x1: 1, y1: 2 };

/** a wird vor b gezeichnet */
const before = (order: Box[], a: Box, b: Box) => order.indexOf(a) < order.indexOf(b);

describe('Zeichenreihenfolge der Möbelteile', () => {
  for (const flip of [false, true]) {
    it(`Hochbett ${flip ? 'gespiegelt (Südzelle)' : 'normal (Nordzelle)'}: unten vor oben, Bett vor Leiter`, () => {
      const boxes = propBoxes('hochbett', ROOM, flip);
      const order = sortBoxes(boxes);
      expect(order).toHaveLength(boxes.length);
      // Jedes Teil, das ganz unter einem anderen liegt und dieselbe Grundfläche teilt, kommt zuerst
      for (const a of boxes)
        for (const b of boxes) {
          const overlap = a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
          if (a !== b && overlap && a.z1 <= b.z0) expect(before(order, a, b)).toBe(true);
        }
      // Die Leiter steht vor dem Bett (größeres x) → nach jeder Liegefläche, die nicht höher liegt als sie
      const ladderX = Math.max(...boxes.map((b) => b.x0));
      const ladder = boxes.filter((b) => b.x0 === ladderX);
      const beds = boxes.filter((b) => b.x1 <= ladderX && b.z1 - b.z0 <= 3);
      for (const l of ladder)
        for (const b of beds) if (b.z0 < l.z1) expect(before(order, b, l)).toBe(true);
    });
  }

  it('behält bei unabhängigen Teilen die Reihenfolge nach der Mitte der Grundfläche', () => {
    const mat = propBoxes('klo', ROOM)[0].mat;
    const hinten: Box = { x0: 0, y0: 0, z0: 0, x1: 2, y1: 2, z1: 2, mat };
    const vorn: Box = { x0: 4, y0: 4, z0: 0, x1: 6, y1: 6, z1: 2, mat };
    expect(sortBoxes([vorn, hinten])).toEqual([hinten, vorn]);
  });
});
