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
 * 1. Lush moonlit ivory daisy with layered curved petals, lavender shadow depth & textured golden center
 */
export function createDaisyTexture(size = 512, tint = '#f9f7ff', shadow = '#c8c0e4', coreColor = '#ffcb42') {
  const [c, ctx] = makeCanvas(size);
  const cx = size / 2;
  const cy = size / 2;
  const r = size * 0.46;

  // Soften ambient shadow underneath center only (no dark outer border ring for cutout alphaTest!)
  const backShadow = ctx.createRadialGradient(cx, cy, r * 0.08, cx, cy, r * 0.52);
  backShadow.addColorStop(0, 'rgba(26,16,52,0.42)');
  backShadow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = backShadow;
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.52, 0, Math.PI * 2);
  ctx.fill();

  const layers = [
    { count: 16, scale: 1.0, width: 0.145, offset: 0, tip: tint, base: shadow },
    { count: 14, scale: 0.88, width: 0.13, offset: Math.PI / 14, tip: '#ffffff', base: tint },
  ];

  layers.forEach((L) => {
    for (let i = 0; i < L.count; i++) {
      const a = (i / L.count) * Math.PI * 2 + L.offset + Math.sin(i * 3.7) * 0.04;
      const len = r * L.scale * (0.94 + 0.06 * Math.cos(i * 5.1));
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(a);

      // Soft petal separation shadow (skip on outermost ring so zero dark rim bleeds!)
      if (L.scale < 1.0) {
        ctx.fillStyle = 'rgba(28, 18, 52, 0.24)';
        ctx.beginPath();
        ctx.ellipse(len * 0.54, len * 0.02, len * 0.41, len * L.width * 0.92, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // Velvety moonlight gradient along each curved petal
      const grad = ctx.createLinearGradient(r * 0.12, 0, len, 0);
      grad.addColorStop(0, L.base);
      grad.addColorStop(0.32, L.tip);
      grad.addColorStop(0.86, '#ffffff');
      grad.addColorStop(1, 'rgba(235,230,255,0.72)');
      ctx.fillStyle = grad;

      ctx.beginPath();
      ctx.moveTo(r * 0.14, 0);
      ctx.bezierCurveTo(len * 0.35, -len * L.width * 1.15, len * 0.88, -len * L.width * 0.92, len * 0.98, 0);
      ctx.bezierCurveTo(len * 0.88, len * L.width * 0.92, len * 0.35, len * L.width * 1.15, r * 0.14, 0);
      ctx.closePath();
      ctx.fill();

      // Delicate central crease line
      ctx.strokeStyle = 'rgba(195,185,228,0.34)';
      ctx.lineWidth = size * 0.004;
      ctx.beginPath();
      ctx.moveTo(r * 0.18, 0);
      ctx.lineTo(len * 0.84, 0);
      ctx.stroke();
      ctx.restore();
    }
  });

  // Plush textured golden stamen cushion center
  const cr = r * 0.23;
  const cg = ctx.createRadialGradient(cx - cr * 0.22, cy - cr * 0.22, cr * 0.08, cx, cy, cr);
  cg.addColorStop(0, '#fff7be');
  cg.addColorStop(0.45, coreColor);
  cg.addColorStop(0.85, '#b85c0c');
  cg.addColorStop(1, '#6e2c04');
  ctx.fillStyle = cg;
  ctx.beginPath();
  ctx.arc(cx, cy, cr, 0, Math.PI * 2);
  ctx.fill();

  // Golden pollen stipple dots
  for (let i = 0; i < 64; i++) {
    const rad = Math.sqrt(i / 64) * cr * 0.84;
    const ang = i * 2.39996;
    const px = cx + Math.cos(ang) * rad;
    const py = cy + Math.sin(ang) * rad;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(255,252,215,0.85)' : 'rgba(255,195,60,0.75)';
    ctx.beginPath();
    ctx.arc(px, py, size * (0.008 + (i % 2) * 0.003), 0, Math.PI * 2);
    ctx.fill();
  }

  return finalize(c);
}

/**
 * 2. Lush layered velvet garden rose / peony / ranunculus with moonlight rim highlights
 */
export function createRoseTexture(size = 512, inner = '#fff4cf', mid = '#ffae44', outer = '#b83c18', rim = '#fff0d8') {
  const [c, ctx] = makeCanvas(size);
  const cx = size / 2;
  const cy = size / 2;
  const r = size * 0.45;

  const rings = [
    { n: 9, rad: 0.62, rx: 0.36, ry: 0.30, col: outer, shadow: '#260812' },
    { n: 8, rad: 0.48, rx: 0.33, ry: 0.27, col: mid, shadow: outer },
    { n: 7, rad: 0.34, rx: 0.28, ry: 0.23, col: mid, shadow: outer },
    { n: 6, rad: 0.21, rx: 0.22, ry: 0.18, col: inner, shadow: mid },
    { n: 5, rad: 0.10, rx: 0.15, ry: 0.12, col: '#fffdf2', shadow: inner },
  ];

  rings.forEach((ring, ri) => {
    for (let i = 0; i < ring.n; i++) {
      const a = (i / ring.n) * Math.PI * 2 + ri * 0.72 + Math.sin(i * 4.3 + ri) * 0.08;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(a);

      // Soft velvet inner shadow between whorls (tucked inside petal silhouette — zero dark rim!)
      if (ri > 0) {
        ctx.fillStyle = 'rgba(20, 4, 18, 0.32)';
        ctx.beginPath();
        ctx.ellipse(r * ring.rad * 0.78, r * 0.02, r * ring.rx * 0.96, r * ring.ry * 0.96, 0.18, 0, Math.PI * 2);
        ctx.fill();
      }

      const grad = ctx.createRadialGradient(
        r * ring.rad * 0.52, -r * 0.04, r * 0.04,
        r * ring.rad * 0.90, 0, r * ring.rx * 1.15
      );
      grad.addColorStop(0, ring.shadow);
      grad.addColorStop(0.45, ring.col);
      grad.addColorStop(0.88, ri >= 2 ? inner : mid);
      grad.addColorStop(1, rim);
      ctx.fillStyle = grad;

      ctx.beginPath();
      ctx.ellipse(r * ring.rad * 0.82, 0, r * ring.rx, r * ring.ry, 0.18, 0, Math.PI * 2);
      ctx.fill();

      // Delicate silvery moonlight rim along outer edge of curled petal (no dark outline!)
      ctx.strokeStyle = 'rgba(255,248,238,0.52)';
      ctx.lineWidth = size * 0.0055;
      ctx.stroke();
      ctx.restore();
    }
  });

  // Soft warm heart glow
  const heartGlow = ctx.createRadialGradient(cx, cy, 0, cx, cy, r * 0.20);
  heartGlow.addColorStop(0, 'rgba(255,254,238,0.92)');
  heartGlow.addColorStop(0.55, 'rgba(255,216,142,0.35)');
  heartGlow.addColorStop(1, 'rgba(255,180,100,0)');
  ctx.fillStyle = heartGlow;
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.20, 0, Math.PI * 2);
  ctx.fill();

  return finalize(c);
}

