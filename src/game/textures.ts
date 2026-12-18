import * as THREE from 'three';
import type { TimeOfDay } from './types';

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D context unavailable');
  return [canvas, ctx];
}

export function configureColorTexture(
  canvas: HTMLCanvasElement,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

export function configureDataTexture(
  canvas: HTMLCanvasElement,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

/**
 * High-detail asphalt with rubber tire marks, aggregate grain, crisp white shoulders, and center dashed racing line.
 */
export function createAsphaltTexture(anisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 512);

  // Subtle asphalt base gradient
  const baseGrad = ctx.createLinearGradient(0, 0, 512, 0);
  baseGrad.addColorStop(0, '#1f252e');
  baseGrad.addColorStop(0.22, '#272e3a');
  baseGrad.addColorStop(0.5, '#2b3240');
  baseGrad.addColorStop(0.78, '#272e3a');
  baseGrad.addColorStop(1, '#1f252e');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle racing groove tire-wear streaks
  ctx.fillStyle = 'rgba(12, 16, 24, 0.24)';
  ctx.fillRect(110, 0, 58, 512);
  ctx.fillRect(344, 0, 58, 512);

  // Deterministic fine aggregate grain
  for (let i = 0; i < 6500; i++) {
    const x = (i * 73 + (i % 13) * 19) % 512;
    const y = (i * 197 + (i % 17) * 23) % 512;
    const v = 30 + ((i * 29) % 30);
    ctx.fillStyle = `rgb(${v},${v + 3},${v + 8})`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Crisp white shoulder lines + subtle inner rumble edge
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(16, 0, 14, 512);
  ctx.fillRect(482, 0, 14, 512);

  // Center dashed yellow/gold racing line
  ctx.fillStyle = '#facc15';
  ctx.fillRect(250, 24, 12, 196);
  ctx.fillRect(250, 280, 12, 196);

  return configureColorTexture(canvas, anisotropy);
}

/**
 * Linear bump map for asphalt aggregate roughness (NoColorSpace).
 */
export function createAsphaltBumpTexture(anisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4800; i++) {
    const x = (i * 59) % 256;
    const y = (i * 131) % 256;
    const lum = 85 + ((i * 37) % 95);
    ctx.fillStyle = `rgb(${lum},${lum},${lum})`;
    ctx.fillRect(x, y, 2, 2);
  }
  return configureDataTexture(canvas, anisotropy);
}

/**
 * Carbon-fiber weave texture for rear wings, splitters, and stealth gliders.
 */
export function createCarbonFiberTexture(anisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(128, 128);
  ctx.fillStyle = '#111827';
  ctx.fillRect(0, 0, 128, 128);
  const cell = 8;
  for (let y = 0; y < 128; y += cell) {
    for (let x = 0; x < 128; x += cell) {
      const diag = ((x / cell + y / cell) & 1) === 0;
      ctx.fillStyle = diag ? '#1e293b' : '#090d16';
      ctx.fillRect(x, y, cell, cell);
      ctx.fillStyle = diag ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.22)';
      ctx.fillRect(x + 1, y + 1, cell - 2, cell / 2);
    }
  }
  return configureColorTexture(canvas, anisotropy, 3, 3);
}

/**
 * Procedural metallic flake roughness/bump detail for kart chassis paintwork (NoColorSpace).
 */
export function createMetallicFlakeTexture(anisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(128, 128);
  ctx.fillStyle = '#606060';
  ctx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 900; i++) {
    const x = (i * 41) % 128;
    const y = (i * 89) % 128;
    const v = 70 + ((i * 23) % 120);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(x, y, 1, 1);
  }
  return configureDataTexture(canvas, anisotropy, 2, 2);
}

/**
 * Procedural tire tread bump texture tailored to tire type (NoColorSpace).
 */
