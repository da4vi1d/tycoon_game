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
cam.lookAt(0, 0.7, 0.5);

import { kleidungFuer } from './agent';
// Reihe 1: Häftlinge (verschiedene Modelle und Outfits), Reihe 2: Wachen
const reihen: { k: Kleidung; x: number; z: number }[] = [];
for (let i = 0; i < 8; i++) reihen.push({ k: kleidungFuer('haeftling', i * 2 + 1, i), x: (i - 3.5) * 0.7, z: 0 });
for (let i = 0; i < 3; i++) reihen.push({ k: kleidungFuer('wache', i + 2, i), x: (i - 1) * 0.7, z: 1.1 });
const figuren: AgentFigur[] = [];
ladeAgent().then((v) => {
  reihen.forEach(({ k, x, z }, i) => {
    const f = new AgentFigur(v, k);
    f.root.position.set(x - z * 0.2, 0, z - x * 0.0);
    f.root.rotation.y = Math.PI / 4;
    if (i % 3 === 2) f.spiele('Walk');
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