/**
 * 3. Velvety moonlit dahlia / cosmos / anemone / hydrangea blossom with delicate petal creases
 */
export function createBlossomTexture(size = 512, petalCount = 10, cInner = '#ffd5f0', cOuter = '#e02482', cShadow = '#4a0830', core = '#ffd95e') {
  const [c, ctx] = makeCanvas(size);
  const cx = size / 2;
  const cy = size / 2;
  const r = size * 0.45;

  for (let layer = 0; layer < 2; layer++) {
    const cnt = layer === 0 ? petalCount : Math.max(6, petalCount - 2);
    const sc = layer === 0 ? 1.0 : 0.78;
    const off = layer * (Math.PI / cnt);
    for (let i = 0; i < cnt; i++) {
      const a = (i / cnt) * Math.PI * 2 + off + Math.sin(i * 3.1) * 0.04;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(a);

      // Inner layer crevice shadow (outer layer silhouette stays bright & crisp!)
      if (layer > 0) {
        ctx.fillStyle = 'rgba(18, 6, 32, 0.28)';
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.bezierCurveTo(r * 0.25 * sc, -r * 0.32 * sc, r * 0.82 * sc, -r * 0.34 * sc, r * 0.92 * sc, r * 0.02);
        ctx.bezierCurveTo(r * 0.82 * sc, r * 0.35 * sc, r * 0.25 * sc, r * 0.32 * sc, 0, 0);
        ctx.fill();
      }

      const grad = ctx.createLinearGradient(0, 0, r * 0.96 * sc, 0);
      grad.addColorStop(0, cShadow);
      grad.addColorStop(0.28, cOuter);
      grad.addColorStop(0.76, cInner);
      grad.addColorStop(1, '#ffffff');
      ctx.fillStyle = grad;

      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.bezierCurveTo(r * 0.22 * sc, -r * 0.33 * sc, r * 0.84 * sc, -r * 0.35 * sc, r * 0.95 * sc, 0);
      ctx.bezierCurveTo(r * 0.84 * sc, r * 0.35 * sc, r * 0.22 * sc, r * 0.33 * sc, 0, 0);
      ctx.closePath();
      ctx.fill();

      // Delicate silky vein highlights
      ctx.strokeStyle = 'rgba(255,255,255,0.22)';
      ctx.lineWidth = size * 0.0035;
      [-0.08, 0, 0.08].forEach((vy) => {
        ctx.beginPath();
        ctx.moveTo(r * 0.14 * sc, 0);
        ctx.quadraticCurveTo(r * 0.50 * sc, r * vy * sc, r * 0.82 * sc, r * vy * 1.4 * sc);
        ctx.stroke();
      });
      ctx.restore();
    }
  }

  // Glowing golden stamen cluster
  const cr = r * 0.19;
  const cg = ctx.createRadialGradient(cx, cy, 0, cx, cy, cr);
  cg.addColorStop(0, '#fffce0');
  cg.addColorStop(0.55, core);
  cg.addColorStop(1, 'rgba(180,70,10,0.9)');
  ctx.fillStyle = cg;
  ctx.beginPath();
  ctx.arc(cx, cy, cr, 0, Math.PI * 2);
  ctx.fill();

  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2;
    const rad = cr * (1.05 + (i % 2) * 0.26);
    ctx.strokeStyle = 'rgba(255,235,160,0.7)';
    ctx.lineWidth = size * 0.004;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad);
    ctx.stroke();
    ctx.fillStyle = '#fff9d6';
    ctx.beginPath();
    ctx.arc(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad, size * 0.008, 0, Math.PI * 2);
    ctx.fill();
  }

  return finalize(c);
}