export function createTireTreadTexture(
  kind: 'normal' | 'slick' | 'wild' | 'roller' | 'offroad',
  anisotropy: number
): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(128, 256);
  ctx.fillStyle = '#909090';
  ctx.fillRect(0, 0, 128, 256);

  if (kind === 'slick') {
    // Subtle center groove only
    ctx.fillStyle = '#404040';
    ctx.fillRect(60, 0, 8, 256);
  } else if (kind === 'wild' || kind === 'offroad') {
    // Deep chunky chevron blocks
    ctx.fillStyle = '#202020';
    const step = kind === 'wild' ? 28 : 22;
    for (let y = 0; y < 256; y += step) {
      ctx.fillRect(4, y, 48, step * 0.45);
      ctx.fillRect(76, y + step * 0.35, 48, step * 0.45);
    }
  } else {
    // Angled street grooves
    ctx.strokeStyle = '#303030';
    ctx.lineWidth = 4;
    for (let y = -16; y < 272; y += 20) {
      ctx.beginPath();
      ctx.moveTo(10, y);
      ctx.lineTo(54, y + 14);
      ctx.moveTo(118, y);
      ctx.lineTo(74, y + 14);
      ctx.stroke();
    }
  }

  return configureDataTexture(canvas, anisotropy, 1, 2);
}

export function createCurbTexture(anisotropy: number, variant: 'red_white' | 'amber_dark' = 'red_white'): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(128, 256);
  ctx.fillStyle = variant === 'red_white' ? '#dc2626' : '#f59e0b';
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = variant === 'red_white' ? '#f8fafc' : '#111827';
  ctx.fillRect(0, 128, 128, 128);
  // Subtle concrete seam
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.fillRect(0, 124, 128, 6);
  ctx.fillRect(0, 250, 128, 6);
  return configureColorTexture(canvas, anisotropy);
}

export function createCheckeredTexture(anisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 128);
  const cell = 32;
  for (let y = 0; y < 128; y += cell) {
    for (let x = 0; x < 512; x += cell) {
      const dark = ((x / cell + y / cell) & 1) === 0;
      ctx.fillStyle = dark ? '#0f172a' : '#f8fafc';
      ctx.fillRect(x, y, cell, cell);
    }
  }
  return configureColorTexture(canvas, anisotropy);
}

/**
 * Dynamic scrolling LED scoreboard texture for the Start/Goal archway!
 */
export interface LedScoreboardHandle {
  texture: THREE.CanvasTexture;
  update: (timeSec: number, label: string) => void;
  dispose: () => void;
}

export function createLedGateScoreboard(anisotropy: number): LedScoreboardHandle {
  const [canvas, ctx] = makeCanvas(1024, 192);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = anisotropy;

  let lastDrawFrame = -1;
  const draw = (timeSec: number, label: string) => {
    const quantized = Math.floor(timeSec * 18);
    if (quantized === lastDrawFrame) return;
    lastDrawFrame = quantized;

    ctx.fillStyle = '#050811';
    ctx.fillRect(0, 0, 1024, 192);

    // Subtle LED pixel matrix grid
    ctx.fillStyle = 'rgba(56, 189, 248, 0.08)';
    for (let y = 0; y < 192; y += 8) {
      ctx.fillRect(0, y, 1024, 2);
    }

    // Animated border lights
    const phase = Math.floor(timeSec * 8);
    for (let i = 0; i < 32; i++) {
      const lit = (i + phase) % 3 === 0;
      ctx.fillStyle = lit ? '#facc15' : '#334155';
      ctx.fillRect(i * 32 + 6, 8, 20, 10);
      ctx.fillRect(i * 32 + 6, 174, 20, 10);
    }

    // Scrolling neon marquee text
    const scrollOffset = ((timeSec * 160) % 1024);
    ctx.font = 'italic 900 78px "Segoe UI", "Hiragino Kaku Gothic ProN", sans-serif';
    ctx.textBaseline = 'middle';
    const text = `   ★ ${label} ★   APEX ROUTE 3D   `;
    const metrics = ctx.measureText(text);
    const textW = Math.max(512, metrics.width);

    for (let rep = -1; rep <= 2; rep++) {
      const x = rep * textW - (scrollOffset % textW);
      ctx.fillStyle = '#22d3ee';
      ctx.fillText(text, x, 98);
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2;
      ctx.strokeText(text, x, 98);
    }

    texture.needsUpdate = true;
  };

  draw(0, 'START / GOAL');

  return {
    texture,
    update: draw,
    dispose: () => texture.dispose(),
  };
}

