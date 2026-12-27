import * as THREE from 'three';

function makeCanvas(size = 256) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  return [c, c.getContext('2d')];
}

function finalize(canvas, repeat = false) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  if (repeat) {
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  }
  return tex;
}

/**
 * 1. White glowing daisy with layered fine ray petals & warm golden core
 */
export function createDaisyTexture(size = 256, tint = '#ffffff', coreColor = '#ffcb3d') {
  const [c, ctx] = makeCanvas(size);
  const cx = size / 2;
  const cy = size / 2;
  const r = size * 0.44;

  // Soft outer glow halo
  const halo = ctx.createRadialGradient(cx, cy, r * 0.1, cx, cy, r * 1.12);
  halo.addColorStop(0, 'rgba(255,245,220,0.42)');
  halo.addColorStop(0.55, 'rgba(255,220,245,0.12)');
  halo.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, size, size);

  const petals = 18;
  for (let layer = 0; layer < 2; layer++) {
    const count = petals;
    const angleOffset = layer * (Math.PI / count);
    const scale = layer === 0 ? 1.0 : 0.88;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + angleOffset;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(a);
      const grad = ctx.createLinearGradient(0, 0, r * scale, 0);
      grad.addColorStop(0, 'rgba(255,235,195,0.92)');
      grad.addColorStop(0.35, tint);
      grad.addColorStop(0.92, tint);
      grad.addColorStop(1, 'rgba(255,255,255,0.08)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(r * 0.56 * scale, 0, r * 0.42 * scale, r * 0.105 * (layer === 0 ? 1 : 0.85), 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  // Golden textured center
  const cg = ctx.createRadialGradient(cx - r * 0.05, cy - r * 0.05, r * 0.02, cx, cy, r * 0.25);
  cg.addColorStop(0, '#fff7be');
  cg.addColorStop(0.45, coreColor);
  cg.addColorStop(0.88, '#c86a12');
  cg.addColorStop(1, 'rgba(120,40,0,0)');
  ctx.fillStyle = cg;
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.24, 0, Math.PI * 2);
  ctx.fill();

  return finalize(c);
}

/**
 * 2. Lush layered rose / peony blossom (for hero golden rose & heart carpet!)
 */
export function createRoseTexture(size = 256, inner = '#fff5cf', mid = '#ffbe4a', outer = '#e06418') {
  const [c, ctx] = makeCanvas(size);
  const cx = size / 2;
  const cy = size / 2;
  const r = size * 0.45;

  const halo = ctx.createRadialGradient(cx, cy, r * 0.05, cx, cy, r * 1.15);
  halo.addColorStop(0, inner);
  halo.addColorStop(0.4, outer + '44');
  halo.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, size, size);

  const rings = [
    { n: 7, rad: 0.58, rx: 0.40, ry: 0.31, col: outer, alpha: 0.92 },
    { n: 6, rad: 0.44, rx: 0.34, ry: 0.26, col: mid, alpha: 0.94 },
    { n: 5, rad: 0.28, rx: 0.26, ry: 0.21, col: mid, alpha: 0.96 },
    { n: 5, rad: 0.14, rx: 0.18, ry: 0.14, col: inner, alpha: 1.0 },
  ];

  rings.forEach((ring, ri) => {
    for (let i = 0; i < ring.n; i++) {
      const a = (i / ring.n) * Math.PI * 2 + ri * 0.63;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(a);
      const grad = ctx.createRadialGradient(
        r * ring.rad * 0.65, 0, r * 0.03,
        r * ring.rad, 0, r * ring.rx
      );
      grad.addColorStop(0, inner);
      grad.addColorStop(0.55, ring.col);
      grad.addColorStop(1, outer);
      ctx.globalAlpha = ring.alpha;
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(r * ring.rad * 0.85, 0, r * ring.rx, r * ring.ry, 0.25, 0, Math.PI * 2);
      ctx.fill();

      // Delicate glowing petal rim
      ctx.strokeStyle = 'rgba(255,250,235,0.45)';
      ctx.lineWidth = size * 0.008;
      ctx.stroke();
      ctx.restore();
    }
  });

  ctx.globalAlpha = 1;
  const centerGlow = ctx.createRadialGradient(cx, cy, 0, cx, cy, r * 0.18);
  centerGlow.addColorStop(0, 'rgba(255,255,240,0.95)');
  centerGlow.addColorStop(1, 'rgba(255,210,120,0)');
  ctx.fillStyle = centerGlow;
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.18, 0, Math.PI * 2);
  ctx.fill();

  return finalize(c);
}

