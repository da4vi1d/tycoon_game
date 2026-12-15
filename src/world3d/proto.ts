/**
 * 3D-Prototyp: ein Zellenblock mit Häftlingen und Wache (three.js, isometrische Kamera).
 * Reiner Darstellungs-Test – liest nur den Grundriss, keine Simulation.
 */
import * as THREE from 'three';
import { FigurAgent, kleidungFuer, ladeAgent } from './agent';
import { baueZellenblock } from './zellenblock';
import { BALANCE } from '../game/balance';
import { setzeTageszeit, type Lichter } from './tageszeit';

const params = new URLSearchParams(location.search);
const WELT = params.get('welt') === '1';
const AUS = WELT ? { x0: -26, y0: -22, x1: 30, y1: 18 } : { x0: -2, y0: -3, x1: 22, y1: 5 };

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(window.devicePixelRatio);
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
document.body.prepend(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color('#0d1013');

// --- Licht: Himmel/Boden-Licht + Sonne von links oben, weiche Schatten
const hemi = new THREE.HemisphereLight('#8fa4ba', '#3a3633', 1.0);
scene.add(hemi);
const lampenListe: Lichter['lampen'] = [];
const sonne = new THREE.DirectionalLight('#d6e2f0', 2.4);
sonne.position.set(-6, 14, 9);
sonne.target.position.set(WELT ? 4 : 10, 0, WELT ? -2 : 1);
sonne.castShadow = true;
sonne.shadow.mapSize.set(4096, 4096);
const sc = sonne.shadow.camera;
const SW = WELT ? 40 : 20, SH = WELT ? 32 : 12;
sc.left = -SW; sc.right = SW; sc.top = SH; sc.bottom = -SH; sc.near = 1; sc.far = 80;
sonne.shadow.bias = -0.0004;
sonne.shadow.normalBias = 0.03;
sonne.shadow.radius = 2;
scene.add(sonne, sonne.target);

const vorlage = await ladeAgent(true);
const { mesh, dreiecke, layout, lampen } = baueZellenblock(AUS, WELT, vorlage);
scene.add(mesh);
// warme Lampen in den Zellen, kaltes Neon im Gang und in den Duschen
for (const l of lampen) {
  const p = new THREE.PointLight('#ffb75e', 4.5, 4.2, 1.6);
  p.position.set(l.x, l.y, l.z);
  scene.add(p);
  lampenListe.push({ licht: p, basis: 4.5 });
}
for (const x of [3, 9, 15]) {
  const p = new THREE.PointLight('#a9d6ff', 5, 7, 1.6);
  p.position.set(x, 1.5, 1);
  scene.add(p);
  lampenListe.push({ licht: p, basis: 5 });
}
const dp = new THREE.PointLight('#9fe3d8', 6, 7, 1.6);
dp.position.set(20, 1.6, 1);
scene.add(dp);
lampenListe.push({ licht: dp, basis: 6 });

// Rasen drumherum
const grasMat = new THREE.MeshStandardMaterial({ color: '#1b1e21', roughness: 1 });
const rasen = new THREE.Mesh(new THREE.PlaneGeometry(220, 220), grasMat);
rasen.rotation.x = -Math.PI / 2;
rasen.position.set(WELT ? 4 : 10, WELT ? -0.09 : -0.58, WELT ? -2 : 1);
rasen.receiveShadow = true;
scene.add(rasen);

// --- Tageszeit (?zeit=12 oder Regler unten) -----------------------------------------------
const lichter: Lichter = { scene, sonne, hemi, gras: grasMat, renderer, lampen: lampenListe, vignette: document.getElementById('vignette'), ziel: new THREE.Vector3(WELT ? 4 : 10, 0, WELT ? -2 : 1) };
const anzeige = document.getElementById('zeitanzeige');
// Spieluhr wie in der Simulation (balance.ts): gleicher Takt und gleiche Startzeit.
// Im echten Spiel kommt die Stunde direkt aus clock(state).hour.
const festeZeit = params.get('zeit');
const spielStunde = (sekunden: number) => (BALANCE.startUhrzeit + (sekunden / (BALANCE.tagInMinuten * 60)) * 24) % 24;
let letzteMinute = -1;
function zeitSetzen(h: number) {
  const min = Math.floor(h * 60);
  if (min === letzteMinute) return;
  letzteMinute = min;
  setzeTageszeit(lichter, h);
  if (anzeige) anzeige.textContent = `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.floor((h % 1) * 60)).padStart(2, '0')} Uhr`;
}
zeitSetzen(festeZeit !== null ? Number(festeZeit) : spielStunde(0));

// --- Figuren ------------------------------------------------------------------------------
interface Laeufer { f: FigurAgent; weg: [number, number][]; i: number; p: number; v: number; pause: number }
const laeufer: Laeufer[] = [];
const stehend: FigurAgent[] = [];
if (WELT && vorlage['police-cruiser']) {
  // Polizeiauto steht auf der Straße vor dem Tor
  const auto = vorlage['police-cruiser'].scene.clone();
  auto.scale.setScalar(0.5);
  auto.position.set(-21.9, 0.14, 7);
  auto.rotation.y = 0;
  auto.traverse((o) => { o.castShadow = true; });
  scene.add(auto);
}
const alle: FigurAgent[] = [];
const neu = (rolle: 'haeftling' | 'wache', n: number) => {
  const f = new FigurAgent(vorlage, kleidungFuer(rolle, n, rolle === 'haeftling' ? n % 5 : n % 3));
  scene.add(f.root);
  alle.push(f);
  return f;
};

layout.cells.forEach((c, k) => {
  const north = c.side === 'n';
  const bed = c.beds[0].rect;
  const liegen = (hoehe: number, n: number) => {
    const f = neu('haeftling', n);
    f.setze(bed.x0 + 0.5, north ? bed.y1 - 0.18 : bed.y0 + 0.18, hoehe, 0);
    f.body.rotation.set(north ? -Math.PI / 2 : Math.PI / 2, north ? 0 : Math.PI, 0);
    f.body.position.set(0, 0.07, 0);
    f.friere();
  };
  if (k % 3 === 0) liegen(0.93, k);
  else if (k % 3 === 1) {
    const f = neu('haeftling', k);
    f.setze(c.hub.x + 0.2, c.hub.y, 0, north ? Math.PI * 0.6 : Math.PI * 0.3);
    stehend.push(f);
  } else if (k % 2 === 0) liegen(0.93, k + 1);
});
// Häftlinge im Gang (laufen hin und her), Wache patrouilliert
const gang = (x0: number, x1: number, y: number, v: number, n: number, rolle: 'haeftling' | 'wache' = 'haeftling') => {
  const f = neu(rolle, n);
  laeufer.push({ f, weg: [[x0, y], [x1, y]], i: 0, p: Math.random(), v, pause: 0 });
};
gang(0, 17, 0.62, 0.9, 5);
gang(17, 2, 0.62, 0.8, 7);
gang(3, 15, 1.38, 0.7, 2);
gang(1, 19, 1.0, 1.1, 1, 'wache');
gang(15, 2, 0.45, 0.6, 3);
gang(6, 14, 1.55, 0.85, 9);
gang(12, 4, 0.9, 0.75, 4);
gang(18, 5, 1.2, 0.95, 4, 'wache');
// Duschraum
for (const { x, y } of layout.showers[0].slice(0, 3)) {
  const f = neu('haeftling', Math.floor(x));
  f.setze(x, y + 0.3, 0, 0);
  stehend.push(f);
}

// --- Kamera: isometrisch (Blick aus +x,+y), Zoom ganzzahlig-freundlich --------------------
const mitte = new THREE.Vector3(WELT ? 4 : 10, 0, WELT ? -2 : 1);
const kamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 200);
let zoom = Number(params.get('zoom') ?? 0) || 0; // Pixel pro Kachel (Breite), 0 = automatisch einpassen
const pan = new THREE.Vector3(Number(params.get('px') ?? 0), 0, Number(params.get('py') ?? 0));
const ELEV = THREE.MathUtils.degToRad(35.264); // echte Isometrie
function kameraSetzen() {
  const w = window.innerWidth, h = window.innerHeight;
  if (!zoom) zoom = Math.max(30, Math.floor((w * 0.95) / 30));
  const sicht = { w: w / zoom, h: h / zoom };
  kamera.left = -sicht.w / 2; kamera.right = sicht.w / 2; kamera.top = sicht.h / 2; kamera.bottom = -sicht.h / 2;
  kamera.updateProjectionMatrix();
  const ziel = mitte.clone().add(pan);
  const d = 60;
  kamera.position.set(ziel.x + d * Math.cos(ELEV) * Math.SQRT1_2, ziel.y + d * Math.sin(ELEV), ziel.z + d * Math.cos(ELEV) * Math.SQRT1_2);
  kamera.lookAt(ziel);
}
kameraSetzen();
window.addEventListener('resize', () => { renderer.setSize(window.innerWidth, window.innerHeight); kameraSetzen(); });
window.addEventListener('wheel', (e) => { zoom = Math.max(12, zoom * (e.deltaY < 0 ? 1.1 : 1 / 1.1)); kameraSetzen(); });
let drag: { x: number; y: number } | null = null;
window.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY }; });
window.addEventListener('pointerup', () => { drag = null; });
window.addEventListener('pointermove', (e) => {
  if (!drag) return;
  const dx = (e.clientX - drag.x) / zoom, dy = (e.clientY - drag.y) / zoom;
  drag = { x: e.clientX, y: e.clientY };
  // Bildschirm → Boden: rechts = (+1,0,-1)/√2, runter = (+1,0,+1)/√2 (gestreckt um 1/sin(elev))
  const k = 1 / Math.sin(ELEV);
  pan.x -= (dx - dy * k) * Math.SQRT1_2;
  pan.z -= (-dx - dy * k) * Math.SQRT1_2;
  kameraSetzen();
});