/**
 * Glowing holographic chevron arrow sign texture for sharp turn warnings.
 */
export function createChevronSignTexture(anisotropy: number, direction: 'left' | 'right'): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);

  // Dark hazard housing background
  ctx.fillStyle = '#090d16';
  ctx.fillRect(0, 0, 256, 256);

  // Neon cyan & amber double frame
  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 14;
  ctx.strokeRect(10, 10, 236, 236);

  ctx.save();
  ctx.translate(128, 128);
  if (direction === 'left') {
    ctx.scale(-1, 1);
  }

  // Two crisp bold chevrons pointing right (flipped for left)
  const drawArrow = (ox: number, fill: string) => {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.moveTo(ox - 34, -76);
    ctx.lineTo(ox + 6, -76);
    ctx.lineTo(ox + 62, 0);
    ctx.lineTo(ox + 6, 76);
    ctx.lineTo(ox - 34, 76);
    ctx.lineTo(ox + 22, 0);
    ctx.closePath();
    ctx.fill();
  };

  drawArrow(-36, '#38bdf8');
  drawArrow(26, '#facc15');
  ctx.restore();

  return configureColorTexture(canvas, anisotropy);
}

/**
 * Sky dome gradient CanvasTexture tailored to Day / Sunset / Night!
 */
export function createSkyGradientTexture(timeOfDay: TimeOfDay, anisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(64, 512);
  const grad = ctx.createLinearGradient(0, 0, 0, 512);

  if (timeOfDay === 'day') {
    grad.addColorStop(0.0, '#1d4ed8'); // Deep zenith blue
    grad.addColorStop(0.32, '#38bdf8'); // Vibrant sky blue
    grad.addColorStop(0.54, '#bae6fd'); // Bright horizon mist
    grad.addColorStop(0.65, '#e0f2fe');
    grad.addColorStop(1.0, '#64748b');
  } else if (timeOfDay === 'sunset') {
    grad.addColorStop(0.0, '#1e1b4b'); // Twilight indigo zenith
    grad.addColorStop(0.26, '#7c3aed'); // Dusk violet
    grad.addColorStop(0.45, '#f97316'); // Fiery sunset orange
    grad.addColorStop(0.56, '#fde047'); // Horizon glow
    grad.addColorStop(0.7, '#7c2d12');
    grad.addColorStop(1.0, '#1e1b4b');
  } else {
    grad.addColorStop(0.0, '#020617'); // Deep midnight
    grad.addColorStop(0.34, '#0f172a');
    grad.addColorStop(0.52, '#1e293b'); // Neon city haze
    grad.addColorStop(0.65, '#0c4a6e');
    grad.addColorStop(1.0, '#020617');
  }

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 512);

  // Subtle procedural stars at night or wispy clouds by day
  if (timeOfDay === 'night') {
    for (let i = 0; i < 65; i++) {
      const sx = (i * 19) % 64;
      const sy = (i * 29) % 210;
      ctx.fillStyle = i % 3 === 0 ? '#bae6fd' : '#ffffff';
      ctx.fillRect(sx, sy, 1.5, 1.5);
    }
  } else if (timeOfDay === 'day') {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
    for (let i = 0; i < 8; i++) {
      ctx.fillRect(0, 180 + i * 11, 64, 4);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

export function createGroundTexture(anisotropy: number, timeOfDay: TimeOfDay = 'day'): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = timeOfDay === 'day' ? '#24303f' : timeOfDay === 'sunset' ? '#221c2c' : '#111827';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle city pavement grid + turf blocks
  ctx.strokeStyle =
    timeOfDay === 'night' ? 'rgba(56, 189, 248, 0.14)' : 'rgba(148, 163, 184, 0.15)';
  ctx.lineWidth = 2;
  for (let p = 0; p < 512; p += 64) {
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(512, p);
    ctx.stroke();
  }

  return configureColorTexture(canvas, anisotropy, 60, 60);
}

export function createBuildingFacadeTexture(
  variant: 0 | 1 | 2 | 3,
  anisotropy: number,
  timeOfDay: TimeOfDay = 'day'
): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 512);

  const isNight = timeOfDay === 'night';
  const isSunset = timeOfDay === 'sunset';

  const palettes = [
    {
      wall: isNight ? '#172030' : '#2c3d55',
      trim: '#0f172a',
      lit: isNight ? '#38bdf8' : isSunset ? '#fed7aa' : '#bae6fd',
      dim: '#172554',
    }, // Glass office tower
    {
      wall: isNight ? '#24202b' : '#3e3a47',
      trim: '#1f1b24',
      lit: isNight ? '#fde047' : '#fef08a',
      dim: '#1f2937',
    }, // Urban condo
    {
      wall: isNight ? '#29201e' : '#4a3d38',
      trim: '#261e1b',
      lit: isNight ? '#fb7185' : '#fed7aa',
      dim: '#292524',
    }, // Retail glass block
    {
      wall: isNight ? '#0f172a' : '#202c3f',
      trim: '#020617',
      lit: isNight ? '#22d3ee' : '#67e8f9',
      dim: '#0f172a',
    }, // Modern steel & neon strip
  ];
  const pal = palettes[variant];

  ctx.fillStyle = pal.wall;
  ctx.fillRect(0, 0, 256, 512);

  // Horizontal floor bands + illuminated windows
  const cols = 6;
  const rows = 14;
  const padX = 14;
  const padY = 12;
  const cellW = (256 - padX * 2) / cols;
  const cellH = (512 - padY * 2) / rows;

  for (let r = 0; r < rows; r++) {
    ctx.fillStyle = pal.trim;
    ctx.fillRect(0, padY + r * cellH - 3, 256, 3);

    for (let c = 0; c < cols; c++) {
      const hash = (r * 31 + c * 17 + variant * 13) % 10;
      const litChance = isNight ? 6 : 4;
      const isLit = r === rows - 1 ? hash < 8 : hash < litChance;
      ctx.fillStyle = isLit ? pal.lit : pal.dim;
      ctx.fillRect(
        padX + c * cellW + 4,
        padY + r * cellH + 4,
        cellW - 8,
        cellH - 10
      );
    }
  }

  return configureColorTexture(canvas, anisotropy);
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(128, 128);
  const grad = ctx.createRadialGradient(64, 64, 10, 64, 64, 60);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
  grad.addColorStop(0.6, 'rgba(0, 0, 0, 0.28)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Glass curtain-wall texture calibrated for 1m-scale ExtrudeGeometry side walls (1 repeat = ~14m x 14m).
 */
export function createGlassCurtainWallTexture(
  anisotropy: number,
  timeOfDay: TimeOfDay = 'day'
): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  const isNight = timeOfDay === 'night';
  const isSunset = timeOfDay === 'sunset';

  const grad = ctx.createLinearGradient(0, 0, 256, 256);
  if (isNight) {
    grad.addColorStop(0, '#0c192c');
    grad.addColorStop(1, '#152b47');
  } else if (isSunset) {
    grad.addColorStop(0, '#3b2c4e');
    grad.addColorStop(1, '#61425d');
  } else {
    grad.addColorStop(0, '#2a4a6b');
    grad.addColorStop(1, '#47769e');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  const cols = 6;
  const rows = 4; // ~3.5m per story in 14m repeat
  const cw = 256 / cols;
  const ch = 256 / rows;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const lit = ((r * 7 + c * 13) % 10) < (isNight ? 5 : 3);
      if (lit) {
        ctx.fillStyle = isNight
          ? 'rgba(56, 189, 248, 0.55)'
          : isSunset
            ? 'rgba(253, 186, 116, 0.45)'
            : 'rgba(224, 242, 254, 0.42)';
      } else {
        ctx.fillStyle = isNight ? 'rgba(15, 23, 42, 0.55)' : 'rgba(255, 255, 255, 0.14)';
      }
      ctx.fillRect(c * cw + 4, r * ch + 5, cw - 8, ch - 10);
    }
    // Steel spandrel mullion beam
    ctx.fillStyle = isNight ? '#09111e' : '#1e293b';
    ctx.fillRect(0, r * ch, 256, 6);
  }
  ctx.fillStyle = '#0f172a';
  for (let c = 0; c < cols; c++) {
    ctx.fillRect(c * cw, 0, 4, 256);
  }

  return configureColorTexture(canvas, anisotropy, 0.075, 0.072);
}