/**
 * 3. Glowing rounded cosmos / hibiscus / anemone blossom
 */
export function createBlossomTexture(size = 256, petalCount = 7, cInner = '#ffd5f0', cOuter = '#ff3898', core = '#ffdc58') {
  const [c, ctx] = makeCanvas(size);
  const cx = size / 2;
  const cy = size / 2;
  const r = size * 0.44;

  const halo = ctx.createRadialGradient(cx, cy, r * 0.08, cx, cy, r * 1.15);
  halo.addColorStop(0, cInner + '88');
  halo.addColorStop(0.55, cOuter + '26');
  halo.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < petalCount; i++) {
    const a = (i / petalCount) * Math.PI * 2;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(a);
    const grad = ctx.createRadialGradient(r * 0.16, 0, r * 0.02, r * 0.56, 0, r * 0.45);
    grad.addColorStop(0, cInner);
    grad.addColorStop(0.52, cOuter);
    grad.addColorStop(1, cOuter + '15');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(r * 0.25, -r * 0.36, r * 0.85, -r * 0.38, r * 0.96, 0);
    ctx.bezierCurveTo(r * 0.85, r * 0.38, r * 0.25, r * 0.36, 0, 0);
    ctx.fill();
    ctx.restore();
  }

  const cg = ctx.createRadialGradient(cx, cy, 0, cx, cy, r * 0.2);
  cg.addColorStop(0, '#fffce0');
  cg.addColorStop(0.5, core);
  cg.addColorStop(1, 'rgba(255,100,0,0)');
  ctx.fillStyle = cg;
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.2, 0, Math.PI * 2);
  ctx.fill();

  return finalize(c);
}

/**
 * 4. Iridescent stained-glass neon butterfly wing texture (single wing pointing +X!)
 */
export function createButterflyWingTexture(palette, size = 256) {
  const [c, ctx] = makeCanvas(size);
  const w = size;
  const h = size;

  // Draw graceful upper forewing + lower hindwing anchored on left edge (x = 12, y = h*0.52)
  const ox = 10;
  const oy = h * 0.52;

  ctx.save();
  ctx.translate(ox, oy);

  const drawWingShape = (isUpper) => {
    ctx.beginPath();
    if (isUpper) {
      ctx.moveTo(0, -4);
      ctx.bezierCurveTo(w * 0.22, -h * 0.44, w * 0.82, -h * 0.52, w * 0.88, -h * 0.24);
      ctx.bezierCurveTo(w * 0.92, -h * 0.04, w * 0.62, h * 0.02, w * 0.14, -2);
    } else {
      ctx.moveTo(0, 4);
      ctx.bezierCurveTo(w * 0.26, h * 0.02, w * 0.68, h * 0.12, w * 0.64, h * 0.30);
      ctx.bezierCurveTo(w * 0.58, h * 0.44, w * 0.20, h * 0.42, w * 0.02, h * 0.08);
    }
    ctx.closePath();
  };

  [true, false].forEach((isUpper) => {
    drawWingShape(isUpper);
    const grad = ctx.createRadialGradient(w * 0.18, isUpper ? -h * 0.12 : h * 0.14, 6, w * 0.48, isUpper ? -h * 0.18 : h * 0.18, w * 0.68);
    grad.addColorStop(0, palette[0]);
    grad.addColorStop(0.38, palette[1]);
    grad.addColorStop(0.72, palette[2]);
    grad.addColorStop(1, palette[3]);
    ctx.fillStyle = grad;
    ctx.fill();

    // Iridescent glowing edge
    ctx.lineWidth = size * 0.024;
    ctx.strokeStyle = 'rgba(255, 250, 255, 0.78)';
    ctx.stroke();

    // Delicate glowing stained-glass veins clipped inside wing
    ctx.save();
    drawWingShape(isUpper);
    ctx.clip();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.42)';
    ctx.lineWidth = size * 0.011;
    const rays = isUpper ? [-0.36, -0.26, -0.17, -0.09] : [0.10, 0.20, 0.30];
    rays.forEach((ry) => {
      ctx.beginPath();
      ctx.moveTo(0, isUpper ? -2 : 2);
      ctx.quadraticCurveTo(w * 0.42, h * ry * 0.75, w * 0.88, h * ry * 1.15);
      ctx.stroke();
    });
    // Fairy dust sparkles on wing margins
    for (let i = 0; i < 22; i++) {
      const sx = (Math.sin(i * 19.7 + (isUpper ? 1 : 9)) * 0.5 + 0.5) * w * 0.78 + w * 0.08;
      const sy = (isUpper ? -1 : 1) * ((Math.cos(i * 11.3) * 0.5 + 0.5) * h * (isUpper ? 0.38 : 0.28) + 6);
      const sr = (i % 3 === 0 ? 4.2 : 2.3);
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.92)' : 'rgba(255,240,170,0.88)';
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  });

  ctx.restore();
  return finalize(c);
}