// --- Schleife ---------------------------------------------------------------------------
const uhr = new THREE.Clock();
function frame() {
  const dt = Math.min(0.05, uhr.getDelta());
  if (festeZeit === null) zeitSetzen(spielStunde(uhr.elapsedTime));
  for (const l of laeufer) {
    if (l.pause > 0) { l.pause -= dt; l.f.animiere(dt, false); continue; }
    const a = l.weg[l.i], b = l.weg[(l.i + 1) % l.weg.length];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    l.p += (l.v * dt) / len;
    if (l.p >= 1) { l.p = 0; l.i = (l.i + 1) % l.weg.length; l.pause = 1.2 + Math.random() * 2; }
    const x = a[0] + (b[0] - a[0]) * l.p, y = a[1] + (b[1] - a[1]) * l.p;
    l.f.setze(x, y, 0, Math.atan2(b[0] - a[0], b[1] - a[1]));
    l.f.animiere(dt, true);
  }
  for (const f of stehend) f.animiere(dt, false);
  renderer.render(scene, kamera);
  requestAnimationFrame(frame);
}
frame();
(window as unknown as Record<string, unknown>).__info = () => ({ drawCalls: renderer.info.render.calls, dreiecke: renderer.info.render.triangles, statischeDreiecke: dreiecke, zoom });
document.title = 'bereit';
