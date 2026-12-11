/** Musterblatt der Figuren: alle Rollen, Richtungen und Frames, groß und scharf. */
import { drawSheet, randomAppearance, type Appearance } from './figures';

const ZOOM = 3;
const out = document.getElementById('out')!;

const row = document.createElement('div');
row.className = 'row';
out.append(row);

function show(_title: string, list: Appearance[]) {
  for (const a of list) {
    const canvas = drawSheet(a).toCanvas();
    canvas.style.width = canvas.width * ZOOM + 'px';
    canvas.style.height = canvas.height * ZOOM + 'px';
    const fig = document.createElement('figure');
    fig.append(canvas);
    const cap = document.createElement('figcaption');
    cap.textContent = `${a.role} · Haut ${a.skin} · ${a.hairStyle} · Haar ${a.hair}`;
    fig.append(cap);
    row.append(fig);
  }
}

show('Häftling', [
  { role: 'haeftling', skin: 0, hairStyle: 'kurz', hair: 1 },
  { role: 'haeftling', skin: 2, hairStyle: 'kahl', hair: 0 },
]);
show('Wache', [{ role: 'wache', skin: 1, hairStyle: 'kurz', hair: 0 }]);
show('Koch', [{ role: 'koch', skin: 3, hairStyle: 'lang', hair: 0 }]);
show('Häftlinge: Zufallsvarianten', Array.from({ length: 6 }, (_, i) => randomAppearance(i + 1, 'haeftling')));
