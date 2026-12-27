import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import {
  createDaisyTexture,
  createRoseTexture,
  createBlossomTexture,
  createClusterTexture,
  createButterflyWingTexture,
  createPetalAtlasTexture,
  createGlowDotTexture,
  createMoonTexture,
  createPortraitGlowTexture,
} from './textures.js?v=5';
import { DreamAudio } from './audio.js';

// ---------- TIMELINE (seconds) ----------
const DURATION = 16.5;
const T_GARDEN_END = 3.0;
const T_BLOOMS_END = 6.3;
const T_SKY_END = 9.4;
const T_PORTRAIT_READY = 13.8;

const clamp01 = (x) => Math.max(0, Math.min(1, x));
const smooth = (a, b, x) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const easeOutCubic = (x) => 1 - Math.pow(1 - clamp01(x), 3);
const easeInOutCubic = (x) => {
  const t = clamp01(x);
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
};
const lerp = (a, b, t) => a + (b - a) * t;

// Exact heart curve
function heartPoint(t, scale = 0.42) {
  const sx = 16 * Math.pow(Math.sin(t), 3);
  const sy =
    13 * Math.cos(t) -
    5 * Math.cos(2 * t) -
    2 * Math.cos(3 * t) -
    Math.cos(4 * t);
  return [sx * scale, sy * scale];
}

// ---------- SEEDED RNG ----------
let _seed = 1402;
const rand = () => {
  _seed = (_seed * 16807) % 2147483647;
  return (_seed - 1) / 2147483646;
};

// ---------- DOM ----------
const canvas = document.getElementById('scene-canvas');
const dedicationEl = document.getElementById('dedication');
const progressFill = document.getElementById('progress-fill');
const controlsEl = document.getElementById('controls');
const btnReplay = document.getElementById('btn-replay');
const btnSound = document.getElementById('btn-sound');
const iconMuted = document.getElementById('icon-muted');
const iconPlaying = document.getElementById('icon-playing');
const chapterBtns = Array.from(document.querySelectorAll('.chapter-btn'));
const loaderEl = document.getElementById('loader');

const audio = new DreamAudio();

// ---------- RENDERER & SCENE ----------
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: 'high-performance',
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.94;

const scene = new THREE.Scene();
scene.background = new THREE.Color('#04020f');
scene.fog = new THREE.FogExp2('#070318', 0.011);

const camera = new THREE.PerspectiveCamera(
  52,
  window.innerWidth / window.innerHeight,
  0.1,
  240
);
camera.position.set(0, 22, 11);
camera.lookAt(0, 0, 0);

// ---------- POST-PROCESSING (soft dreamy bloom) ----------
let composer = null;
let bloomPass = null;
try {
  composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  bloomPass = new UnrealBloomPass(
    new THREE.Vector2(window.innerWidth, window.innerHeight),
    0.34, // gentle dreamy glow only on true highlights!
    0.45,
    0.84  // high threshold prevents white clipping across face, daisies & moon!
  );
  composer.addPass(bloomPass);
  composer.addPass(new OutputPass());
} catch (err) {
  console.warn('Bloom fallback:', err);
  composer = null;
}

// ---------- LIGHTING ----------
scene.add(new THREE.AmbientLight('#bba4ff', 0.55));
const warmKey = new THREE.PointLight('#ffd299', 2.2, 42);
warmKey.position.set(0, 7, 2);
scene.add(warmKey);

// ---------- SKY DOME (subtle cosmic violet/indigo gradient) ----------
const skyGeo = new THREE.SphereGeometry(140, 32, 24);
const skyMat = new THREE.ShaderMaterial({
  side: THREE.BackSide,
  depthWrite: false,
  uniforms: {
    uColorTop: { value: new THREE.Color('#040212') },
    uColorMid: { value: new THREE.Color('#110628') },
    uColorBot: { value: new THREE.Color('#060212') },
    uTime: { value: 0 },
  },
  vertexShader: `
    varying vec3 vPos;
    void main() {
      vPos = position;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform vec3 uColorTop;
    uniform vec3 uColorMid;
    uniform vec3 uColorBot;
    uniform float uTime;
    varying vec3 vPos;
    void main() {
      vec3 d = normalize(vPos);
      float h = clamp(d.y * 0.5 + 0.5, 0.0, 1.0);
      vec3 col = mix(uColorBot, uColorMid, smoothstep(0.15, 0.55, h));
      col = mix(col, uColorTop, smoothstep(0.55, 0.96, h));
      // Subtle soft nebula veil
      float neb = sin(d.x * 4.5 + uTime * 0.04) * cos(d.z * 3.8 - uTime * 0.03);
      col += vec3(0.08, 0.02, 0.14) * smoothstep(0.1, 0.9, neb * 0.5 + 0.5) * smoothstep(0.25, 0.75, h);
      gl_FragColor = vec4(col, 1.0);
    }
  `,
});
scene.add(new THREE.Mesh(skyGeo, skyMat));

// ---------- STARS ----------
const glowDotTex = createGlowDotTexture(64);
const STAR_COUNT = 3400;
const starPos = new Float32Array(STAR_COUNT * 3);
const starCol = new Float32Array(STAR_COUNT * 3);
const starSize = new Float32Array(STAR_COUNT);
const starPhase = new Float32Array(STAR_COUNT);
const starPalette = [
  new THREE.Color('#ffffff'),
  new THREE.Color('#e2d4ff'),
  new THREE.Color('#ffd9f0'),
  new THREE.Color('#fff2cc'),
  new THREE.Color('#b8d4ff'),
];
for (let i = 0; i < STAR_COUNT; i++) {
  const theta = rand() * Math.PI * 2;
  const phi = Math.acos(2 * rand() - 1);
  const rad = 52 + rand() * 68;
  starPos[i * 3] = rad * Math.sin(phi) * Math.cos(theta);
  starPos[i * 3 + 1] = rad * Math.cos(phi);
  starPos[i * 3 + 2] = rad * Math.sin(phi) * Math.sin(theta);
  const c = starPalette[Math.floor(rand() * starPalette.length)];
  starCol[i * 3] = c.r;
  starCol[i * 3 + 1] = c.g;
  starCol[i * 3 + 2] = c.b;
  starSize[i] = 0.55 + Math.pow(rand(), 3) * 2.9;
  starPhase[i] = rand() * Math.PI * 2;
}
const starGeo = new THREE.BufferGeometry();
starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
starGeo.setAttribute('color', new THREE.BufferAttribute(starCol, 3));
starGeo.setAttribute('aSize', new THREE.BufferAttribute(starSize, 1));
starGeo.setAttribute('aPhase', new THREE.BufferAttribute(starPhase, 1));
const starMat = new THREE.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  uniforms: {
    uTime: { value: 0 },
    uMap: { value: glowDotTex },
    uOpacity: { value: 0.9 },
  },
  vertexShader: `
    attribute float aSize;
    attribute float aPhase;
    varying vec3 vColor;
    varying float vTwinkle;
    uniform float uTime;
    void main() {
      vColor = color;
      vTwinkle = 0.55 + 0.45 * sin(uTime * (1.2 + fract(aPhase) * 2.6) + aPhase * 6.28);
      vec4 mv = modelViewMatrix * vec4(position, 1.0);
      gl_PointSize = aSize * (340.0 / max(1.0, -mv.z)) * (0.78 + 0.35 * vTwinkle);
      gl_Position = projectionMatrix * mv;
    }
  `,
  fragmentShader: `
    uniform sampler2D uMap;
    uniform float uOpacity;
    varying vec3 vColor;
    varying float vTwinkle;
    void main() {
      vec4 tex = texture2D(uMap, gl_PointCoord);
      gl_FragColor = vec4(vColor, tex.a * vTwinkle * uOpacity);
    }
  `,
  vertexColors: true,
});
scene.add(new THREE.Points(starGeo, starMat));

