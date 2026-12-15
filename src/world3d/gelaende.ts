/**
 * Gelände außerhalb der Mauer: unregelmäßige Rasenflecken in helleren und dunkleren Grüntönen, damit
 * die Fläche nicht wie eine einzige grüne Platte wirkt. Reine Darstellung, feste Verteilung (kein Zufall zur Laufzeit).
 * Die Flecken teilen sich die Tageszeit-Farbe mit dem Rasen (Material-Farbe × Vertex-Farbe).
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Layout } from '../world/layout';

/** Zufall aus Position und Zähler – immer dasselbe Ergebnis */
function zufall(a: number, b: number): number {
  const v = Math.sin(a * 91.3 + b * 17.9) * 43758.5453;
  return v - Math.floor(v);
}

export function baueRasenflecken(layout: Layout, material: THREE.MeshStandardMaterial): THREE.Mesh {
  const m = layout.mauer;
  const g = layout.ground;
  const teile: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 90; i++) {
    const x = g.x0 + zufall(i, 1) * (g.x1 - g.x0 + 20);
    const z = g.y0 - 8 + zufall(i, 2) * (g.y1 - g.y0 + 16);
    // nicht in die Anlage und nicht auf die Straße
    if (x > m.x0 - 1.5 && x < m.x1 + 1.5 && z > m.y0 - 1.5 && z < m.y1 + 1.5) continue;
    if (x > -33 && x < -28) continue;
    const r = 2 + zufall(i, 3) * 4.5;
    const kreis = new THREE.CircleGeometry(r, 7);
    kreis.rotateX(-Math.PI / 2);
    kreis.rotateY(zufall(i, 4) * Math.PI);
    kreis.scale(1 + zufall(i, 5) * 0.6, 1, 1);
    kreis.translate(x, 0, z);
    // heller (0.9–1.35) oder dunkler (0.75–0.9), leicht ins Gelbliche oder Bläuliche gekippt
    const hell = 0.75 + zufall(i, 6) * 0.6;
    const warm = (zufall(i, 7) - 0.5) * 0.18;
    const farbe = new THREE.Color(hell + warm, hell, hell - warm);
    const n = kreis.attributes.position.count;
    const farben = new Float32Array(n * 3);
    for (let k = 0; k < n; k++) farbe.toArray(farben, k * 3);
    kreis.setAttribute('color', new THREE.BufferAttribute(farben, 3));
    // Fleckenhöhe leicht gestaffelt, damit sich überlappende nicht flackern
    kreis.translate(0, 0.002 * (i % 8), 0);
    teile.push(kreis);
  }
  const geo = mergeGeometries(teile);
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.y = -0.085;
  mesh.receiveShadow = true;
  return mesh;
}
