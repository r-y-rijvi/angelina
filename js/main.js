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
const DURATION = 15.6;
const CAM_END = 14.2;

// Resting timestamps when user jumps to a chapter tab to play & interact
const CHAPTER_TIMES = {
  garden: 0.0,
  blooms: 5.2,
  sky: 8.6,
  her: 15.2,
};

const STAGE_HINTS = {
  garden: 'move/click flowers · drag to orbit · scroll or pinch to zoom',
  blooms: 'tap roses & daisies · drag to orbit · scroll or pinch to zoom',
  sky: 'move your cursor to swirl the moonlit butterflies',
  her: 'touch any part of her portrait to scatter flowers & butterflies',
};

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

// Smooth C1-continuous pace curve with ZERO internal pauses (matched slope at s = 0.70!)
function glideProgress(t) {
  const s = clamp01(t / CAM_END);
  if (s <= 0.7) return s * 1.15;
  return 1 - 0.195 * Math.pow((1 - s) / 0.3, 1.77);
}

// Staggered swarm scatter-and-reform (~3.4s total, supporting up to 3 overlapping touches)
const WAVE_DURATION = 3.6;
const MAX_TOUCHES = 3;
const touchOrigins = [
  new THREE.Vector2(99, 99),
  new THREE.Vector2(99, 99),
  new THREE.Vector2(99, 99),
];
const touchTimes = [99, 99, 99];
let touchCursor = 0;

function registerPortraitTouch(rx, ry, worldX, worldY) {
  const slot = touchCursor % MAX_TOUCHES;
  touchCursor++;
  touchOrigins[slot].set(rx, ry);
  touchTimes[slot] = 0;
  portraitMat.uniforms.uTouchOrigin.value[slot].set(rx, ry - portraitMesh.position.y);
  portraitMat.uniforms.uTouchTime.value[slot] = 0;
  if (petalMat) {
    petalMat.uniforms.uTouchOrigin.value[slot].set(rx, ry);
    petalMat.uniforms.uTouchTime.value[slot] = 0;
  }
  spawnPatchButterflies(worldX, worldY, 0.30, 64);
  spawnSparkleBurst(worldX, worldY, 0.45, 68, 2.9);
}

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
const hintEl = document.getElementById('hint');
const progressFill = document.getElementById('progress-fill');
const controlsEl = document.getElementById('controls');
const btnPlay = document.getElementById('btn-play');
const iconPause = document.getElementById('icon-pause');
const iconPlay = document.getElementById('icon-play');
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