/**
 * 5. 2x2 High-Res Sprite Atlas for 24,000 living 3D particles:
 *    (0,0) top-left:    5-petal plump glowing garden blossom
 *    (1,0) top-right:   delicate silky rose petal
 *    (0,1) bottom-left: luminous 4-point floral sparkle
 *    (1,1) bottom-right: miniature glowing butterfly!
 */
export function createPetalAtlasTexture(size = 512) {
  const [c, ctx] = makeCanvas(size);
  const half = size / 2;
  const r = half * 0.42;

  // Note: Canvas Y=0 is TOP, WebGL UV v=1 is TOP (flipY=true default on CanvasTexture)
  // Cell (col=0, row=0) -> top-left -> 5-petal plump blossom
  {
    const cx = half * 0.5;
    const cy = half * 0.5;
    for (let k = 0; k < 5; k++) {
      const a = (k * Math.PI * 2) / 5 - Math.PI / 2;
      const px = cx + Math.cos(a) * r * 0.48;
      const py = cy + Math.sin(a) * r * 0.48;
      const g = ctx.createRadialGradient(px, py, r * 0.04, px, py, r * 0.48);
      g.addColorStop(0, 'rgba(255,255,255,1.0)');
      g.addColorStop(0.65, 'rgba(255,250,255,0.92)');
      g.addColorStop(1, 'rgba(255,240,252,0.0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(px, py, r * 0.48, 0, Math.PI * 2);
      ctx.fill();
    }
    const core = ctx.createRadialGradient(cx, cy, 0, cx, cy, r * 0.24);
    core.addColorStop(0, 'rgba(255,252,225,1.0)');
    core.addColorStop(1, 'rgba(255,240,200,0.0)');
    ctx.fillStyle = core;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.24, 0, Math.PI * 2);
    ctx.fill();
  }

  // Cell (col=1, row=0) -> top-right -> silky oval rose petal
  {
    const cx = half * 1.5;
    const cy = half * 0.5;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-0.35);
    const g = ctx.createRadialGradient(-r * 0.08, -r * 0.06, r * 0.04, 0, 0, r * 0.92);
    g.addColorStop(0, 'rgba(255,255,255,1.0)');
    g.addColorStop(0.58, 'rgba(255,250,255,0.92)');
    g.addColorStop(1, 'rgba(255,235,250,0.0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 0.85, r * 0.52, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Cell (col=0, row=1) -> bottom-left -> glowing 4-point star sparkle
  {
    const cx = half * 0.5;
    const cy = half * 1.5;
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r * 0.92);
    g.addColorStop(0, 'rgba(255,255,255,1.0)');
    g.addColorStop(0.28, 'rgba(255,246,255,0.85)');
    g.addColorStop(1, 'rgba(255,220,250,0.0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.55, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    ctx.beginPath();
    ctx.moveTo(cx, cy - r * 0.96);
    ctx.quadraticCurveTo(cx + r * 0.14, cy - r * 0.14, cx + r * 0.96, cy);
    ctx.quadraticCurveTo(cx + r * 0.14, cy + r * 0.14, cx, cy + r * 0.96);
    ctx.quadraticCurveTo(cx - r * 0.14, cy + r * 0.14, cx - r * 0.96, cy);
    ctx.quadraticCurveTo(cx - r * 0.14, cy - r * 0.14, cx, cy - r * 0.96);
    ctx.closePath();
    ctx.fill();
  }

  // Cell (col=1, row=1) -> bottom-right -> miniature glowing butterfly silhouette
  {
    const cx = half * 1.5;
    const cy = half * 1.5;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.fillStyle = 'rgba(255,255,255,0.96)';
    // Upper wings
    ctx.beginPath();
    ctx.ellipse(-r * 0.44, -r * 0.24, r * 0.48, r * 0.34, -0.45, 0, Math.PI * 2);
    ctx.ellipse(r * 0.44, -r * 0.24, r * 0.48, r * 0.34, 0.45, 0, Math.PI * 2);
    ctx.fill();
    // Lower wings
    ctx.fillStyle = 'rgba(255,246,255,0.88)';
    ctx.beginPath();
    ctx.ellipse(-r * 0.30, r * 0.28, r * 0.32, r * 0.28, 0.35, 0, Math.PI * 2);
    ctx.ellipse(r * 0.30, r * 0.28, r * 0.32, r * 0.28, -0.35, 0, Math.PI * 2);
    ctx.fill();
    // Body highlight
    ctx.fillStyle = 'rgba(255,255,235,1.0)';
    ctx.beginPath();
    ctx.ellipse(0, r * 0.02, r * 0.07, r * 0.34, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  return finalize(c);
}

/**
 * Legacy single petal sprite helper
 */
export function createPetalSpriteTexture(size = 128) {
  const [c, ctx] = makeCanvas(size);
  const cx = size / 2;
  const cy = size / 2;
  const r = size * 0.44;
  ctx.save();
  ctx.translate(cx, cy);
  const grad = ctx.createRadialGradient(-r * 0.08, -r * 0.1, r * 0.04, 0, 0, r * 0.96);
  grad.addColorStop(0, 'rgba(255,255,255,1.0)');
  grad.addColorStop(0.58, 'rgba(255,250,255,0.96)');
  grad.addColorStop(0.86, 'rgba(255,240,252,0.68)');
  grad.addColorStop(1, 'rgba(255,230,250,0.0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.ellipse(0, 0, r * 0.85, r * 0.56, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  return finalize(c);
}

/**
 * 6. Soft circular bokeh/star/pollen glow particle
 */
export function createGlowDotTexture(size = 64) {
  const [c, ctx] = makeCanvas(size);
  const cx = size / 2;
  const cy = size / 2;
  const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, cx);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.28, 'rgba(255,245,255,0.85)');
  grad.addColorStop(0.62, 'rgba(255,200,240,0.28)');
  grad.addColorStop(1, 'rgba(255,180,235,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  return finalize(c);
}

/**
 * 7. Dreamy glowing full moon texture with subtle pearlescent halo
 */
export function createMoonTexture(size = 512) {
  const [c, ctx] = makeCanvas(size);
  const cx = size / 2;
  const cy = size / 2;
  const r = size * 0.16;

  // Wide dreamy atmospheric glow
  const outer = ctx.createRadialGradient(cx, cy, r * 0.5, cx, cy, size * 0.49);
  outer.addColorStop(0, 'rgba(255,255,255,0.95)');
  outer.addColorStop(0.28, 'rgba(232,216,255,0.52)');
  outer.addColorStop(0.55, 'rgba(155,112,245,0.18)');
  outer.addColorStop(1, 'rgba(80,40,160,0)');
  ctx.fillStyle = outer;
  ctx.fillRect(0, 0, size, size);

  // Crisp luminous lunar disc
  const disc = ctx.createRadialGradient(cx - r * 0.2, cy - r * 0.2, r * 0.05, cx, cy, r);
  disc.addColorStop(0, '#ffffff');
  disc.addColorStop(0.72, '#f4eeff');
  disc.addColorStop(1, '#dfd2ff');
  ctx.fillStyle = disc;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();

  return finalize(c);
}

/**
 * 8. Soft floating ambient glow aura for the portrait backing
 */
export function createPortraitGlowTexture(size = 512) {
  const [c, ctx] = makeCanvas(size);
  const cx = size / 2;
  const cy = size / 2;
  const g = ctx.createRadialGradient(cx, cy, size * 0.05, cx, cy, size * 0.49);
  g.addColorStop(0, 'rgba(255,180,225,0.34)');
  g.addColorStop(0.45, 'rgba(175,85,255,0.18)');
  g.addColorStop(0.8, 'rgba(90,35,160,0.06)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return finalize(c);
}
