import { describe, expect, it } from 'vitest';
import { cssPixelSize, deviceUiPixels } from './scale';

describe('UI-Skalierung', () => {
  it('Full HD → 1 Bildschirmpixel, 4K mit 125 % → 2 Bildschirmpixel', () => {
    expect(deviceUiPixels(1920, 1)).toBe(1);
    expect(deviceUiPixels(3072, 1.25)).toBe(2); // 3840 echte Pixel
  });

  it('ein UI-Pixel sind immer ganze Bildschirmpixel', () => {
    for (const [w, dpr] of [[1280, 1], [1600, 1.25], [3072, 1.25], [1920, 1.5], [2560, 2]]) {
      const bildschirmPixel = cssPixelSize(w, dpr) * dpr;
      expect(bildschirmPixel).toBeCloseTo(Math.round(bildschirmPixel), 9);
      expect(bildschirmPixel).toBeGreaterThanOrEqual(1);
    }
  });
});
