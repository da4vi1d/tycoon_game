/** Testblatt: das GLB-Modell in mehreren Outfits, mit Idle- und Walk-Animation */
import * as THREE from 'three';
import { AgentFigur, ladeAgent, type Kleidung } from './agent';

const r = new THREE.WebGLRenderer({ antialias: true });
r.setPixelRatio(devicePixelRatio);
r.setSize(innerWidth, innerHeight);
r.shadowMap.enabled = true;
document.body.appendChild(r.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color('#8f9aa3');
scene.add(new THREE.HemisphereLight('#dbe8ff', '#6d655a', 1.2));
const sun = new THREE.DirectionalLight('#fff4dc', 2.8);
sun.position.set(-4, 8, 5);
sun.castShadow = true;
scene.add(sun);
const boden = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshStandardMaterial({ color: '#7d7c75' }));
boden.rotation.x = -Math.PI / 2;
boden.receiveShadow = true;
scene.add(boden);

const params = new URLSearchParams(location.search);
const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 100);
const zoom = Number(params.get('zoom') ?? 120);
const w = innerWidth / zoom, h = innerHeight / zoom;
cam.left = -w / 2; cam.right = w / 2; cam.top = h / 2; cam.bottom = -h / 2; cam.updateProjectionMatrix();
const E = THREE.MathUtils.degToRad(35.264);
cam.position.set(20 * Math.cos(E) * Math.SQRT1_2 + 0, 20 * Math.sin(E), 20 * Math.cos(E) * Math.SQRT1_2);
cam.lookAt(0, 0.7, 0);

const haut = ['#f1c9a0', '#d9a273', '#a9714a', '#6e4529'];
const O = '#e8761f', Oh = '#c9601a';
const varianten: Kleidung[] = [
  { oberteil: O, hose: Oh, schuhe: '#2b2624', mantel: null, haut: haut[0], hals: null, haar: '#17110e', kopf: 'kurz', kopfFarbe: '#17110e' },
  { oberteil: '#e6e1d4', hose: Oh, schuhe: '#2b2624', mantel: null, haut: haut[1], hals: null, haar: '#3f2a1b', kopf: 'beanie', kopfFarbe: '#5d6670' },
  { oberteil: O, hose: '#5a5f66', schuhe: '#2b2624', mantel: null, haut: haut[2], hals: null, haar: null, kopf: 'tuch', kopfFarbe: '#a8322d' },
  { oberteil: '#c9c3b0', hose: '#c9c3b0', schuhe: '#3a3330', mantel: null, haut: haut[3], hals: null, haar: '#6e7176', kopf: 'lang', kopfFarbe: '#6e7176' },
  { oberteil: '#3f82c8', hose: '#232c3a', schuhe: '#15181c', mantel: null, haut: haut[1], hals: null, haar: '#8a6a35', kopf: 'kurz', kopfFarbe: '#8a6a35' },
  { oberteil: '#27456b', hose: '#232c3a', schuhe: '#15181c', mantel: '#1f252e', haut: haut[0], hals: null, haar: '#17110e', kopf: 'muetze', kopfFarbe: '#1b2535' },
];
const figuren: AgentFigur[] = [];
ladeAgent().then((v) => {
  varianten.forEach((k, i) => {
    const f = new AgentFigur(v, k);
    f.root.position.set((i - 2.5) * 0.55, 0, (i - 2.5) * -0.55);
    f.root.rotation.y = Math.PI / 4;
    if (i % 2) f.spiele('Walk');
    scene.add(f.root);
    figuren.push(f);
  });
  document.title = 'bereit';
});
const uhr = new THREE.Clock();
(function loop() {
  const dt = uhr.getDelta();
  for (const f of figuren) f.mixer.update(dt);
  r.render(scene, cam);
  requestAnimationFrame(loop);
})();
(window as unknown as Record<string, unknown>).__kopf = () => {
  const f = figuren[0];
  const k = f.root.getObjectByName('Head')!;
  k.updateWorldMatrix(true, false);
  const p = new THREE.Vector3(); k.getWorldPosition(p);
  const q = new THREE.Quaternion(); k.getWorldQuaternion(q);
  const up = new THREE.Vector3(0, 1, 0).applyQuaternion(q), fw = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
  return { pos: p.toArray(), up: up.toArray(), fw: fw.toArray(), scale: f.root.scale.toArray(), rootY: f.root.rotation.y };
};