/**
 * Residential house / condo exterior siding & warm windows texture for 1m-scale ExtrudeGeometry.
 */
export function createHouseWallTexture(
  anisotropy: number,
  timeOfDay: TimeOfDay = 'day',
  warmTint = false
): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  const isNight = timeOfDay === 'night';
  ctx.fillStyle = isNight ? (warmTint ? '#2b2520' : '#232833') : warmTint ? '#d6c7b2' : '#cbd5e1';
  ctx.fillRect(0, 0, 256, 256);

  // Fine tile course lines
  ctx.fillStyle = 'rgba(0, 0, 0, 0.09)';
  for (let y = 0; y < 256; y += 16) {
    ctx.fillRect(0, y, 256, 2);
  }

  const cols = 4;
  const rows = 4;
  const cw = 256 / cols;
  const ch = 256 / rows;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const lit = ((r + c * 3) % 4) !== 0;
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(c * cw + 12, r * ch + 12, cw - 24, ch - 22);
      ctx.fillStyle = lit ? (isNight ? '#fde047' : '#fef3c7') : '#334155';
      ctx.fillRect(c * cw + 15, r * ch + 15, cw - 30, ch - 28);
    }
  }

  return configureColorTexture(canvas, anisotropy, 0.09, 0.08);
}

export function createPitchedRoofTexture(anisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(128, 128);
  ctx.fillStyle = '#7c2d12';
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  for (let y = 0; y < 128; y += 16) {
    ctx.fillRect(0, y, 128, 3);
  }
  for (let x = 0; x < 128; x += 24) {
    ctx.fillRect(x, 0, 2, 128);
  }
  return configureColorTexture(canvas, anisotropy, 2, 2);
}