/**
 * 3b. Delicate moonlight baby's-breath / fairy blossom cluster (7 tiny glowing florets!)
 */
export function createClusterTexture(size = 512) {
  const [c, ctx] = makeCanvas(size);
  const cx = size / 2;
  const cy = size / 2;
  const spots = [
    [0, 0, 0.23, '#fffdf9'],
    [-0.24, -0.18, 0.19, '#f2e8ff'],
    [0.24, -0.17, 0.18, '#ffeaf6'],
    [-0.22, 0.21, 0.17, '#ffffff'],
    [0.22, 0.22, 0.19, '#eef2ff'],
    [0.02, -0.32, 0.15, '#fff6fa'],
    [-0.02, 0.30, 0.15, '#fffdf2'],
  ];
  spots.forEach(([ox, oy, rs, col]) => {
    const fx = cx + ox * size;
    const fy = cy + oy * size;
    const fr = rs * size * 0.56;
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2;
      const px = fx + Math.cos(a) * fr * 0.56;
      const py = fy + Math.sin(a) * fr * 0.56;
      const g = ctx.createRadialGradient(px, py, 0, px, py, fr * 0.62);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(0.6, col);
      g.addColorStop(1, 'rgba(235,220,255,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(px, py, fr * 0.62, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#ffe588';
    ctx.beginPath();
    ctx.arc(fx, fy, fr * 0.22, 0, Math.PI * 2);
    ctx.fill();
  });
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