// ---------- POST-PROCESSING (soft dreamy bloom) ----------
let composer = null;
let bloomPass = null;
try {
  composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  bloomPass = new UnrealBloomPass(
    new THREE.Vector2(window.innerWidth, window.innerHeight),
    0.34,
    0.45,
    0.84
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

// ---------- SKY DOME ----------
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

// ---------- INTERACTIVE HEART GARDEN (~5,200 depth-sorted cupped moonlit flowers!) ----------
const gardenGroup = new THREE.Group();
scene.add(gardenGroup);

// Shared interactive shader uniforms for ALL flowers
const flowerShared = {
  uTime: { value: 0 },
  uOpacity: { value: 1.0 },
  uCursor: { value: new THREE.Vector2(999, 999) },
  uCursorActive: { value: 0 },
  uRippleOrigin: { value: new THREE.Vector2(0, 0) },
  uRippleTime: { value: 99 },
};

// Silvery-lavender moonlit meadow mist halo around the heart garden bed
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
      vec3 outerCol = vec3(0.06, 0.05, 0.16);
      vec3 innerCol = vec3(0.18, 0.13, 0.34);
      vec3 col = mix(outerCol, innerCol, smoothstep(0.9, 0.2, d)) * drift;
      float bx = p.x - 0.12;
      float by = p.y - 0.38;
      float beam = exp(-(bx * bx) * 3.2 - (by * by) * 2.4);
      col += vec3(0.16, 0.18, 0.30) * beam;
      gl_FragColor = vec4(col, mist * 0.62 * uOpacity);
    }
  `,
});
const mistMesh = new THREE.Mesh(mistGeo, mistMat);
mistMesh.position.y = -0.32;
gardenGroup.add(mistMesh);

// Velvet mossy heart bed aligned 100% inside ivory daisy border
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

// 8 Painterly Moonlit Flower Textures (512x512)
const flowerTextures = [
  createDaisyTexture(512, '#faf8ff', '#c6bee2', '#ffcb40'),
  createRoseTexture(512, '#fff5d2', '#ffb13c', '#b83e18', '#fff0d6'),
  createRoseTexture(512, '#ffeaf4', '#ff64aa', '#8e144e', '#ffd8eb'),
  createBlossomTexture(512, 12, '#ffaad6', '#cc1b74', '#400626', '#ffde64'),
  createBlossomTexture(512, 9, '#e9d2ff', '#9c40ec', '#2e0854', '#ffd868'),
  createBlossomTexture(512, 10, '#cadfff', '#3b6fe6', '#101d5c', '#ffe47a'),
  createBlossomTexture(512, 6, '#ffe2d2', '#f26242', '#6a121c', '#ffd964'),
  createClusterTexture(512),
];

const flowerBuckets = flowerTextures.map(() => []);
function addFlower(bucketIdx, x, y, z, scale, tiltX, tiltZ, rotY, tintColor, seed) {
  flowerBuckets[bucketIdx].push({ x, y, z, scale, tiltX, tiltZ, rotY, tintColor, seed });
}

// 1. Double-layered moonlit ivory daisy & baby's-breath border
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

// 2. Dense overflowing velvet moonlit meadow (~4,100 blossoms)
const INNER_COUNT = 4100;
for (let i = 0; i < INNER_COUNT; i++) {
  const t = rand() * Math.PI * 2;
  const r = Math.pow(rand(), 0.52) * 0.91;
  const [hx, hy] = heartPoint(t, 0.42 * r);
  const z = -hy;
  const p = rand();
  let bucket = 2;
  if (p < 0.21) bucket = 2;
  else if (p < 0.38) bucket = 3;
  else if (p < 0.53) bucket = 4;
  else if (p < 0.66) bucket = 5;
  else if (p < 0.77) bucket = 0;
  else if (p < 0.87) bucket = 1;
  else if (p < 0.94) bucket = 6;
  else bucket = 7;

  const mound = (1 - r * r) * 0.38 + Math.sin(hx * 0.8 + z * 0.7) * 0.08;
  const y = 0.04 + mound + rand() * 0.46;
  const s = (bucket === 7 ? 0.38 : 0.42) + rand() * 0.58;
  const moonLit = 0.56 + 0.22 * (1.0 - r) + 0.14 * Math.max(0, -z * 0.16);
  const col = new THREE.Color(moonLit * 0.95, moonLit * 0.92, Math.min(1.0, moonLit * 1.06));
  addFlower(bucket, hx, y, z, s, (rand() - 0.5) * 0.62, (rand() - 0.5) * 0.62, rand() * Math.PI * 2, col, rand());
}

// 3. Hero big moonlit daisies & golden-amber rose along the Blooms glide path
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
addFlower(1, -0.35, 1.05, -0.70, 2.15, 0.42, -0.14, 0.35, new THREE.Color('#fff4d8'), 0.2);
addFlower(1, 1.38, 0.78, -1.62, 1.48, 0.36, 0.12, 1.2, new THREE.Color('#ffe8bc'), 0.5);
addFlower(2, -1.55, 0.86, -1.08, 1.42, 0.34, -0.16, 2.1, new THREE.Color('#ffdce9'), 0.8);
addFlower(4, 0.92, 0.80, -2.05, 1.36, 0.34, 0.14, 0.8, new THREE.Color('#ecd8ff'), 0.4);
addFlower(3, -0.95, 0.76, -1.85, 1.28, 0.32, -0.12, 1.6, new THREE.Color('#ffc4e2'), 0.6);

function createCuppedFlowerGeo() {
  const geo = new THREE.PlaneGeometry(1, 1, 6, 6);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    pos.setZ(i, (x * x + y * y) * 0.32);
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
  const mat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    transparent: false,
    depthWrite: true,
    depthTest: true,
    uniforms: {
      uMap: { value: flowerTextures[bIdx] },
      uTime: flowerShared.uTime,
      uOpacity: flowerShared.uOpacity,
      uCursor: flowerShared.uCursor,
      uCursorActive: flowerShared.uCursorActive,
      uRippleOrigin: flowerShared.uRippleOrigin,
      uRippleTime: flowerShared.uRippleTime,
    },
    vertexShader: `
      uniform float uTime;
      uniform vec2 uCursor;
      uniform float uCursorActive;
      uniform vec2 uRippleOrigin;
      uniform float uRippleTime;

      varying vec2 vUv;
      varying vec3 vColor;
      varying float vGlow;

      void main() {
        vUv = uv;
        // Convert instanceColor to linear-safe tint
        #ifdef USE_INSTANCING_COLOR
          vColor = instanceColor;
        #else
          vColor = vec3(1.0);
        #endif

        vec3 instCenter = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
        float seed = fract(sin(dot(instCenter.xz, vec2(12.9898, 78.233))) * 43758.5453);

        // Gentle constant moonlit meadow breeze
        float breeze = sin(uTime * 1.45 + instCenter.x * 0.62 + instCenter.z * 0.48 + seed * 6.28) * 0.05;

        // Interactive hover breeze: flowers lift, bloom larger, tilt away & shimmer!
        vec2 toCursor = instCenter.xz - uCursor;
        float cd = length(toCursor);
        float hover = exp(-(cd * cd) / 3.6) * uCursorActive;

        // Expanding click ripple wave across the entire heart bed!
        float rd = length(instCenter.xz - uRippleOrigin);
        float rWave = 0.0;
        if (uRippleTime < 4.5) {
          float dw = rd - uRippleTime * 5.6;
          rWave = sin(dw * 2.8) * exp(-(dw * dw) * 0.48) * exp(-uRippleTime * 0.72);
        }

        // Local scale pulse on hover or ripple wave
        float boost = 1.0 + hover * 0.28 + max(0.0, rWave) * 0.22;
        vec3 localPos = position * boost;
        // Gentle tilt away from cursor
        if (hover > 0.01) {
          vec2 pushDir = normalize(toCursor + vec2(0.0001));
          localPos.x += pushDir.x * localPos.y * hover * 0.8 + pushDir.x * hover * 0.16;
          localPos.z += pushDir.y * localPos.y * hover * 0.8 + pushDir.y * hover * 0.16;
        }

        vec4 worldPos = modelMatrix * instanceMatrix * vec4(localPos, 1.0);
        worldPos.y += breeze + hover * 0.46 + rWave * 0.68;

        vGlow = hover * 0.48 + max(0.0, rWave) * 0.52;
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      uniform sampler2D uMap;
      uniform float uOpacity;
      varying vec2 vUv;
      varying vec3 vColor;
      varying float vGlow;

      void main() {
        vec4 tex = texture2D(uMap, vUv);
        if (tex.a < 0.62) discard;
        // Silvery-warm magical glow boost on touched flowers!
        vec3 col = tex.rgb * vColor * (1.0 + vGlow * 0.45) + vec3(0.22, 0.14, 0.30) * vGlow * 0.32;
        gl_FragColor = vec4(col, tex.a * uOpacity);
      }
    `,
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
gardenGroup.add(new THREE.Points(pollenGeo, pollenMat));

// Interactive click sparkle burst pool (rises magically when clicking flowers!)
const BURST_MAX = 240;
const burstPos = new Float32Array(BURST_MAX * 3);
const burstVel = new Float32Array(BURST_MAX * 3);
const burstCol = new Float32Array(BURST_MAX * 3);
const burstLife = new Float32Array(BURST_MAX);
let burstHead = 0;
const burstGeo = new THREE.BufferGeometry();
burstGeo.setAttribute('position', new THREE.BufferAttribute(burstPos, 3));
burstGeo.setAttribute('color', new THREE.BufferAttribute(burstCol, 3));
burstGeo.setAttribute('aLife', new THREE.BufferAttribute(burstLife, 1));
const burstMat = new THREE.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  uniforms: { uMap: { value: glowDotTex } },
  vertexShader: `
    attribute float aLife;
    varying vec3 vColor;
    varying float vLife;
    void main() {
      vColor = color;
      vLife = aLife;
      vec4 mv = modelViewMatrix * vec4(position, 1.0);
      gl_PointSize = max(0.0, aLife * 14.0 * (12.0 / max(1.5, -mv.z)));
      gl_Position = projectionMatrix * mv;
    }
  `,
  fragmentShader: `
    uniform sampler2D uMap;
    varying vec3 vColor;
    varying float vLife;
    void main() {
      if (vLife <= 0.01) discard;
      vec4 t = texture2D(uMap, gl_PointCoord);
      gl_FragColor = vec4(vColor, t.a * vLife);
    }
  `,
  vertexColors: true,
});
const burstPoints = new THREE.Points(burstGeo, burstMat);
burstPoints.frustumCulled = false;
scene.add(burstPoints);

const burstPalette = [
  new THREE.Color('#ffd87a'),
  new THREE.Color('#ff8ad4'),
  new THREE.Color('#c298ff'),
  new THREE.Color('#9ceaff'),
  new THREE.Color('#ffffff'),
];
function spawnSparkleBurst(x, y, z, count = 42, spread = 2.6) {
  for (let n = 0; n < count; n++) {
    const idx = burstHead % BURST_MAX;
    burstHead++;
    burstPos[idx * 3] = x + (Math.random() - 0.5) * 0.4;
    burstPos[idx * 3 + 1] = y + Math.random() * 0.25;
    burstPos[idx * 3 + 2] = z + (Math.random() - 0.5) * 0.4;
    const ang = Math.random() * Math.PI * 2;
    const spd = (0.4 + Math.random() * 1.1) * spread;
    burstVel[idx * 3] = Math.cos(ang) * spd;
    burstVel[idx * 3 + 1] = 1.6 + Math.random() * 2.8;
    burstVel[idx * 3 + 2] = Math.sin(ang) * spd;
    const c = burstPalette[n % burstPalette.length];
    burstCol[idx * 3] = c.r;
    burstCol[idx * 3 + 1] = c.g;
    burstCol[idx * 3 + 2] = c.b;
    burstLife[idx] = 0.85 + Math.random() * 0.55;
  }
  burstGeo.attributes.position.needsUpdate = true;
  burstGeo.attributes.color.needsUpdate = true;
  burstGeo.attributes.aLife.needsUpdate = true;
}

// ---------- IRIDESCENT BUTTERFLIES (180 jewel-toned flapping butterflies!) ----------
const wingPalettes = [
  ['#a8f8ff', '#1ed4ff', '#3858e8', '#781ee0'],
  ['#ffd4f0', '#ff2e9c', '#981ee8', '#340ea8'],
  ['#ffeec4', '#ffb82e', '#eb4422', '#b81068'],
  ['#ccf8ff', '#28d8f0', '#e848b8', '#f0a830'],
];
const wingMaterials = wingPalettes.map(
  (pal) =>
    new THREE.MeshBasicMaterial({
      map: createButterflyWingTexture(pal, 256),
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      opacity: 0.9,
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

  const t = rand() * Math.PI * 2;
  const r = Math.pow(rand(), 0.65) * 1.05;
  const [hx, hy] = heartPoint(t, 0.44 * r);
  const gy = 0.55 + rand() * 3.8;
  const scale = i < 16 ? 0.95 + rand() * 0.72 : 0.42 + rand() * 0.58;
  root.scale.setScalar(scale);

  const pAng = rand() * Math.PI * 2;
  const sideSign = i % 2 === 0 ? 1 : -1;
  const pRad = 4.2 + rand() * 3.0;
  const pY = (rand() - 0.44) * 5.0;
  const pZ = -0.5 - rand() * 1.4;

  const vRad = 0.8 + rand() * 6.5;
  const vAngle0 = rand() * Math.PI * 2;
  const vHeight = 1.2 + rand() * 14.5;

  // Deterministic outward burst direction for portrait click-to-scatter!
  const bAng = rand() * Math.PI * 2;
  const bDist = 4.5 + rand() * 5.0;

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
    pAng,
    pRad,
    py: pY,
    pz: pZ,
    sideSign,
    pSpeed: (0.14 + rand() * 0.25) * (rand() < 0.5 ? 1 : -1),
    flapSpeed: 9 + rand() * 9,
    flapPhase: rand() * Math.PI * 2,
    isHero: i < 16,
    baseScale: scale,
    // Interactive nudge offset (decays smoothly back to zero)
    ox: 0,
    oy: 0,
    oz: 0,
    // Scatter burst vector
    sx: Math.cos(bAng) * bDist,
    sy: Math.sin(bAng) * bDist * 0.75 + 0.6,
    sz: (rand() - 0.3) * 4.5,
  });
  butterflyGroup.add(root);
}

// Real 3D stained-glass flapping butterflies that burst out like a startled horde around any touch,
// hover/flutter wildly outward, and glide organically back together!
const patchButterflies = [];
const PATCH_BFLY_MAX = 96;
let patchBflyCursor = 0;
for (let i = 0; i < PATCH_BFLY_MAX; i++) {
  const mat = wingMaterials[i % wingMaterials.length].clone();
  mat.opacity = 0;
  const root = new THREE.Group();
  const rw = new THREE.Mesh(rightWingGeo, mat);
  const lw = new THREE.Mesh(leftWingGeo, mat);
  root.add(rw, lw);
  root.visible = false;
  scene.add(root);
  patchButterflies.push({
    root,
    rw,
    lw,
    mat,
    active: false,
    age: 0,
    delay: 0,
    dur: 3.1,
    ox: 0,
    oy: 0,
    oz: 0,
    dx: 0,
    dy: 0,
    dz: 0,
    swirlSign: 1,
    flapSpeed: 18,
    flapPhase: 0,
    baseScale: 0.48,
  });
}

function spawnPatchButterflies(wx, wy, wz, count = 64) {
  for (let n = 0; n < count; n++) {
    const b = patchButterflies[patchBflyCursor % PATCH_BFLY_MAX];
    patchBflyCursor++;
    b.active = true;
    // Slight chain-reaction stagger outward from the exact touch point!
    const sa = Math.random() * Math.PI * 2;
    const sr = Math.pow(Math.random(), 0.72) * 2.9;
    b.delay = sr * 0.13 + Math.random() * 0.08;
    b.age = 0;
    b.dur = 2.65 + Math.random() * 0.85;
    b.ox = wx + Math.cos(sa) * sr;
    b.oy = wy + Math.sin(sa) * sr * 0.86;
    b.oz = wz + (Math.random() - 0.5) * 0.35;
    // Flee outward broadly like a startled horde of butterflies!
    const outAng = sa + (Math.random() - 0.5) * 0.85;
    const outDist = 2.4 + Math.random() * 4.4;
    b.dx = Math.cos(outAng) * outDist;
    b.dy = Math.sin(outAng) * outDist * 0.88 + (Math.random() - 0.2) * 1.1;
    b.dz = 0.7 + Math.random() * 2.6;
    b.swirlSign = Math.random() < 0.5 ? 1 : -1;
    b.flapSpeed = 16 + Math.random() * 12;
    b.flapPhase = Math.random() * Math.PI * 2;
    b.baseScale = 0.30 + Math.random() * 0.42;
    b.root.visible = false;
  }
}

function updatePatchButterflies(elapsed, dt) {
  for (let i = 0; i < PATCH_BFLY_MAX; i++) {
    const b = patchButterflies[i];
    if (!b.active) continue;
    b.age += dt;
    const t = b.age - b.delay;
    if (t < 0) {
      b.root.visible = false;
      continue;
    }
    if (t >= b.dur) {
      b.active = false;
      b.root.visible = false;
      continue;
    }
    b.root.visible = true;
    const u = t / b.dur;
    // Startle burst (0 -> 0.24) -> hover/flutter wildly (0.24 -> 0.52) -> glide back together (0.52 -> 1.0)!
    let env = 0;
    if (u < 0.24) {
      env = easeOutCubic(u / 0.24);
    } else if (u < 0.52) {
      env = 1.0 + Math.sin(((u - 0.24) / 0.28) * Math.PI) * 0.12;
    } else {
      env = 1.0 - easeInOutCubic((u - 0.52) / 0.48);
    }

    const swirl = Math.sin(u * Math.PI) * 0.85 * b.swirlSign;
    const tx = b.ox + b.dx * env + Math.cos(elapsed * 3.1 + b.flapPhase) * 0.30 * env + swirl * (b.dy * 0.15);
    const ty = b.oy + b.dy * env + Math.sin(elapsed * 3.6 + b.flapPhase) * 0.32 * env - swirl * (b.dx * 0.15);
    const tz = b.oz + b.dz * env;

    const prevX = b.root.position.x;
    const prevY = b.root.position.y;
    b.root.position.set(tx, ty, tz);

    const flap = Math.sin(elapsed * b.flapSpeed + b.flapPhase) * 1.15 + 0.12;
    b.rw.rotation.y = flap;
    b.lw.rotation.y = -flap;

    const travelAng = Math.atan2(ty - prevY, tx - prevX);
    b.root.rotation.set(
      0.34 + Math.sin(elapsed * 3.5 + b.flapPhase) * 0.22,
      Math.cos(travelAng) * 0.55,
      t < 0.08 ? 0 : Math.sin(elapsed * 4.5 + b.flapPhase) * 0.38
    );

    const fade = smooth(0.0, 0.08, u) * (1.0 - smooth(0.84, 1.0, u));
    b.mat.opacity = 0.94 * fade;
    b.root.scale.setScalar(b.baseScale * (0.62 + 0.72 * env));
  }
}

// ---------- ANGELINA'S FULL-FLOWER & BUTTERFLY PORTRAIT ----------
const portraitGroup = new THREE.Group();
portraitGroup.position.set(0, 12.12, 0);
scene.add(portraitGroup);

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
    uTouchOrigin: {
      value: [
        new THREE.Vector2(99, 99),
        new THREE.Vector2(99, 99),
        new THREE.Vector2(99, 99),
      ],
    },
    uTouchTime: { value: [99, 99, 99] },
  },
  vertexShader: `
    uniform float uTime;
    uniform vec2 uTouchOrigin[3];
    uniform float uTouchTime[3];
    varying vec2 vUv;
    varying vec2 vLocal;
    varying float vPatchGlow;

    // Chain-reaction swarm envelope: fast startle -> airy flutter hold -> gentle return
    float swarmEnvelope(float t) {
      if (t < 0.0 || t >= 2.75) return 0.0;
      if (t < 0.42) {
        float k = 1.0 - t / 0.42;
        return 1.0 - k * k * k;
      }
      if (t < 1.25) return 1.0;
      float r = clamp((t - 1.25) / 1.50, 0.0, 1.0);
      float m = -2.0 * r + 2.0;
      return 1.0 - (r < 0.5 ? 4.0 * r * r * r : 1.0 - (m * m * m) / 2.0);
    }

    void main() {
      vUv = uv;
      vLocal = position.xy;
      vec3 pos = position;
      pos.z += sin(uTime * 0.85 + pos.x * 0.72) * 0.08 + cos(uTime * 0.65 + pos.y * 0.85) * 0.06;
      pos.y += sin(uTime * 0.62) * 0.025;

      float totalGlow = 0.0;
      for (int i = 0; i < 3; i++) {
        float tt = uTouchTime[i];
        if (tt < 4.0) {
          float rd = length(position.xy - uTouchOrigin[i]);
          // Startle wave propagates outward quickly from exact touch point!
          float env = swarmEnvelope(tt - rd * 0.14);
          float reach = 1.0 - smoothstep(1.8, 5.2, rd);
          float lift = env * reach;
          pos.z += lift * 0.42;
          totalGlow = max(totalGlow, lift);
        }
      }
      vPatchGlow = totalGlow;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D uMap;
    uniform float uHasMap;
    uniform float uTime;
    uniform float uReveal;
    uniform float uOpacity;
    uniform vec2 uTouchOrigin[3];
    uniform float uTouchTime[3];
    varying vec2 vUv;
    varying vec2 vLocal;
    varying float vPatchGlow;

    float swarmEnvelope(float t) {
      if (t < 0.0 || t >= 2.75) return 0.0;
      if (t < 0.42) {
        float k = 1.0 - t / 0.42;
        return 1.0 - k * k * k;
      }
      if (t < 1.25) return 1.0;
      float r = clamp((t - 1.25) / 1.50, 0.0, 1.0);
      float m = -2.0 * r + 2.0;
      return 1.0 - (r < 0.5 ? 4.0 * r * r * r : 1.0 - (m * m * m) / 2.0);
    }

    void main() {
      if (uHasMap < 0.5) discard;
      vec4 tex = texture2D(uMap, vUv);
      if (tex.a < 0.01) discard;

      // Smooth radial bloom reveal centered on her smile & eyes
      vec2 faceCenter = vec2(0.56, 0.56);
      float dist = length((vUv - faceCenter) * vec2(1.05, 1.0));
      float waveEdge = uReveal * 1.15 - 0.12;
      float revealAlpha = 1.0 - smoothstep(waveEdge - 0.22, waveEdge + 0.12, dist);

      // Wide organic chain-reaction scatter: dissolves outward from the touch point as butterflies lift off,
      // leaving starry night sky behind them while outer stragglers linger and reform organically!
      float keepAlpha = 1.0;
      float rimGlow = 0.0;
      for (int i = 0; i < 3; i++) {
        float tt = uTouchTime[i];
        if (tt < 4.0) {
          vec2 d = vLocal - uTouchOrigin[i];
          float rd = length(d);
          float ang = atan(d.y, d.x);
          float wobble = 0.30 * sin(ang * 5.0 + tt * 1.8) + 0.20 * cos(ang * 9.0 - tt * 1.3);
          float localT = tt - max(0.0, rd + wobble) * 0.14;
          float env = swarmEnvelope(localT);
          // Broad reach: touching her face startles everything around it (~4.6-unit radius),
          // touching a far corner lets the opposite side stay calmly poised!
          float reach = 1.0 - smoothstep(1.9, 4.9, rd + wobble * 0.6);
          keepAlpha *= (1.0 - env * reach * 0.98);
          float edge = env * (1.0 - env) * 4.0 * reach;
          rimGlow = max(rimGlow, edge);
        }
      }

      float shimmer = 0.96 + 0.05 * sin(uTime * 1.4 + vLocal.x * 2.1 + vLocal.y * 1.7);
      vec3 col = tex.rgb * shimmer + vec3(0.32, 0.16, 0.38) * (rimGlow * 0.38 + vPatchGlow * 0.10);
      float alpha = tex.a * revealAlpha * keepAlpha * uOpacity;
      if (alpha < 0.005) discard;
      gl_FragColor = vec4(col, alpha);
    }
  `,
});

const portraitMesh = new THREE.Mesh(portraitGeo, portraitMat);
portraitMesh.position.set(0, -0.1875, -0.05);
portraitGroup.add(portraitMesh);

const texLoader = new THREE.TextureLoader();
texLoader.load('assets/her_floral.png?v=9', (tex) => {
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = renderer.capabilities.getMaxAnisotropy ? renderer.capabilities.getMaxAnisotropy() : 4;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  portraitMat.uniforms.uMap.value = tex;
  portraitMat.uniforms.uHasMap.value = 1;
});

// Layer B: 24,000 living 3D blossoms, rose petals, sparkles & miniature butterflies!
let petalMat = null;
const atlasTex = createPetalAtlasTexture(512);

async function loadPetalParticles() {
  const res = await fetch('data/petals.bin?v=9');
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

    const ht = rand() * Math.PI * 2;
    const hr = Math.pow(rand(), 0.56) * 0.96;
    const [hx, hy] = heartPoint(ht, 0.42 * hr);
    pStart[i * 3] = hx;
    pStart[i * 3 + 1] = -12.0 + rand() * 0.85;
    pStart[i * 3 + 2] = -hy;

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
      uTouchOrigin: {
        value: [
          new THREE.Vector2(99, 99),
          new THREE.Vector2(99, 99),
          new THREE.Vector2(99, 99),
        ],
      },
      uTouchTime: { value: [99, 99, 99] },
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
      uniform vec2 uTouchOrigin[3];
      uniform float uTouchTime[3];

      varying vec3 vColor;
      varying float vAlpha;
      varying float vAngle;
      varying float vKind;
      varying float vSparkle;
      varying float vFlap;

      float easeInOutCubic(float t) {
        float k = -2.0 * t + 2.0;
        return t < 0.5 ? 4.0 * t * t * t : 1.0 - (k * k * k) / 2.0;
      }

      // Startled butterfly swarm envelope: quick scatter -> airy hover -> staggered landing back!
      float swarmEnvelope(float t, float returnJitter) {
        float endT = 2.75 + returnJitter;
        if (t < 0.0 || t >= endT) return 0.0;
        if (t < 0.42) {
          float k = 1.0 - t / 0.42;
          return 1.0 - k * k * k;
        }
        float holdEnd = 1.15 + returnJitter * 0.4;
        if (t < holdEnd) return 1.0;
        float r = clamp((t - holdEnd) / max(0.6, endT - holdEnd), 0.0, 1.0);
        float m = -2.0 * r + 2.0;
        return 1.0 - (r < 0.5 ? 4.0 * r * r * r : 1.0 - (m * m * m) / 2.0);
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
        if (aLayer > 1.5) {
          pos.x += floatMask * sin(uTime * 0.48 + aSeed * 18.0) * 0.14;
          pos.y += floatMask * cos(uTime * 0.58 + aSeed * 21.0) * 0.14;
        }

        // CHAIN-REACTION BUTTERFLY HORDE SCATTER!
        // Inner particles right where you touch startle FIRST; the wave ripples outward across
        // everything around it like startling a resting horde of butterflies, hovering briefly,
        // then fluttering organically back together into her portrait!
        float totalScatter = 0.0;
        vec3 scatterOffset = vec3(0.0);
        float rJitter = fract(aSeed * 7.7) * 0.42;
        for (int i = 0; i < 3; i++) {
          float tt = uTouchTime[i];
          if (tt < 4.0) {
            vec2 fromTouch = position.xy - uTouchOrigin[i];
            float rd = length(fromTouch);
            float patchAng = atan(fromTouch.y, fromTouch.x);
            float wobble = 0.30 * sin(patchAng * 5.0 + tt * 1.8) + 0.20 * cos(patchAng * 9.0 - tt * 1.3);
            // Chain-reaction startle delay moving outward from exact touch point
            float localT = tt - max(0.0, rd + wobble) * 0.14;
            float env = swarmEnvelope(localT, rJitter);
            // Wide reach: touching the middle of her face scatters ALL of her face & surrounding hair!
            float reach = 1.0 - smoothstep(1.9, 5.1, rd + wobble * 0.6);
            float sEnv = env * reach;
            if (sEnv > 0.001) {
              vec2 outDir = rd > 0.04 ? normalize(fromTouch) : vec2(cos(aSeed * 6.283), sin(aSeed * 6.283));
              // Playful wild butterfly scatter curves + gentle fluttering hover
              float sAng = (aSeed - 0.5) * 2.15 + sin(tt * 2.8 + aSeed * 14.0) * 0.42;
              float sc = cos(sAng);
              float ss = sin(sAng);
              vec2 swirlDir = vec2(outDir.x * sc - outDir.y * ss, outDir.x * ss + outDir.y * sc);
              // Inner startled butterflies fly farthest & fastest outward!
              float radialPush = mix(2.2, 5.6, 1.0 - clamp(rd / 5.0, 0.0, 1.0));
              float dist = sEnv * radialPush * (0.65 + fract(aSeed * 7.3) * 0.85);
              scatterOffset.xy += swirlDir * dist;
              scatterOffset.x += sin(uTime * (4.6 + aSeed * 5.5) + aSeed * 19.0) * 0.28 * sEnv;
              scatterOffset.y += cos(uTime * (4.1 + aSeed * 6.2) + aSeed * 23.0) * 0.30 * sEnv + 0.36 * sEnv;
              scatterOffset.z += sEnv * (1.2 + fract(aSeed * 11.7) * 2.8);
              totalScatter = max(totalScatter, sEnv);
            }
          }
        }
        pos += scatterOffset;

        // Delicate face-layer flowers stay softly woven across her face at rest
        // and bloom to 100% vivid fullness the instant they take flight!
        float faceSettle = (aLayer > 0.5 && aLayer < 1.5)
          ? mix(mix(1.0, 0.34, smoothstep(0.60, 0.96, p)), 1.0, smoothstep(0.0, 0.14, totalScatter))
          : 1.0;

        // Morph ~68% of startled airborne particles into live flapping butterfly silhouettes!
        float chosenKind = (totalScatter > 0.08 && fract(aSeed * 17.3) < 0.68) ? 3.0 : aKind;
        float isBfly = step(2.5, chosenKind);
        vFlap = mix(1.0, 0.30 + 0.70 * abs(sin(uTime * (13.0 + aSeed * 11.0) + aSeed * 25.0)), isBfly * smoothstep(0.04, 0.25, totalScatter));

        vSparkle = 0.92 + 0.16 * sin(uTime * (2.0 + aSeed * 4.5) + aSeed * 36.0) + totalScatter * 0.30;
        vColor = aColor * (0.94 + totalScatter * 0.26);
        vAlpha = aAlpha * faceSettle;
        vKind = chosenKind;
        vAngle = aRot + uTime * (isBfly > 0.5 ? sin(uTime * 2.6 + aSeed * 10.0) * 0.6 : (0.14 - 0.28 * fract(aSeed * 3.7))) + totalScatter * 2.8 * (aSeed - 0.5);

        vec4 mv = modelViewMatrix * vec4(pos, 1.0);
        float sizeBoost = 1.0 + totalScatter * (isBfly > 0.5 ? 1.48 : 0.55);
        float worldSize = aSize * (1.28 - 0.12 * floatMask + swirl * 0.45) * sizeBoost;
        gl_PointSize = clamp(worldSize * 620.0 * uPixelRatio / max(1.2, -mv.z), 2.0, 40.0);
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
      varying float vFlap;

      void main() {
        vec2 uv = gl_PointCoord - 0.5;
        float c = cos(vAngle);
        float s = sin(vAngle);
        uv = vec2(uv.x * c - uv.y * s, uv.x * s + uv.y * c);
        uv.x /= max(0.26, vFlap);
        uv += 0.5;
        if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) discard;

        float k = floor(vKind + 0.5);
        vec2 offset = vec2(0.0, 0.5);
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

// ---------- CONTINUOUS ZERO-PAUSE CAMERA SPLINES ----------
function buildCameraCurves() {
  const aspect = window.innerWidth / window.innerHeight;
  const finalZ = aspect < 0.85 ? 11.4 : aspect < 1.15 ? 9.8 : 8.75;

  const posCurve = new THREE.CatmullRomCurve3(
    [
      new THREE.Vector3(0.0, 24.8, 9.2),     // 0.00: aerial heart garden
      new THREE.Vector3(3.8, 13.8, 8.2),     // 0.14: sweeping spiral descent
      new THREE.Vector3(1.55, 2.55, 4.75),   // 0.30: entering moonlit daisy field
      new THREE.Vector3(-0.45, 1.65, 2.05),  // 0.46: intimate golden-amber rose glide
      new THREE.Vector3(-0.85, 4.4, 2.3),    // 0.60: rising into butterflies
      new THREE.Vector3(-0.2, 9.8, 8.2),     // 0.74: moonlit butterfly vortex
      new THREE.Vector3(0.0, 11.95, 9.8),    // 0.87: approaching portrait seamlessly
      new THREE.Vector3(0.0, 11.88, finalZ), // 1.00: serene floating portrait frame
    ],
    false,
    'centripetal',
    0.45
  );

  const lookCurve = new THREE.CatmullRomCurve3(
    [
      new THREE.Vector3(0.0, 0.0, 1.4),
      new THREE.Vector3(0.1, 0.25, 0.3),
      new THREE.Vector3(-0.2, 0.55, -0.8),
      new THREE.Vector3(-0.15, 0.95, -1.6),
      new THREE.Vector3(0.0, 8.6, -6.5),
      new THREE.Vector3(0.0, 14.8, -14.0),
      new THREE.Vector3(0.0, 12.1, -1.0),
      new THREE.Vector3(0.0, 11.78, 0.0),
    ],
    false,
    'centripetal',
    0.45
  );

  return { posCurve, lookCurve };
}

let { posCurve: camPosCurve, lookCurve: camLookCurve } = buildCameraCurves();
const camPos = new THREE.Vector3();
const camLook = new THREE.Vector3();

// ---------- PLAYBACK, CHAPTER & INTERACTION STATE ----------
let sceneTime = 0;
let autoPlay = true; // Plays ONCE on initial open, then stops peacefully at Her!
let glideTarget = null; // Smooth camera scrub when clicking a chapter tab
let scatterElapsed = 99;
let hasInteractedGarden = false;
let hasInteractedHer = false;

const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
const drag = { active: false, lastX: 0, lastY: 0, yaw: 0, pitch: 0, tyaw: 0, tpitch: 0, moved: 0, zoom: 1.0, tzoom: 1.0 };
let pinchDist = null;
const raycaster = new THREE.Raycaster();
const gardenPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.35);
const portraitPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
const skyPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -2);
const hitPt = new THREE.Vector3();
const ndc = new THREE.Vector2();

function currentStageName(t) {
  if (t < 3.6) return 'garden';
  if (t < 6.8) return 'blooms';
  if (t < 10.6) return 'sky';
  return 'her';
}

function syncPlayIcon() {
  btnPlay.setAttribute('aria-pressed', String(autoPlay));
  iconPause.classList.toggle('hidden', !autoPlay);
  iconPlay.classList.toggle('hidden', autoPlay);
}

function updateHint(stage) {
  const show = !autoPlay;
  const suppressed =
    (stage === 'her' && hasInteractedHer) ||
    ((stage === 'garden' || stage === 'blooms') && hasInteractedGarden);
  if (show && !suppressed) {
    hintEl.textContent = STAGE_HINTS[stage] || '';
    hintEl.classList.add('visible');
    hintEl.classList.toggle('raised', stage === 'her');
  } else {
    hintEl.classList.remove('visible');
  }
}

function goToStage(stage) {
  autoPlay = false; // User chose a section — stop autoplay so they can play freely!
  glideTarget = CHAPTER_TIMES[stage];
  drag.tyaw = 0;
  drag.tpitch = 0;
  drag.tzoom = 1.0;
  if (stage === 'garden' || stage === 'blooms') hasInteractedGarden = false;
  if (stage === 'her') hasInteractedHer = false;
  syncPlayIcon();
  wakeUI();
}

function wakeUI() {
  controlsEl.classList.add('active-ui');
}

// Pointer move: hover breeze over flowers + gentle swirl on butterflies + portrait parallax
window.addEventListener('pointermove', (e) => {
  pointer.tx = (e.clientX / window.innerWidth) * 2 - 1;
  pointer.ty = -(e.clientY / window.innerHeight) * 2 + 1;

  if (drag.active && sceneTime < 10.6) {
    const dx = e.clientX - drag.lastX;
    const dy = e.clientY - drag.lastY;
    drag.moved += Math.hypot(dx, dy);
    drag.tyaw = Math.max(-0.9, Math.min(0.9, drag.tyaw - dx * 0.0045));
    drag.tpitch = Math.max(-0.35, Math.min(0.45, drag.tpitch + dy * 0.003));
    drag.lastX = e.clientX;
    drag.lastY = e.clientY;
  }

  ndc.set(pointer.tx, pointer.ty);
  raycaster.setFromCamera(ndc, camera);

  // Interactive flower hover breeze in Garden & Blooms!
  if (gardenGroup.visible && sceneTime < 8.5) {
    if (raycaster.ray.intersectPlane(gardenPlane, hitPt)) {
      flowerShared.uCursor.value.set(hitPt.x, hitPt.z);
      flowerShared.uCursorActive.value = Math.min(1, flowerShared.uCursorActive.value + 0.35);
      // Gently nudge butterflies right near the cursor!
      for (let i = 0; i < butterflies.length; i++) {
        const b = butterflies[i];
        const dx = b.root.position.x - hitPt.x;
        const dz = b.root.position.z - hitPt.z;
        const d2 = dx * dx + dz * dz;
        if (d2 < 3.6 && d2 > 0.01) {
          const push = (1 - d2 / 3.6) * 0.16;
          b.ox += (dx / Math.sqrt(d2)) * push;
          b.oy += 0.12 * push;
          b.oz += (dz / Math.sqrt(d2)) * push;
        }
      }
    }
  } else {
    flowerShared.uCursorActive.value *= 0.85;
  }

  // Interactive butterfly swirl in Sky & Her!
  if (sceneTime >= 6.8) {
    skyPlane.constant = -(sceneTime >= 11.0 ? 0 : -2);
    if (raycaster.ray.intersectPlane(skyPlane, hitPt)) {
      for (let i = 0; i < butterflies.length; i++) {
        const b = butterflies[i];
        if (!b.root.visible) continue;
        const dx = b.root.position.x - hitPt.x;
        const dy = b.root.position.y - hitPt.y;
        const d2 = dx * dx + dy * dy;
        if (d2 < 4.5 && d2 > 0.01) {
          const d = Math.sqrt(d2);
          const f = (1 - d2 / 4.5) * 0.22;
          b.ox += (dx / d) * f;
          b.oy += (dy / d) * f;
        }
      }
    }
  }
});

canvas.addEventListener('pointerdown', (e) => {
  drag.active = true;
  drag.moved = 0;
  drag.lastX = e.clientX;
  drag.lastY = e.clientY;
});

// Smooth mouse-wheel / trackpad zoom (lets you dive right into the moonlit heart garden!)
canvas.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault();
    const minZ = sceneTime < 8.5 ? 0.14 : 0.62;
    const maxZ = sceneTime < 8.5 ? 1.48 : 1.35;
    drag.tzoom = Math.max(minZ, Math.min(maxZ, drag.tzoom * Math.exp(e.deltaY * 0.0011)));
  },
  { passive: false }
);

// Two-finger pinch zoom for touchscreens / phones
canvas.addEventListener(
  'touchstart',
  (e) => {
    if (e.touches.length === 2) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      pinchDist = Math.hypot(dx, dy);
    }
  },
  { passive: true }
);
canvas.addEventListener(
  'touchmove',
  (e) => {
    if (e.touches.length === 2 && pinchDist !== null) {
      e.preventDefault();
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const d = Math.hypot(dx, dy);
      const minZ = sceneTime < 8.5 ? 0.14 : 0.62;
      const maxZ = sceneTime < 8.5 ? 1.48 : 1.35;
      drag.tzoom = Math.max(minZ, Math.min(maxZ, drag.tzoom * (pinchDist / Math.max(10, d))));
      pinchDist = d;
    }
  },
  { passive: false }
);
canvas.addEventListener(
  'touchend',
  () => {
    pinchDist = null;
  },
  { passive: true }
);

window.addEventListener('pointerup', (e) => {
  const wasTap = drag.active && drag.moved < 8;
  drag.active = false;
  if (!wasTap) return;

  ndc.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);

  // 1. Tap in GARDEN / BLOOMS -> flower ripple wave + golden pollen burst + butterflies scatter up!
  if (sceneTime < 8.5 && gardenGroup.visible) {
    if (raycaster.ray.intersectPlane(gardenPlane, hitPt)) {
      hasInteractedGarden = true;
      flowerShared.uRippleOrigin.value.set(hitPt.x, hitPt.z);
      flowerShared.uRippleTime.value = 0;
      spawnSparkleBurst(hitPt.x, Math.max(0.25, hitPt.y), hitPt.z, 54, 1.9);
      for (let i = 0; i < butterflies.length; i++) {
        const b = butterflies[i];
        const dx = b.root.position.x - hitPt.x;
        const dz = b.root.position.z - hitPt.z;
        const d = Math.hypot(dx, dz);
        if (d < 5.5) {
          const push = (1 - d / 5.5) * 2.2;
          b.ox += (dx / Math.max(0.2, d)) * push;
          b.oy += 1.4 + Math.random() * 1.1;
          b.oz += (dz / Math.max(0.2, d)) * push;
        }
      }
      if (audio.isPlaying) {
        const notes = [659.25, 783.99, 987.77, 1174.66];
        audio.playChime(notes[Math.floor(Math.random() * notes.length)], 1.9, 0.055);
      }
    }
    return;
  }

  // 2. Tap ANY spot on HER -> ONLY that touched patch scatters outward like butterflies & flowers,
  //    hovers apart briefly, and flutters gracefully back together! (Up to 4 simultaneous spots!)
  if (sceneTime >= 11.0) {
    if (raycaster.ray.intersectPlane(portraitPlane, hitPt)) {
      hasInteractedHer = true;
      const rx = hitPt.x - portraitGroup.position.x;
      const ry = hitPt.y - portraitGroup.position.y;
      scatterElapsed = 0;
      registerPortraitTouch(rx, ry, hitPt.x, hitPt.y);
      // Startle surrounding outer butterflies outward too!
      for (let i = 0; i < butterflies.length; i++) {
        const b = butterflies[i];
        if (!b.root.visible) continue;
        const dx = b.root.position.x - hitPt.x;
        const dy = b.root.position.y - hitPt.y;
        const d = Math.hypot(dx, dy);
        if (d < 8.5) {
          const f = (1 - d / 8.5) * 3.1;
          b.ox += (dx / Math.max(0.25, d)) * f;
          b.oy += (dy / Math.max(0.25, d)) * f * 0.85 + 0.45;
          b.oz += 0.85 * f;
        }
      }
      if (audio.isPlaying) {
        const notes = [659.25, 783.99, 987.77, 1046.5];
        audio.playChime(notes[Math.floor(Math.random() * notes.length)], 2.1, 0.048);
      }
    }
  }
});

// UI controls wiring
btnPlay.addEventListener('click', (e) => {
  e.stopPropagation();
  glideTarget = null;
  if (sceneTime >= DURATION - 0.15) {
    sceneTime = 0;
    autoPlay = true;
  } else {
    autoPlay = !autoPlay;
  }
  syncPlayIcon();
});

btnReplay.addEventListener('click', (e) => {
  e.stopPropagation();
  glideTarget = null;
  sceneTime = 0;
  autoPlay = true;
  scatterElapsed = 99;
  drag.tyaw = 0;
  drag.tpitch = 0;
  drag.tzoom = 1.0;
  dedicationEl.classList.remove('visible');
  syncPlayIcon();
});

chapterBtns.forEach((btn) => {
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    goToStage(btn.dataset.stage || 'garden');
  });
});

btnSound.addEventListener('click', (e) => {
  e.stopPropagation();
  const playing = audio.toggle();
  btnSound.setAttribute('aria-pressed', String(playing));
  iconMuted.classList.toggle('hidden', playing);
  iconPlaying.classList.toggle('hidden', !playing);
});

window.addEventListener('resize', () => {
  const w = window.innerWidth;
  const h = window.innerHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
  if (composer) composer.setSize(w, h);
  if (bloomPass) bloomPass.resolution.set(w, h);
  if (petalMat) petalMat.uniforms.uPixelRatio.value = Math.min(window.devicePixelRatio || 1, 2);
  ({ posCurve: camPosCurve, lookCurve: camLookCurve } = buildCameraCurves());
});

// ---------- UPDATE CAMERA (ONE CONTINUOUS SPLINE — ZERO PAUSES!) ----------
function updateCamera(t, elapsed) {
  const u = glideProgress(t);
  camPosCurve.getPoint(u, camPos);
  camLookCurve.getPoint(u, camLook);

  // Subtle living breathing drift once landed on Angelina's portrait
  const settled = smooth(13.8, 15.6, t);
  camPos.x += Math.sin(elapsed * 0.35) * 0.16 * settled;
  camPos.y += Math.cos(elapsed * 0.42) * 0.10 * settled;

  // Interactive mouse parallax across the whole experience
  const par = 0.45 + 0.55 * smooth(8.5, 13.0, t);
  camPos.x += pointer.x * par;
  camPos.y += pointer.y * (0.28 + 0.25 * par);

  // Smooth drag orbit & zoom (works in Garden/Blooms for close-up macro viewing, plus gentle zoom on Her!)
  const off = camPos.clone().sub(camLook);
  if (Math.abs(drag.yaw) > 0.001 || Math.abs(drag.pitch) > 0.001) {
    const rotY = new THREE.Matrix4().makeRotationY(drag.yaw * (1 - settled));
    off.applyMatrix4(rotY);
    off.y += drag.pitch * 4.5 * (1 - settled);
  }
  off.multiplyScalar(drag.zoom);
  if (sceneTime < 8.5) {
    const minY = 0.85 - camLook.y;
    if (off.y < minY) off.y = minY;
  }
  camPos.copy(camLook).add(off);

  camera.position.copy(camPos);
  camera.lookAt(camLook);
}

// ---------- ANIMATE FRAME ----------
function updateScene(t, elapsed, dt) {
  skyMat.uniforms.uTime.value = elapsed;
  starMat.uniforms.uTime.value = elapsed;
  pollenMat.uniforms.uTime.value = elapsed;
  flowerShared.uTime.value = elapsed;
  flowerShared.uRippleTime.value += dt;
  mistMat.uniforms.uTime.value = elapsed;

  // Update interactive click sparkle burst particles
  let anyAlive = false;
  for (let i = 0; i < BURST_MAX; i++) {
    if (burstLife[i] > 0) {
      anyAlive = true;
      burstPos[i * 3] += burstVel[i * 3] * dt;
      burstPos[i * 3 + 1] += burstVel[i * 3 + 1] * dt;
      burstPos[i * 3 + 2] += burstVel[i * 3 + 2] * dt;
      burstVel[i * 3] *= 0.96;
      burstVel[i * 3 + 1] *= 0.95;
      burstVel[i * 3 + 2] *= 0.96;
      burstLife[i] = Math.max(0, burstLife[i] - dt * 0.78);
    }
  }
  if (anyAlive) {
    burstGeo.attributes.position.needsUpdate = true;
    burstGeo.attributes.aLife.needsUpdate = true;
  }

  // Smooth garden fade as camera rises seamlessly into the moonlit butterfly vortex
  const gardenFade = 1.0 - smooth(6.8, 10.6, t);
  gardenGroup.visible = gardenFade > 0.01;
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
    flowerShared.uOpacity.value = gardenFade;
    bedMat.opacity = 0.92 * gardenFade;
    mistMat.uniforms.uOpacity.value = gardenFade;
    pollenMat.uniforms.uOpacity.value = 0.92 * gardenFade;
    gardenGroup.rotation.y = Math.sin(elapsed * 0.14) * 0.022;
  }

  // Moon rises softly behind the butterfly vortex, fades out before portrait arrives
  const moonShow = smooth(4.8, 6.8, t) * (1.0 - smooth(9.2, 11.4, t));
  moonMat.opacity = moonShow * 0.74;
  moon.visible = moonMat.opacity > 0.01;
  moon.position.y = lerp(22.5, 19.5, smooth(5.5, 9.2, t));

  // Update localized portrait patch-butterflies!
  updatePatchButterflies(elapsed, dt);

  // Subtle ambient glow reactivity when any patch is scattering
  const anyActiveTouch = touchTimes.some((tt) => tt < WAVE_DURATION);
  const sAmt = anyActiveTouch ? 0.14 : 0.0;

  // Butterflies (with interactive cursor nudge + joyful scatter burst!)
  const vortexT = smooth(5.5, 8.8, t);
  const portraitT = smooth(9.0, 13.0, t);

  for (let i = 0; i < butterflies.length; i++) {
    const b = butterflies[i];
    // Smooth spring decay on cursor nudge offsets
    b.ox *= Math.pow(0.08, dt);
    b.oy *= Math.pow(0.08, dt);
    b.oz *= Math.pow(0.08, dt);

    const speedBoost = 1 + sAmt * 0.85;
    const flap = Math.sin(elapsed * b.flapSpeed * speedBoost + b.flapPhase) * 1.08 + 0.12;
    b.rw.rotation.y = flap;
    b.lw.rotation.y = -flap;

    const gx = b.gx + Math.sin(elapsed * 0.85 + b.flapPhase) * 0.65;
    const gy = b.gy + Math.sin(elapsed * 1.25 + b.flapPhase * 1.7) * 0.45;
    const gz = b.gz + Math.cos(elapsed * 0.78 + b.flapPhase) * 0.65;

    const va = b.vAngle0 + (elapsed * 1.05 + vortexT * 3.8);
    const vr = b.vRad * (1.0 - 0.35 * vortexT);
    const vx = Math.cos(va) * vr;
    const vy = b.vHeight + vortexT * 4.5 + Math.sin(elapsed + b.flapPhase) * 0.4;
    const vz = Math.sin(va) * vr - 2.0;

    const pa = b.pAng + elapsed * b.pSpeed * 0.5;
    const px = b.sideSign * (3.65 + (Math.sin(pa) * 0.5 + 0.5) * 2.55);
    const py = 12.2 + b.py + Math.sin(elapsed * 0.7 + b.flapPhase) * 0.48;
    const pz = b.pz + Math.cos(pa) * 0.55;

    let x = lerp(lerp(gx, vx, vortexT), px, portraitT) + b.ox;
    let y = lerp(lerp(gy, vy, vortexT), py, portraitT) + b.oy;
    let z = lerp(lerp(gz, vz, vortexT), pz, portraitT) + b.oz;

    b.root.position.set(x, y, z);

    const aheadX = -Math.sin(va) * 0.5;
    const aheadZ = Math.cos(va) * 0.5;
    b.root.rotation.set(
      0.32 + Math.sin(elapsed * 1.1 + b.flapPhase) * 0.14 + sAmt * 0.45,
      Math.atan2(aheadX, aheadZ) + sAmt * (b.sideSign * 1.1),
      Math.sin(elapsed * 2.0 + b.flapPhase) * 0.22
    );

    const s = portraitT > 0.15 && i >= 38
      ? lerp(b.baseScale, b.baseScale * 0.28, portraitT)
      : b.baseScale * lerp(1.0, 0.80, portraitT);
    b.root.scale.setScalar(s);
    b.root.visible = !(portraitT > 0.65 && i >= 56);
  }

  // Portrait assembly morph overlapping smoothly with butterfly vortex (NO pause!)
  const assemble = smooth(7.0, 12.6, t);
  const pOpacity = smooth(6.6, 8.2, t);
  if (petalMat) {
    petalMat.uniforms.uTime.value = elapsed;
    petalMat.uniforms.uAssemble.value = assemble;
    petalMat.uniforms.uOpacity.value = pOpacity;
  }
  portraitMat.uniforms.uTime.value = elapsed;
  portraitMat.uniforms.uReveal.value = smooth(8.6, 12.4, t);
  portraitMat.uniforms.uOpacity.value = smooth(8.5, 10.6, t);

  if (bloomPass) {
    bloomPass.strength = lerp(0.32, 0.16, smooth(9.6, 13.0, t)) + sAmt * 0.10;
  }

  auraMat.opacity = smooth(9.0, 12.8, t) * (0.40 + 0.08 * Math.sin(elapsed * 0.8)) * (1 - sAmt * 0.35);

  portraitGroup.rotation.y = pointer.x * 0.095;
  portraitGroup.rotation.x = -pointer.y * 0.055;

  if (t >= 12.8) dedicationEl.classList.add('visible');
  else dedicationEl.classList.remove('visible');

  // Progress bar & active chapter pill
  progressFill.style.width = `${clamp01(t / DURATION) * 100}%`;
  const stage = currentStageName(t);
  chapterBtns.forEach((btn) => btn.classList.toggle('active', btn.dataset.stage === stage));
  updateHint(stage);

  updateCamera(t, elapsed);
}

// ---------- LOOP ----------
const clock = new THREE.Clock();
let totalElapsed = 0;

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  totalElapsed += dt;

  // Smooth pointer & drag damping
  pointer.x += (pointer.tx - pointer.x) * Math.min(1, dt * 4.8);
  pointer.y += (pointer.ty - pointer.y) * Math.min(1, dt * 4.8);
  drag.yaw += (drag.tyaw - drag.yaw) * Math.min(1, dt * 5.0);
  drag.pitch += (drag.tpitch - drag.pitch) * Math.min(1, dt * 5.0);
  drag.zoom += (drag.tzoom - drag.zoom) * Math.min(1, dt * 6.5);

  // Smooth chapter glide OR one-time autoplay (never loops or continues uninvited!)
  if (glideTarget !== null) {
    const diff = glideTarget - sceneTime;
    if (Math.abs(diff) < 0.03) {
      sceneTime = glideTarget;
      glideTarget = null;
    } else {
      sceneTime += diff * Math.min(1, dt * 4.2);
    }
  } else if (autoPlay) {
    sceneTime += dt;
    if (sceneTime >= DURATION) {
      sceneTime = DURATION;
      autoPlay = false; // Stop peacefully in interactive mode!
      syncPlayIcon();
    }
  }

  scatterElapsed += dt;
  for (let i = 0; i < MAX_TOUCHES; i++) {
    if (touchTimes[i] < 10) {
      touchTimes[i] += dt;
      portraitMat.uniforms.uTouchTime.value[i] = touchTimes[i];
      if (petalMat) petalMat.uniforms.uTouchTime.value[i] = touchTimes[i];
    }
  }

  updateScene(sceneTime, totalElapsed, dt);

  if (composer) composer.render();
  else renderer.render(scene, camera);
}

// Initial render + fade out loader
syncPlayIcon();
updateScene(0, 0, 0.016);
window.setTimeout(() => loaderEl.classList.add('fade-out'), 320);

// Clean inspection hook
window.__ANGELINA__ = {
  setTime(t) {
    glideTarget = null;
    autoPlay = false;
    sceneTime = Math.max(0, Math.min(DURATION, t));
    syncPlayIcon();
    updateScene(sceneTime, totalElapsed, 0.016);
    if (composer) composer.render();
    else renderer.render(scene, camera);
  },
  scatter(x = 0, y = 0) {
    scatterElapsed = 0;
    registerPortraitTouch(x, y, portraitGroup.position.x + x, portraitGroup.position.y + y);
  },
  setZoom(z = 1.0) {
    drag.zoom = z;
    drag.tzoom = z;
  },
  getState() {
    return { sceneTime, autoPlay, scatterElapsed };
  },
};

animate();