export function createHelipadTexture(anisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#334155';
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.arc(128, 128, 96, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(76, 68, 24, 120);
  ctx.fillRect(156, 68, 24, 120);
  ctx.fillRect(96, 116, 64, 24);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

export function createParkGrassTexture(anisotropy: number, timeOfDay: TimeOfDay = 'day'): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = timeOfDay === 'night' ? '#143321' : '#2d6a3e';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1600; i++) {
    const x = (i * 53) % 256;
    const y = (i * 97) % 256;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.09)';
    ctx.fillRect(x, y, 3, 3);
  }
  return configureColorTexture(canvas, anisotropy, 0.08, 0.08);
}

export function createWaterTexture(anisotropy: number, timeOfDay: TimeOfDay = 'day'): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = timeOfDay === 'night' ? '#082f49' : timeOfDay === 'sunset' ? '#1e3a5f' : '#0284c7';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.lineWidth = 3;
  for (let y = 16; y < 256; y += 32) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(85, y - 8, 170, y + 8, 256, y);
    ctx.stroke();
  }
  return configureColorTexture(canvas, anisotropy, 0.06, 0.06);
}

export function createNeonShopSignTexture(
  label: string,
  accentColor: string,
  anisotropy: number
): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 128);
  ctx.fillStyle = '#090d16';
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = accentColor;
  ctx.lineWidth = 8;
  ctx.strokeRect(6, 6, 500, 116);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'italic 900 48px "Segoe UI", "Hiragino Kaku Gothic ProN", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label.slice(0, 14), 256, 66);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}