// ---------- GLOWING FULL MOON ----------
const moonTex = createMoonTexture(512);
const moonMat = new THREE.SpriteMaterial({
  map: moonTex,
  transparent: true,
  blending: THREE.AdditiveBlending,
  depthWrite: false,
  opacity: 0.95,
});
const moon = new THREE.Sprite(moonMat);
moon.position.set(1.2, 23, -36);
moon.scale.set(22, 22, 1);
scene.add(moon);

// ---------- HEART GARDEN GROUP (~5,200 depth-sorted 3D cupped moonlit blossoms!) ----------
const gardenGroup = new THREE.Group();
scene.add(gardenGroup);

// Ethereal silvery-lavender moonlit meadow mist halo around the heart garden bed
const mistGeo = new THREE.PlaneGeometry(46, 42);
mistGeo.rotateX(-Math.PI / 2);
const mistMat = new THREE.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  uniforms: {
    uOpacity: { value: 1.0 },
    uTime: { value: 0 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform float uOpacity;
    uniform float uTime;
    varying vec2 vUv;
    void main() {
      vec2 p = (vUv - 0.5) * 2.0;
      float d = length(p * vec2(0.92, 1.05));
      float mist = smoothstep(1.05, 0.12, d);
      float drift = 0.85 + 0.15 * sin(p.x * 3.8 + uTime * 0.25) * cos(p.y * 3.4 - uTime * 0.18);
      // Silvery moonlit indigo-lavender outer glow deepening near the heart bed
      vec3 outerCol = vec3(0.06, 0.05, 0.16);
      vec3 innerCol = vec3(0.18, 0.13, 0.34);
      vec3 col = mix(outerCol, innerCol, smoothstep(0.9, 0.2, d)) * drift;
      // Soft moonlight sheen falling across the upper lobe of the garden
      float beam = exp(-pow(p.x - 0.12, 2.0) * 3.2 - pow(p.y - 0.38, 2.0) * 2.4);
      col += vec3(0.16, 0.18, 0.30) * beam;
      gl_FragColor = vec4(col, mist * 0.62 * uOpacity);
    }
  `,
});
const mistMesh = new THREE.Mesh(mistGeo, mistMat);
mistMesh.position.y = -0.32;
gardenGroup.add(mistMesh);

// Lush velvet mossy heart bed tucked cleanly inside the ivory daisy border
// NOTE: bedMesh uses rotation.x = -Math.PI/2 which maps local (x, y) -> world (x, 0, -y),
// so use (hx, hy) here to align 100% EXACTLY with flowers at (hx, y, -hy)!
const heartShape = new THREE.Shape();
for (let i = 0; i <= 160; i++) {
  const t = (i / 160) * Math.PI * 2;
  const [hx, hy] = heartPoint(t, 0.402);
  if (i === 0) heartShape.moveTo(hx, hy);
  else heartShape.lineTo(hx, hy);
}
const bedGeo = new THREE.ShapeGeometry(heartShape, 64);
const bedMat = new THREE.MeshBasicMaterial({
  color: '#1b0b2d',
  transparent: true,
  opacity: 0.92,
  side: THREE.DoubleSide,
});
const bedMesh = new THREE.Mesh(bedGeo, bedMat);
bedMesh.rotation.x = -Math.PI / 2;
bedMesh.position.y = -0.14;
gardenGroup.add(bedMesh);

// 8 Gorgeous Moonlit Painterly Flower Varieties (512x512 crisp shaded textures!)
const flowerTextures = [
  createDaisyTexture(512, '#faf8ff', '#c6bee2', '#ffcb40'),                                 // 0: moonlight ivory daisy
  createRoseTexture(512, '#fff5d2', '#ffb13c', '#b83e18', '#fff0d6'),                       // 1: golden-amber garden rose
  createRoseTexture(512, '#ffeaf4', '#ff64aa', '#8e144e', '#ffd8eb'),                       // 2: blush-pink velvet peony
  createBlossomTexture(512, 12, '#ffaad6', '#cc1b74', '#400626', '#ffde64'),                // 3: deep magenta dahlia
  createBlossomTexture(512, 9, '#e9d2ff', '#9c40ec', '#2e0854', '#ffd868'),                 // 4: electric orchid cosmos
  createBlossomTexture(512, 10, '#cadfff', '#3b6fe6', '#101d5c', '#ffe47a'),                // 5: twilight sapphire anemone
  createBlossomTexture(512, 6, '#ffe2d2', '#f26242', '#6a121c', '#ffd964'),                 // 6: soft peach-coral poppy
  createClusterTexture(512),                                                                 // 7: moonlight baby's-breath
];

// Build flower instances grouped by texture — ALL properly depth-buffered (`depthWrite: true`)!
const flowerBuckets = flowerTextures.map(() => []);

function addFlower(bucketIdx, x, y, z, scale, tiltX, tiltZ, rotY, tintColor, seed) {
  flowerBuckets[bucketIdx].push({ x, y, z, scale, tiltX, tiltZ, rotY, tintColor, seed });
}

// 1. Plush double-layered MOONLIT IVORY DAISY & PEARL border sculpting the heart!
const BORDER_COUNT = 1020;
for (let i = 0; i < BORDER_COUNT; i++) {
  const t = (i / BORDER_COUNT) * Math.PI * 2 + (rand() - 0.5) * 0.018;
  const ring = rand() < 0.45
    ? 1.00 + (rand() - 0.5) * 0.05
    : rand() < 0.80
      ? 0.94 + (rand() - 0.5) * 0.06
      : 0.89 + (rand() - 0.5) * 0.05;
  const [hx, hy] = heartPoint(t, 0.422 * ring);
  const y = 0.10 + (1.0 - Math.abs(ring - 0.95) * 6.0) * 0.14 + rand() * 0.28;
  const s = 0.50 + rand() * 0.48;
  const useCluster = rand() < 0.18;
  const col = new THREE.Color('#dfe4f6').lerp(new THREE.Color('#d4cae8'), rand() * 0.35);
  addFlower(useCluster ? 7 : 0, hx, y, -hy, s, (rand() - 0.5) * 0.56, (rand() - 0.5) * 0.56, rand() * Math.PI * 2, col, rand());
}

// 2. Dense overflowing velvet moonlit flower meadow (~4,100 blossoms — perfectly mixed colors!)
const INNER_COUNT = 4100;
for (let i = 0; i < INNER_COUNT; i++) {
  const t = rand() * Math.PI * 2;
  const r = Math.pow(rand(), 0.52) * 0.91;
  const [hx, hy] = heartPoint(t, 0.42 * r);
  const z = -hy;
  const p = rand();
  let bucket = 2;
  if (p < 0.21) bucket = 2;       // blush-pink velvet peony
  else if (p < 0.38) bucket = 3;  // deep magenta dahlia
  else if (p < 0.53) bucket = 4;  // electric orchid cosmos
  else if (p < 0.66) bucket = 5;  // twilight sapphire anemone
  else if (p < 0.77) bucket = 0;  // moonlight ivory daisy
  else if (p < 0.87) bucket = 1;  // golden-amber rose
  else if (p < 0.94) bucket = 6;  // coral-peach poppy
  else bucket = 7;                // delicate baby's-breath sparkles

  // Lush mounded meadow topography (gentle hills & soft shadow valleys!)
  const mound = (1 - r * r) * 0.38 + Math.sin(hx * 0.8 + z * 0.7) * 0.08;
  const y = 0.04 + mound + rand() * 0.46;
  const s = (bucket === 7 ? 0.38 : 0.42) + rand() * 0.58;
  // Silvery moonlight wash on upper lobe deepening into rich velvet shadows toward the tip
  const moonLit = 0.56 + 0.22 * (1.0 - r) + 0.14 * Math.max(0, -z * 0.16);
  const col = new THREE.Color(moonLit * 0.95, moonLit * 0.92, Math.min(1.0, moonLit * 1.06));
  addFlower(bucket, hx, y, z, s, (rand() - 0.5) * 0.62, (rand() - 0.5) * 0.62, rand() * Math.PI * 2, col, rand());
}

// 3. Hero big moonlit daisies & lush golden-amber rose along the Chapter 2 glide path!
const heroDaisies = [
  [-1.05, 0.72, 2.35, 1.38],
  [0.18, 0.80, 2.65, 1.48],
  [1.22, 0.68, 2.05, 1.24],
  [-1.82, 0.64, 1.55, 1.18],
  [0.82, 0.74, 0.85, 1.30],
  [2.15, 0.65, 1.25, 1.22],
];
heroDaisies.forEach(([x, y, z, s]) => {
  addFlower(0, x, y, z, s, 0.24 + (rand() - 0.5) * 0.18, (rand() - 0.5) * 0.22, rand() * Math.PI * 2, new THREE.Color('#fafaff'), rand());
});
// Hero Golden-Amber Rose cluster & companion velvet peonies (00:05 video moment!)
addFlower(1, -0.35, 1.05, -0.70, 2.15, 0.42, -0.14, 0.35, new THREE.Color('#fff4d8'), 0.2);
addFlower(1, 1.38, 0.78, -1.62, 1.48, 0.36, 0.12, 1.2, new THREE.Color('#ffe8bc'), 0.5);
addFlower(2, -1.55, 0.86, -1.08, 1.42, 0.34, -0.16, 2.1, new THREE.Color('#ffdce9'), 0.8);
addFlower(4, 0.92, 0.80, -2.05, 1.36, 0.34, 0.14, 0.8, new THREE.Color('#ecd8ff'), 0.4);
addFlower(3, -0.95, 0.76, -1.85, 1.28, 0.32, -0.12, 1.6, new THREE.Color('#ffc4e2'), 0.6);

// Gently cupped 3D flower disc geometry (gives REAL sculptural curve from low angles!)
function createCuppedFlowerGeo() {
  const geo = new THREE.PlaneGeometry(1, 1, 6, 6);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const r2 = x * x + y * y;
    // Soft upward bowl curl on petal tips!
    pos.setZ(i, r2 * 0.32);
  }
  geo.rotateX(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

const flowerMaterials = [];
const flowerGeo = createCuppedFlowerGeo();
let flowersFading = false;

const dummy = new THREE.Object3D();
flowerBuckets.forEach((items, bIdx) => {
  if (!items.length) return;
  // Rich velvety cutout alphaTest=0.62 eliminates 1px dark anti-aliased edge fringes cleanly!
  const mat = new THREE.MeshBasicMaterial({
    map: flowerTextures[bIdx],
    alphaTest: 0.62,
    transparent: false,
    depthWrite: true,
    depthTest: true,
    side: THREE.DoubleSide,
  });

  const inst = new THREE.InstancedMesh(flowerGeo, mat, items.length);
  const colorArr = new THREE.Color();

  items.forEach((f, i) => {
    dummy.position.set(f.x, f.y, f.z);
    dummy.rotation.set(f.tiltX, f.rotY, f.tiltZ);
    dummy.scale.setScalar(f.scale);
    dummy.updateMatrix();
    inst.setMatrixAt(i, dummy.matrix);
    colorArr.copy(f.tintColor);
    inst.setColorAt(i, colorArr);
  });
  inst.instanceMatrix.needsUpdate = true;
  if (inst.instanceColor) inst.instanceColor.needsUpdate = true;

  flowerMaterials.push(mat);
  gardenGroup.add(inst);
});

// Subtle floating golden pollen fireflies above the heart garden
const POLLEN_COUNT = 520;
const pollenPos = new Float32Array(POLLEN_COUNT * 3);
const pollenCol = new Float32Array(POLLEN_COUNT * 3);
const pollenSeed = new Float32Array(POLLEN_COUNT);
const pollenCols = ['#ffe285', '#ff99d6', '#d8a6ff', '#ffffff'];
for (let i = 0; i < POLLEN_COUNT; i++) {
  const t = rand() * Math.PI * 2;
  const r = Math.pow(rand(), 0.6) * 0.98;
  const [hx, hy] = heartPoint(t, 0.43 * r);
  pollenPos[i * 3] = hx;
  pollenPos[i * 3 + 1] = 0.25 + rand() * 3.8;
  pollenPos[i * 3 + 2] = -hy;
  const c = new THREE.Color(pollenCols[Math.floor(rand() * pollenCols.length)]);
  pollenCol[i * 3] = c.r;
  pollenCol[i * 3 + 1] = c.g;
  pollenCol[i * 3 + 2] = c.b;
  pollenSeed[i] = rand();
}
const pollenGeo = new THREE.BufferGeometry();
pollenGeo.setAttribute('position', new THREE.BufferAttribute(pollenPos, 3));
pollenGeo.setAttribute('color', new THREE.BufferAttribute(pollenCol, 3));
pollenGeo.setAttribute('aSeed', new THREE.BufferAttribute(pollenSeed, 1));
const pollenMat = new THREE.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  uniforms: {
    uTime: { value: 0 },
    uMap: { value: glowDotTex },
    uOpacity: { value: 0.9 },
  },
  vertexShader: `
    attribute float aSeed;
    varying vec3 vColor;
    varying float vAlpha;
    uniform float uTime;
    void main() {
      vColor = color;
      vec3 p = position;
      p.y += sin(uTime * 1.1 + aSeed * 18.0) * 0.35;
      p.x += cos(uTime * 0.7 + aSeed * 25.0) * 0.22;
      vAlpha = 0.35 + 0.65 * (0.5 + 0.5 * sin(uTime * (2.6 + aSeed * 4.5) + aSeed * 31.0));
      vec4 mv = modelViewMatrix * vec4(p, 1.0);
      gl_PointSize = (2.6 + aSeed * 4.2) * (18.0 / max(1.0, -mv.z));
      gl_Position = projectionMatrix * mv;
    }
  `,
  fragmentShader: `
    uniform sampler2D uMap;
    uniform float uOpacity;
    varying vec3 vColor;
    varying float vAlpha;
    void main() {
      vec4 t = texture2D(uMap, gl_PointCoord);
      gl_FragColor = vec4(vColor, t.a * vAlpha * uOpacity);
    }
  `,
  vertexColors: true,
});
const pollenPoints = new THREE.Points(pollenGeo, pollenMat);
gardenGroup.add(pollenPoints);

// ---------- IRIDESCENT NEON BUTTERFLIES (180 saturated jewel-tone flapping butterflies!) ----------
const wingPalettes = [
  ['#a8f8ff', '#1ed4ff', '#3858e8', '#781ee0'], // sapphire / electric cyan / violet
  ['#ffd4f0', '#ff2e9c', '#981ee8', '#340ea8'], // rich magenta / orchid / indigo
  ['#ffeec4', '#ffb82e', '#eb4422', '#b81068'], // gold / coral / ruby
  ['#ccf8ff', '#28d8f0', '#e848b8', '#f0a830'], // iridescent prism
];
const wingMaterials = wingPalettes.map(
  (pal) =>
    new THREE.MeshBasicMaterial({
      map: createButterflyWingTexture(pal, 256),
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      opacity: 0.88,
    })
);
const rightWingGeo = new THREE.PlaneGeometry(0.42, 0.42);
rightWingGeo.translate(0.20, 0, 0);
const leftWingGeo = new THREE.PlaneGeometry(0.42, 0.42);
leftWingGeo.scale(-1, 1, 1);
leftWingGeo.translate(-0.20, 0, 0);

const butterflies = [];
const BUTTERFLY_COUNT = 180;
const butterflyGroup = new THREE.Group();
scene.add(butterflyGroup);

for (let i = 0; i < BUTTERFLY_COUNT; i++) {
  const mat = wingMaterials[i % wingMaterials.length];
  const root = new THREE.Group();
  const rw = new THREE.Mesh(rightWingGeo, mat);
  const lw = new THREE.Mesh(leftWingGeo, mat);
  root.add(rw, lw);

  // Starting position distributed over heart garden
  const t = rand() * Math.PI * 2;
  const r = Math.pow(rand(), 0.65) * 1.05;
  const [hx, hy] = heartPoint(t, 0.44 * r);
  const gy = 0.55 + rand() * 3.8;
  const scale = i < 16 ? 0.95 + rand() * 0.72 : 0.42 + rand() * 0.58;
  root.scale.setScalar(scale);

  // Final orbit framing the OUTER ring around Angelina's portrait (never crossing her face!)
  const pAng = rand() * Math.PI * 2;
  const sideSign = i % 2 === 0 ? 1 : -1;
  const pRad = 4.2 + rand() * 3.0;
  const pY = (rand() - 0.44) * 5.0;
  const pZ = -0.5 - rand() * 1.4;

  // Vortex spiral attributes
  const vRad = 0.8 + rand() * 6.5;
  const vAngle0 = rand() * Math.PI * 2;
  const vHeight = 1.2 + rand() * 14.5;

  butterflies.push({
    root,
    rw,
    lw,
    gx: hx,
    gy,
    gz: -hy,
    vRad,
    vAngle0,
    vHeight,
    px: Math.cos(pAng) * pRad,
    py: pY,
    pz: pZ,
    pAng,
    pRad,
    sideSign,
    pSpeed: (0.14 + rand() * 0.25) * (rand() < 0.5 ? 1 : -1),
    flapSpeed: 9 + rand() * 9,
    flapPhase: rand() * Math.PI * 2,
    isHero: i < 16,
    baseScale: scale,
  });
  butterflyGroup.add(root);
}

// ---------- ANGELINA'S HIGH-RES SEAMLESS FLOWER & BUTTERFLY PORTRAIT ----------
const portraitGroup = new THREE.Group();
portraitGroup.position.set(0, 12.12, 0);
scene.add(portraitGroup);

// Soft pearlescent aura halo behind the portrait
const auraMat = new THREE.MeshBasicMaterial({
  map: createPortraitGlowTexture(512),
  transparent: true,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  opacity: 0.0,
});
const auraMesh = new THREE.Mesh(new THREE.PlaneGeometry(11.8, 10.2), auraMat);
auraMesh.position.set(0, 0.0, -0.75);
portraitGroup.add(auraMesh);

// Layer A: High-resolution seamless flower & butterfly tapestry (1200x1028 RGBA)
// Exact spatial match with data/petals.bin:
//   scale_w = 6.25 / 1028, width = 1200 * scale_w = 7.2957, height = 6.25, centerY = -0.1875
const P_HEIGHT = 6.25;
const P_WIDTH = P_HEIGHT * (1200 / 1028);
const portraitGeo = new THREE.PlaneGeometry(P_WIDTH, P_HEIGHT, 48, 40);
const portraitMat = new THREE.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  uniforms: {
    uMap: { value: null },
    uHasMap: { value: 0 },
    uTime: { value: 0 },
    uReveal: { value: 0 },
    uOpacity: { value: 0 },
    uRippleTime: { value: 99 },
    uRippleOrigin: { value: new THREE.Vector2(0, 0) },
  },
  vertexShader: `
    uniform float uTime;
    uniform float uReveal;
    uniform float uRippleTime;
    uniform vec2 uRippleOrigin;
    varying vec2 vUv;
    varying vec2 vLocal;
    varying float vRipple;

    void main() {
      vUv = uv;
      vLocal = position.xy;
      vec3 pos = position;
      // Gentle living wave synchronized with the 24,000 floating petals!
      pos.z += sin(uTime * 0.85 + pos.x * 0.72) * 0.08 + cos(uTime * 0.65 + pos.y * 0.85) * 0.06;
      pos.y += sin(uTime * 0.62) * 0.025;

      float rd = length(position.xy - uRippleOrigin);
      float dw = rd - uRippleTime * 5.2;
      float rw = 0.0;
      if (uRippleTime < 6.0) {
        rw = sin(dw * 3.2) * exp(-(dw * dw) * 0.75) * exp(-uRippleTime * 1.1);
      }
      pos.z += rw * 0.65;
      vRipple = max(0.0, rw);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D uMap;
    uniform float uHasMap;
    uniform float uTime;
    uniform float uReveal;
    uniform float uOpacity;
    varying vec2 vUv;
    varying vec2 vLocal;
    varying float vRipple;

    void main() {
      if (uHasMap < 0.5) discard;
      vec4 tex = texture2D(uMap, vUv);
      if (tex.a < 0.01) discard;

      // Soft radial bloom reveal centered right on Angelina's eyes & smile!
      vec2 faceCenter = vec2(0.56, 0.56);
      float dist = length((vUv - faceCenter) * vec2(1.05, 1.0));
      float waveEdge = uReveal * 1.15 - 0.12;
      float revealAlpha = 1.0 - smoothstep(waveEdge - 0.22, waveEdge + 0.12, dist);

      // Gentle fairy shimmer & interactive click wave glow (zero white clipping!)
      float shimmer = 0.96 + 0.05 * sin(uTime * 1.4 + vLocal.x * 2.1 + vLocal.y * 1.7);
      vec3 col = tex.rgb * shimmer + vec3(0.18, 0.12, 0.22) * vRipple;
      gl_FragColor = vec4(col, tex.a * revealAlpha * uOpacity);
    }
  `,
});

const portraitMesh = new THREE.Mesh(portraitGeo, portraitMat);
portraitMesh.position.set(0, -0.1875, -0.05);
portraitGroup.add(portraitMesh);

const texLoader = new THREE.TextureLoader();
texLoader.load('assets/her_floral.png?v=8', (tex) => {
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = renderer.capabilities.getMaxAnisotropy ? renderer.capabilities.getMaxAnisotropy() : 4;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  portraitMat.uniforms.uMap.value = tex;
  portraitMat.uniforms.uHasMap.value = 1;
});

// Layer B: 24,000 living 3D GPU blossoms, rose petals, sparkles & tiny butterflies!
let petalMat = null;
const atlasTex = createPetalAtlasTexture(512);

async function loadPetalParticles() {
  const res = await fetch('data/petals.bin?v=8');
  const buf = await res.arrayBuffer();
  const dv = new DataView(buf);
  const count = dv.getUint32(0, true);

  const pTarget = new Float32Array(count * 3);
  const pStart = new Float32Array(count * 3);
  const pColor = new Float32Array(count * 3);
  const pSize = new Float32Array(count);
  const pAlpha = new Float32Array(count);
  const pKind = new Float32Array(count);
  const pSeed = new Float32Array(count);
  const pDelay = new Float32Array(count);
  const pRot = new Float32Array(count);
  const pLayer = new Float32Array(count);

  let off = 4;
  for (let i = 0; i < count; i++) {
    const qx = dv.getInt16(off, true) / 2000.0;
    const qy = dv.getInt16(off + 2, true) / 2000.0;
    const qz = dv.getInt16(off + 4, true) / 2000.0;
    const r = dv.getUint8(off + 6) / 255.0;
    const g = dv.getUint8(off + 7) / 255.0;
    const b = dv.getUint8(off + 8) / 255.0;
    const s = 0.015 + (dv.getUint8(off + 9) / 255.0) * 0.22;
    const a = dv.getUint8(off + 10) / 255.0;
    const k = dv.getUint8(off + 11);
    const sd = dv.getUint8(off + 12) / 255.0;
    const dl = dv.getUint8(off + 13) / 255.0;
    const rt = (dv.getUint8(off + 14) / 255.0) * Math.PI * 2;
    const ly = dv.getUint8(off + 15);
    off += 16;

    pTarget[i * 3] = qx;
    pTarget[i * 3 + 1] = qy;
    pTarget[i * 3 + 2] = qz;

    // Start inside the heart garden far below (relative to portraitGroup at y=12.12)
    const ht = rand() * Math.PI * 2;
    const hr = Math.pow(rand(), 0.56) * 0.96;
    const [hx, hy] = heartPoint(ht, 0.42 * hr);
    pStart[i * 3] = hx;
    pStart[i * 3 + 1] = -12.0 + rand() * 0.85;
    pStart[i * 3 + 2] = -hy;

    // Convert sRGB accurately to LINEAR space for HDR EffectComposer + OutputPass!
    pColor[i * 3] = Math.pow(r, 2.2);
    pColor[i * 3 + 1] = Math.pow(g, 2.2);
    pColor[i * 3 + 2] = Math.pow(b, 2.2);

    pSize[i] = s;
    pAlpha[i] = a;
    pKind[i] = k;
    pSeed[i] = sd;
    pDelay[i] = dl;
    pRot[i] = rt;
    pLayer[i] = ly;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pTarget, 3));
  geo.setAttribute('aStart', new THREE.BufferAttribute(pStart, 3));
  geo.setAttribute('aColor', new THREE.BufferAttribute(pColor, 3));
  geo.setAttribute('aSize', new THREE.BufferAttribute(pSize, 1));
  geo.setAttribute('aAlpha', new THREE.BufferAttribute(pAlpha, 1));
  geo.setAttribute('aKind', new THREE.BufferAttribute(pKind, 1));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(pSeed, 1));
  geo.setAttribute('aDelay', new THREE.BufferAttribute(pDelay, 1));
  geo.setAttribute('aRot', new THREE.BufferAttribute(pRot, 1));
  geo.setAttribute('aLayer', new THREE.BufferAttribute(pLayer, 1));

  petalMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uAssemble: { value: 0 },
      uOpacity: { value: 0 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
      uMap: { value: atlasTex },
      uRippleTime: { value: 99 },
      uRippleOrigin: { value: new THREE.Vector2(0, 0) },
    },
    vertexShader: `
      attribute vec3 aStart;
      attribute vec3 aColor;
      attribute float aSize;
      attribute float aAlpha;
      attribute float aKind;
      attribute float aSeed;
      attribute float aDelay;
      attribute float aRot;
      attribute float aLayer;

      uniform float uTime;
      uniform float uAssemble;
      uniform float uPixelRatio;
      uniform float uRippleTime;
      uniform vec2 uRippleOrigin;

      varying vec3 vColor;
      varying float vAlpha;
      varying float vAngle;
      varying float vKind;
      varying float vSparkle;

      float easeInOutCubic(float t) {
        float k = -2.0 * t + 2.0;
        return t < 0.5 ? 4.0 * t * t * t : 1.0 - (k * k * k) / 2.0;
      }

      void main() {
        float rawP = clamp((uAssemble - aDelay * 0.42) / 0.58, 0.0, 1.0);
        float p = easeInOutCubic(rawP);

        float swirl = (1.0 - p) * sin(p * 3.14159265);
        float ang = swirl * (4.6 + aSeed * 5.2);
        float radBoost = swirl * (1.8 + aSeed * 3.2);

        vec3 pos = mix(aStart, position, p);
        float cx = cos(ang);
        float sx = sin(ang);
        vec2 rotXZ = vec2(pos.x * cx - pos.z * sx, pos.x * sx + pos.z * cx);
        pos.x = rotXZ.x + cos(ang + aSeed * 6.28) * radBoost * 0.5;
        pos.z = rotXZ.y + sin(ang + aSeed * 6.28) * radBoost * 0.5;
        pos.y += swirl * (1.2 + aSeed * 1.4);

        // Living synchronized breathing + floating halo drift
        float floatMask = smoothstep(0.55, 1.0, p);
        pos.z += floatMask * (sin(uTime * 0.85 + position.x * 0.72) * 0.08 + cos(uTime * 0.65 + position.y * 0.85) * 0.06);
        pos.y += floatMask * sin(uTime * 0.62) * 0.025;
        // Outer halo petals & tiny butterflies drift gracefully in air!
        if (aLayer > 1.5) {
          pos.x += floatMask * sin(uTime * 0.48 + aSeed * 18.0) * 0.14;
          pos.y += floatMask * cos(uTime * 0.58 + aSeed * 21.0) * 0.14;
        }

        // Safe NaN-free interactive click ripple wave
        float rd = length(position.xy - uRippleOrigin);
        float dw = rd - uRippleTime * 5.2;
        float rw = 0.0;
        if (uRippleTime < 6.0) {
          rw = sin(dw * 3.2) * exp(-(dw * dw) * 0.75) * exp(-uRippleTime * 1.1);
        }
        pos.z += floatMask * rw * 0.85;

        // Fade the face micro-layer (aLayer == 1) completely out once portrait settles
        // so her high-resolution face shines 100% silky, pure & speckle-free!
        float faceSettle = (aLayer > 0.5 && aLayer < 1.5) ? mix(1.0, 0.0, smoothstep(0.60, 0.96, p)) : 1.0;

        vSparkle = 0.90 + 0.16 * sin(uTime * (2.0 + aSeed * 4.5) + aSeed * 36.0);
        vColor = aColor * (0.94 + max(0.0, rw) * 0.35);
        vAlpha = aAlpha * faceSettle;
        vKind = aKind;
        vAngle = aRot + uTime * (aKind > 2.5 ? sin(uTime * 2.0 + aSeed * 10.0) * 0.35 : (0.14 - 0.28 * fract(aSeed * 3.7)));

        vec4 mv = modelViewMatrix * vec4(pos, 1.0);
        float worldSize = aSize * (1.28 - 0.12 * floatMask + swirl * 0.45);
        gl_PointSize = clamp(worldSize * 620.0 * uPixelRatio / max(1.2, -mv.z), 2.0, 28.0);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform sampler2D uMap;
      uniform float uOpacity;
      varying vec3 vColor;
      varying float vAlpha;
      varying float vAngle;
      varying float vKind;
      varying float vSparkle;

      void main() {
        vec2 uv = gl_PointCoord - 0.5;
        float c = cos(vAngle);
        float s = sin(vAngle);
        uv = vec2(uv.x * c - uv.y * s, uv.x * s + uv.y * c) + 0.5;
        if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) discard;

        // Pick 2x2 atlas cell: 0=top-left blossom, 1=top-right petal, 2=bottom-left sparkle, 3=bottom-right butterfly
        float k = floor(vKind + 0.5);
        vec2 offset = vec2(0.0, 0.5); // row 0 (top in flipY=true)
        if (k > 0.5 && k < 1.5) offset = vec2(0.5, 0.5);
        else if (k > 1.5 && k < 2.5) offset = vec2(0.0, 0.0);
        else if (k > 2.5) offset = vec2(0.5, 0.0);

        vec4 tex = texture2D(uMap, uv * 0.48 + offset + vec2(0.01));
        if (tex.a < 0.04) discard;
        gl_FragColor = vec4(vColor * vSparkle, tex.a * vAlpha * uOpacity);
      }
    `,
  });

  const pts = new THREE.Points(geo, petalMat);
  pts.frustumCulled = false;
  portraitGroup.add(pts);
}

loadPetalParticles().catch((err) => console.warn('Petal buffer load error:', err));

// ---------- INTERACTIVITY (mouse parallax + click ripples) ----------
const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
window.addEventListener('pointermove', (e) => {
  pointer.tx = (e.clientX / window.innerWidth) * 2 - 1;
  pointer.ty = -(e.clientY / window.innerHeight) * 2 + 1;
});

const raycaster = new THREE.Raycaster();
const hitPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
const hitPt = new THREE.Vector3();

canvas.addEventListener('pointerdown', (e) => {
  if (sceneTime < 9.5) return;
  const ndc = new THREE.Vector2(
    (e.clientX / window.innerWidth) * 2 - 1,
    -(e.clientY / window.innerHeight) * 2 + 1
  );
  raycaster.setFromCamera(ndc, camera);
  if (raycaster.ray.intersectPlane(hitPlane, hitPt)) {
    const rx = hitPt.x - portraitGroup.position.x;
    const ry = hitPt.y - portraitGroup.position.y;
    portraitMat.uniforms.uRippleOrigin.value.set(rx, ry);
    portraitMat.uniforms.uRippleTime.value = 0;
    if (petalMat) {
      petalMat.uniforms.uRippleOrigin.value.set(rx, ry);
      petalMat.uniforms.uRippleTime.value = 0;
    }
  }
});

// ---------- UI CONTROLS ----------
let sceneTime = 0;
let autoPlay = true;
let hideTimer = null;

function wakeUI() {
  controlsEl.classList.add('active-ui');
  if (hideTimer) window.clearTimeout(hideTimer);
  hideTimer = window.setTimeout(() => {
    controlsEl.classList.remove('active-ui');
  }, 2800);
}
window.addEventListener('pointermove', wakeUI);

function jumpTo(t) {
  sceneTime = Math.max(0, Math.min(DURATION, t));
  autoPlay = true;
  if (sceneTime < 13.0) {
    dedicationEl.classList.remove('visible');
  }
  wakeUI();
}

btnReplay.addEventListener('click', (e) => {
  e.stopPropagation();
  jumpTo(0);
});

chapterBtns.forEach((btn) => {
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    jumpTo(parseFloat(btn.dataset.time || '0'));
  });
});

btnSound.addEventListener('click', (e) => {
  e.stopPropagation();
  const playing = audio.toggle();
  btnSound.setAttribute('aria-pressed', String(playing));
  iconMuted.classList.toggle('hidden', playing);
  iconPlaying.classList.toggle('hidden', !playing);
});

// ---------- RESIZE ----------
window.addEventListener('resize', () => {
  const w = window.innerWidth;
  const h = window.innerHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
  if (composer) composer.setSize(w, h);
  if (bloomPass) bloomPass.resolution.set(w, h);
  if (petalMat) petalMat.uniforms.uPixelRatio.value = Math.min(window.devicePixelRatio || 1, 2);
});

// ---------- CAMERA CHOREOGRAPHY ----------
const camPos = new THREE.Vector3();
const camLook = new THREE.Vector3();

function updateCamera(t) {
  if (t < T_GARDEN_END) {
    // Chapter 1: High aerial spiral framing the ENTIRE heart cleanly above the control bar!
    const u = easeInOutCubic(t / T_GARDEN_END);
    const angle = u * 0.58 - 0.12;
    const radius = lerp(9.4, 8.2, u);
    const height = lerp(25.2, 4.6, u);
    camPos.set(Math.sin(angle) * radius * 0.42, height, Math.cos(angle) * radius);
    camLook.set(0, lerp(0.0, 0.35, u), lerp(1.55, -0.4, u));
  } else if (t < T_BLOOMS_END) {
    // Chapter 2: Low magical glide through the glowing white daisies & golden rose (00:03 - 00:06.3)
    const u = easeInOutCubic((t - T_GARDEN_END) / (T_BLOOMS_END - T_GARDEN_END));
    camPos.set(
      lerp(1.4, -0.65, u) + Math.sin(u * Math.PI) * 0.65,
      lerp(2.25, 1.42, u) + Math.sin(u * Math.PI * 1.4) * 0.25,
      lerp(4.45, 0.95, u)
    );
    camLook.set(
      lerp(-0.25, -0.15, u),
      lerp(0.55, 1.35, u * u),
      lerp(-0.85, -3.5, u)
    );
  } else if (t < T_SKY_END) {
    // Chapter 3: Tilt gracefully up into the moonlit starry sky as butterflies swirl upward! (00:06.3 - 00:09.4)
    const u = easeInOutCubic((t - T_BLOOMS_END) / (T_SKY_END - T_BLOOMS_END));
    camPos.set(
      lerp(-0.65, 0.0, u),
      lerp(1.42, 10.6, u),
      lerp(0.95, 9.6, u)
    );
    camLook.set(
      0,
      lerp(1.35, 14.5, u),
      lerp(-3.5, -14.0, u)
    );
  } else {
    // Chapters 4 & 5: Float serenely before Angelina's luminous 9,000-petal portrait!
    const u = easeOutCubic((t - T_SKY_END) / (T_PORTRAIT_READY - T_SKY_END));
    const aspect = window.innerWidth / window.innerHeight;
    // Slightly pull back on narrow portrait mobile screens so her full portrait fits gracefully!
    const baseDist = aspect < 0.85 ? 11.4 : aspect < 1.15 ? 9.8 : 8.75;
    camPos.set(
      lerp(0.0, 0.0, u),
      lerp(10.6, 11.88, u),
      lerp(9.6, baseDist, u)
    );
    camLook.set(0, lerp(14.5, 11.78, u), 0);
  }

  // Gentle interactive mouse parallax (stronger during portrait stage)
  const par = smooth(8.5, 12.5, t);
  camPos.x += pointer.x * (0.35 + 0.65 * par);
  camPos.y += pointer.y * (0.2 + 0.4 * par);

  camera.position.copy(camPos);
  camera.lookAt(camLook);
}

// ---------- ANIMATE FRAME ----------
function updateScene(t, elapsed) {
  skyMat.uniforms.uTime.value = elapsed;
  starMat.uniforms.uTime.value = elapsed;
  pollenMat.uniforms.uTime.value = elapsed;

  // Fade garden softly down as we ascend into the portrait sky
  // Keep depthWrite=true opaque cutout while garden is at 100% (ZERO draw-order glitches!)
  const gardenFade = 1.0 - smooth(7.4, 11.2, t);
  gardenGroup.visible = gardenFade > 0.01;
  mistMat.uniforms.uTime.value = elapsed;
  if (gardenGroup.visible) {
    const needFade = gardenFade < 0.99;
    if (needFade !== flowersFading) {
      flowersFading = needFade;
      flowerMaterials.forEach((m) => {
        m.transparent = needFade;
        m.depthWrite = !needFade;
        m.needsUpdate = true;
      });
    }
    flowerMaterials.forEach((m) => {
      m.opacity = gardenFade;
    });
    bedMat.opacity = 0.92 * gardenFade;
    mistMat.uniforms.uOpacity.value = gardenFade;
    pollenMat.uniforms.uOpacity.value = 0.92 * gardenFade;
    gardenGroup.rotation.y = Math.sin(elapsed * 0.14) * 0.025;
  }

  // Moon shines softly behind the vortex, then fades cleanly away so it never overlaps her face!
  const moonShow = smooth(5.2, 7.0, t) * (1.0 - smooth(9.2, 11.8, t));
  moonMat.opacity = moonShow * 0.72;
  moon.visible = moonMat.opacity > 0.01;
  moon.position.y = lerp(22, 19.5, smooth(6.0, 9.5, t));

  // Animate iridescent butterflies!
  const vortexT = smooth(6.0, 9.2, t);
  const portraitT = smooth(9.6, 13.8, t);

  for (let i = 0; i < butterflies.length; i++) {
    const b = butterflies[i];
    // Rapid lively wing flapping
    const flap = Math.sin(elapsed * b.flapSpeed + b.flapPhase) * 1.08 + 0.12;
    b.rw.rotation.y = flap;
    b.lw.rotation.y = -flap;

    // 1. Garden fluttering
    const gx = b.gx + Math.sin(elapsed * 0.85 + b.flapPhase) * 0.65;
    const gy = b.gy + Math.sin(elapsed * 1.25 + b.flapPhase * 1.7) * 0.45;
    const gz = b.gz + Math.cos(elapsed * 0.78 + b.flapPhase) * 0.65;

    // 2. Moonlit upward vortex spiral
    const va = b.vAngle0 + (elapsed * 1.05 + vortexT * 3.8);
    const vr = b.vRad * (1.0 - 0.35 * vortexT);
    const vx = Math.cos(va) * vr;
    const vy = b.vHeight + vortexT * 4.5 + Math.sin(elapsed + b.flapPhase) * 0.4;
    const vz = Math.sin(va) * vr - 2.0;

    // 3. Soft dreamy wings framing the LEFT and RIGHT sides of Angelina's portrait (never crossing her face!)
    const pa = b.pAng + elapsed * b.pSpeed * 0.5;
    const px = b.sideSign * (3.65 + (Math.sin(pa) * 0.5 + 0.5) * 2.55);
    const py = 12.2 + b.py + Math.sin(elapsed * 0.7 + b.flapPhase) * 0.48;
    const pz = b.pz + Math.cos(pa) * 0.55;

    let x = lerp(gx, vx, vortexT);
    let y = lerp(gy, vy, vortexT);
    let z = lerp(gz, vz, vortexT);

    x = lerp(x, px, portraitT);
    y = lerp(y, py, portraitT);
    z = lerp(z, pz, portraitT);

    b.root.position.set(x, y, z);

    // Orient gracefully toward flight direction
    const aheadX = -Math.sin(va) * 0.5;
    const aheadZ = Math.cos(va) * 0.5;
    b.root.rotation.set(
      0.32 + Math.sin(elapsed * 1.1 + b.flapPhase) * 0.14,
      Math.atan2(aheadX, aheadZ),
      Math.sin(elapsed * 2.0 + b.flapPhase) * 0.22
    );

    // Hide most non-hero butterflies softly once portrait arrives so frame stays serene & poetic!
    const s = portraitT > 0.15 && i >= 38
      ? lerp(b.baseScale, b.baseScale * 0.25, portraitT)
      : b.baseScale * lerp(1.0, 0.78, portraitT);
    b.root.scale.setScalar(s);
    b.root.visible = !(portraitT > 0.65 && i >= 56);
  }

  // Portrait assembly morph (7.6s -> 13.4s)
  const assemble = smooth(7.6, 13.4, t);
  const pOpacity = smooth(7.1, 8.6, t);
  if (petalMat) {
    petalMat.uniforms.uTime.value = elapsed;
    petalMat.uniforms.uAssemble.value = assemble;
    petalMat.uniforms.uOpacity.value = pOpacity;
  }
  portraitMat.uniforms.uTime.value = elapsed;
  portraitMat.uniforms.uReveal.value = smooth(9.4, 13.2, t);
  portraitMat.uniforms.uOpacity.value = smooth(9.3, 11.4, t);

  // Soft delicate bloom during portrait so eyes, hibiscus & smile stay jewel-crisp!
  if (bloomPass) {
    bloomPass.strength = lerp(0.32, 0.16, smooth(10.0, 13.6, t));
  }

  // Soft ambient halo behind her high-res flower & butterfly portrait!
  auraMat.opacity = smooth(9.5, 13.5, t) * (0.40 + 0.08 * Math.sin(elapsed * 0.8));

  // Gentle floating tilt following mouse
  portraitGroup.rotation.y = pointer.x * 0.095;
  portraitGroup.rotation.x = -pointer.y * 0.055;

  // Final poetic dedication fades in right at 13.6s!
  if (t >= 13.6) {
    dedicationEl.classList.add('visible');
  } else {
    dedicationEl.classList.remove('visible');
  }

  // Progress bar & active chapter pill
  progressFill.style.width = `${clamp01(t / DURATION) * 100}%`;
  const activeIdx = t < 3.0 ? 0 : t < 6.3 ? 1 : t < 9.4 ? 2 : 3;
  chapterBtns.forEach((btn, idx) => btn.classList.toggle('active', idx === activeIdx));

  updateCamera(t);
}

// ---------- LOOP ----------
const clock = new THREE.Clock();
let totalElapsed = 0;

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  totalElapsed += dt;

  // Smooth pointer damping
  pointer.x += (pointer.tx - pointer.x) * Math.min(1, dt * 4.5);
  pointer.y += (pointer.ty - pointer.y) * Math.min(1, dt * 4.5);

  if (autoPlay && sceneTime < DURATION) {
    sceneTime = Math.min(DURATION, sceneTime + dt);
  }
  portraitMat.uniforms.uRippleTime.value += dt;
  if (petalMat) petalMat.uniforms.uRippleTime.value += dt;

  updateScene(sceneTime, totalElapsed);

  if (composer) {
    composer.render();
  } else {
    renderer.render(scene, camera);
  }
}

// Hide loader cleanly once first frame renders
updateScene(0, 0);
window.setTimeout(() => loaderEl.classList.add('fade-out'), 320);

// Debug / verification hook
window.__ANGELINA__ = {
  setTime(t) {
    sceneTime = Math.max(0, Math.min(DURATION, t));
    autoPlay = false;
    updateScene(sceneTime, totalElapsed + t * 0.05);
    if (composer) composer.render();
    else renderer.render(scene, camera);
  },
  play() {
    autoPlay = true;
  },
  getTime() {
    return sceneTime;
  },
};

animate();
