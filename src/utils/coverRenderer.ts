import { ASPECT_RATIOS, INITIAL_COVERS, getCoverSlug } from '../data/presets';
import type {
  AspectRatioKey,
  CatalogCover,
  CoverDesign,
  EmblemType,
  FontStyle,
  GrainStyle,
} from '../types/cover';
import {
  drawOfficialBrandLogo,
  getCachedBrandImage,
  loadStreamingBrandImage,
} from './streamingLogos';

// Deterministic PRNG for repeatable analog grain & orb placement
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Cache grain tiles by (style, seedBucket) to keep live slider dragging buttery smooth
const grainTileCache = new Map<string, HTMLCanvasElement>();

function getGrainTile(style: GrainStyle, seed: number): HTMLCanvasElement {
  const bucket = Math.abs(Math.floor(seed)) % 12;
  const key = `${style}-${bucket}`;
  const existing = grainTileCache.get(key);
  if (existing) return existing;

  const size = style === 'coarse' ? 160 : 220;
  const tile = document.createElement('canvas');
  tile.width = size;
  tile.height = size;
  const ctx = tile.getContext('2d');
  if (!ctx) return tile;

  const imgData = ctx.createImageData(size, size);
  const data = imgData.data;
  const rand = mulberry32(bucket * 9973 + 17);

  if (style === 'coarse') {
    const step = 2;
    for (let y = 0; y < size; y += step) {
      for (let x = 0; x < size; x += step) {
        const v = Math.floor(rand() * 255);
        for (let dy = 0; dy < step && y + dy < size; dy++) {
          for (let dx = 0; dx < step && x + dx < size; dx++) {
            const idx = ((y + dy) * size + (x + dx)) * 4;
            data[idx] = v;
            data[idx + 1] = v;
            data[idx + 2] = v;
            data[idx + 3] = 255;
          }
        }
      }
    }
  } else if (style === 'chromatic') {
    for (let i = 0; i < data.length; i += 4) {
      const base = rand() * 210 + 22;
      data[i] = Math.min(255, Math.max(0, base + (rand() - 0.5) * 65));
      data[i + 1] = Math.min(255, Math.max(0, base + (rand() - 0.5) * 45));
      data[i + 2] = Math.min(255, Math.max(0, base + (rand() - 0.5) * 65));
      data[i + 3] = 255;
    }
  } else if (style === 'matte') {
    for (let i = 0; i < data.length; i += 4) {
      // Soft Gaussian-like distribution for paper/matte stock
      const n = (rand() + rand() + rand()) / 3;
      const v = Math.floor(n * 255);
      data[i] = v;
      data[i + 1] = v;
      data[i + 2] = v;
      data[i + 3] = 255;
    }
  } else {
    // 35mm fine monochromatic silver-halide grain
    for (let i = 0; i < data.length; i += 4) {
      const n = (rand() + rand()) * 0.5;
      const v = Math.floor(n * 255);
      data[i] = v;
      data[i + 1] = v;
      data[i + 2] = v;
      data[i + 3] = 255;
    }
  }

  ctx.putImageData(imgData, 0, 0);
  grainTileCache.set(key, tile);
  return tile;
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return `rgba(255,255,255,${alpha})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function getFontFamily(style: FontStyle): string {
  if (style === 'serif') return '"Fraunces", Georgia, serif';
  if (style === 'mono') return '"JetBrains Mono", ui-monospace, monospace';
  return '"Bricolage Grotesque", "Plus Jakarta Sans", system-ui, sans-serif';
}

function drawEmblem(
  ctx: CanvasRenderingContext2D,
  emblem: EmblemType,
  cx: number,
  cy: number,
  radius: number,
  color: string,
) {
  if (emblem === 'none') return;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = Math.max(1.5, radius * 0.085);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  switch (emblem) {
    case 'aperture': {
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.stroke();
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        const x1 = cx + Math.cos(a) * radius * 0.35;
        const y1 = cy + Math.sin(a) * radius * 0.35;
        const x2 = cx + Math.cos(a + 0.65) * radius * 0.98;
        const y2 = cy + Math.sin(a + 0.65) * radius * 0.98;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
      }
      break;
    }
    case 'film': {
      const w = radius * 1.9;
      const h = radius * 1.45;
      ctx.strokeRect(cx - w / 2, cy - h / 2, w, h);
      ctx.beginPath();
      ctx.moveTo(cx - w * 0.28, cy - h / 2);
      ctx.lineTo(cx - w * 0.28, cy + h / 2);
      ctx.moveTo(cx + w * 0.28, cy - h / 2);
      ctx.lineTo(cx + w * 0.28, cy + h / 2);
      ctx.stroke();
      for (let i = -1; i <= 1; i++) {
        const y = cy + i * (h * 0.28);
        ctx.beginPath();
        ctx.moveTo(cx - w / 2, y);
        ctx.lineTo(cx - w * 0.28, y);
        ctx.moveTo(cx + w * 0.28, y);
        ctx.lineTo(cx + w / 2, y);
        ctx.stroke();
      }
      break;
    }
    case 'orbit': {
      ctx.beginPath();
      ctx.ellipse(cx, cy, radius * 1.15, radius * 0.45, -0.45, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(cx, cy, radius * 1.15, radius * 0.45, 0.45, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, cy, radius * 0.22, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'prism': {
      ctx.beginPath();
      ctx.moveTo(cx, cy - radius);
      ctx.lineTo(cx + radius * 0.95, cy + radius * 0.78);
      ctx.lineTo(cx - radius * 0.95, cy + radius * 0.78);
      ctx.closePath();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx, cy - radius);
      ctx.lineTo(cx, cy + radius * 0.78);
      ctx.stroke();
      break;
    }
    case 'wave': {
      for (let row = -1; row <= 1; row++) {
        const yBase = cy + row * radius * 0.45;
        ctx.beginPath();
        ctx.moveTo(cx - radius, yBase);
        ctx.bezierCurveTo(
          cx - radius * 0.35,
          yBase - radius * 0.4,
          cx + radius * 0.35,
          yBase + radius * 0.4,
          cx + radius,
          yBase,
        );
        ctx.stroke();
      }
      break;
    }
    case 'grid': {
      const s = radius * 0.85;
      ctx.strokeRect(cx - s, cy - s, s * 2, s * 2);
      ctx.beginPath();
      ctx.moveTo(cx, cy - s);
      ctx.lineTo(cx, cy + s);
      ctx.moveTo(cx - s, cy);
      ctx.lineTo(cx + s, cy);
      ctx.stroke();
      break;
    }
    case 'play': {
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx - radius * 0.26, cy - radius * 0.38);
      ctx.lineTo(cx + radius * 0.46, cy);
      ctx.lineTo(cx - radius * 0.26, cy + radius * 0.38);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'bolt': {
      ctx.beginPath();
      ctx.moveTo(cx + radius * 0.15, cy - radius);
      ctx.lineTo(cx - radius * 0.55, cy + radius * 0.08);
      ctx.lineTo(cx + radius * 0.05, cy + radius * 0.08);
      ctx.lineTo(cx - radius * 0.18, cy + radius);
      ctx.lineTo(cx + radius * 0.58, cy - radius * 0.1);
      ctx.lineTo(cx - radius * 0.05, cy - radius * 0.1);
      ctx.closePath();
      ctx.stroke();
      break;
    }
    case 'crown': {
      ctx.beginPath();
      ctx.moveTo(cx - radius * 0.9, cy + radius * 0.55);
      ctx.lineTo(cx - radius * 0.95, cy - radius * 0.45);
      ctx.lineTo(cx - radius * 0.35, cy + radius * 0.05);
      ctx.lineTo(cx, cy - radius * 0.72);
      ctx.lineTo(cx + radius * 0.35, cy + radius * 0.05);
      ctx.lineTo(cx + radius * 0.95, cy - radius * 0.45);
      ctx.lineTo(cx + radius * 0.9, cy + radius * 0.55);
      ctx.closePath();
      ctx.stroke();
      break;
    }
    case 'spark': {
      ctx.beginPath();
      ctx.moveTo(cx, cy - radius);
      ctx.quadraticCurveTo(cx, cy, cx + radius, cy);
      ctx.quadraticCurveTo(cx, cy, cx, cy + radius);
      ctx.quadraticCurveTo(cx, cy, cx - radius, cy);
      ctx.quadraticCurveTo(cx, cy, cx, cy - radius);
      ctx.stroke();
      break;
    }
  }
  ctx.restore();
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 3,
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return ['Untitled Catalog'];

  const lines: string[] = [];
  let current = words[0];

  for (let i = 1; i < words.length; i++) {
    const candidate = `${current} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[i];
      if (lines.length === maxLines - 1) {
        // Put remaining words on the last line
        const rest = words.slice(i).join(' ');
        current = rest;
        break;
      }
    }
  }
  lines.push(current);
  return lines;
}

function drawGradientBackground(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  design: CoverDesign,
) {
  const [c1, c2, c3] = design.colors;
  const rand = mulberry32(design.seed * 31 + 7);
  const fx = (design.focalX / 100) * width;
  const fy = (design.focalY / 100) * height;
  const diag = Math.hypot(width, height);

  // Base solid coat
  ctx.fillStyle = c1;
  ctx.fillRect(0, 0, width, height);

  if (design.gradientMode === 'linear') {
    const rad = ((design.angle - 90) * Math.PI) / 180;
    const dx = Math.cos(rad) * diag * 0.55;
    const dy = Math.sin(rad) * diag * 0.55;
    const g = ctx.createLinearGradient(
      width / 2 - dx,
      height / 2 - dy,
      width / 2 + dx,
      height / 2 + dy,
    );
    g.addColorStop(0, c1);
    g.addColorStop(0.54, c2);
    g.addColorStop(1, c3);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, width, height);
  } else if (design.gradientMode === 'spotlight') {
    const g1 = ctx.createRadialGradient(fx, fy, diag * 0.02, fx, fy, diag * 0.78);
    g1.addColorStop(0, c3);
    g1.addColorStop(0.42, c2);
    g1.addColorStop(1, c1);
    ctx.fillStyle = g1;
    ctx.fillRect(0, 0, width, height);
  } else if (design.gradientMode === 'horizon') {
    const base = ctx.createLinearGradient(0, 0, 0, height);
    base.addColorStop(0, c1);
    base.addColorStop(0.62, c1);
    base.addColorStop(1, c2);
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, width, height);

    const glow = ctx.createRadialGradient(
      fx,
      height * 0.76,
      width * 0.02,
      fx,
      height * 0.76,
      Math.max(width, height) * 0.85,
    );
    glow.addColorStop(0, hexToRgba(c3, 0.92));
    glow.addColorStop(0.38, hexToRgba(c2, 0.65));
    glow.addColorStop(1, hexToRgba(c1, 0));
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, width, height);
  } else if (design.gradientMode === 'duotone') {
    const rad = ((design.angle - 90) * Math.PI) / 180;
    const dx = Math.cos(rad) * diag * 0.5;
    const dy = Math.sin(rad) * diag * 0.5;
    const g = ctx.createLinearGradient(
      width / 2 - dx,
      height / 2 - dy,
      width / 2 + dx,
      height / 2 + dy,
    );
    g.addColorStop(0, c1);
    g.addColorStop(0.46, c1);
    g.addColorStop(0.56, c2);
    g.addColorStop(1, c3);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, width, height);

    const accentOrb = ctx.createRadialGradient(fx, fy, 0, fx, fy, diag * 0.5);
    accentOrb.addColorStop(0, hexToRgba(c3, 0.45));
    accentOrb.addColorStop(1, hexToRgba(c3, 0));
    ctx.fillStyle = accentOrb;
    ctx.fillRect(0, 0, width, height);
  } else if (design.gradientMode === 'aurora') {
    const base = ctx.createLinearGradient(0, 0, width, height);
    base.addColorStop(0, c1);
    base.addColorStop(1, c2);
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, width, height);

    // Sweeping organic ribbon blobs
    const ribbons = [
      { x: fx, y: fy, r: diag * 0.68, color: c3, alpha: 0.78 },
      { x: width - fx * 0.7, y: height * 0.75, r: diag * 0.62, color: c2, alpha: 0.85 },
      { x: width * (0.2 + rand() * 0.6), y: height * 0.18, r: diag * 0.5, color: c3, alpha: 0.45 },
    ];
    for (const orb of ribbons) {
      const g = ctx.createRadialGradient(orb.x, orb.y, 0, orb.x, orb.y, orb.r);
      g.addColorStop(0, hexToRgba(orb.color, orb.alpha));
      g.addColorStop(0.55, hexToRgba(orb.color, orb.alpha * 0.35));
      g.addColorStop(1, hexToRgba(orb.color, 0));
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, width, height);
    }
  } else {
    // 'mesh' — signature multi-stop grainy.works organic fluid gradient
    const base = ctx.createLinearGradient(0, 0, width, height);
    base.addColorStop(0, c1);
    base.addColorStop(1, c2);
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, width, height);

    const orbs = [
      { x: fx, y: fy, r: diag * 0.68, color: c3, alpha: 0.92 },
      {
        x: width * (0.15 + rand() * 0.25),
        y: height * (0.65 + rand() * 0.25),
        r: diag * 0.64,
        color: c2,
        alpha: 0.88,
      },
      {
        x: width * (0.7 + rand() * 0.25),
        y: height * (0.72 + rand() * 0.2),
        r: diag * 0.56,
        color: c1,
        alpha: 0.75,
      },
      {
        x: width * (0.2 + rand() * 0.3),
        y: height * (0.12 + rand() * 0.2),
        r: diag * 0.5,
        color: c3,
        alpha: 0.4,
      },
    ];

    for (const orb of orbs) {
      const g = ctx.createRadialGradient(orb.x, orb.y, 0, orb.x, orb.y, orb.r);
      g.addColorStop(0, hexToRgba(orb.color, orb.alpha));
      g.addColorStop(0.52, hexToRgba(orb.color, orb.alpha * 0.38));
      g.addColorStop(1, hexToRgba(orb.color, 0));
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, width, height);
    }
  }
}

export function renderCoverToCanvas(
  canvas: HTMLCanvasElement,
  cover: CatalogCover,
  options?: {
    targetWidth?: number;
    targetHeight?: number;
    loadedImage?: HTMLImageElement | null;
    brandImage?: HTMLImageElement | null;
  },
) {
  const spec = ASPECT_RATIOS[cover.aspectRatio];
  const width = options?.targetWidth ?? spec.width;
  const height = options?.targetHeight ?? spec.height;

  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const { design } = cover;
  const minDim = Math.min(width, height);
  const pad = Math.round(minDim * 0.085);

  ctx.clearRect(0, 0, width, height);

  // 1. Multi-stop gradient mesh background
  drawGradientBackground(ctx, width, height, design);

  // 2. Optional backdrop or OLED character artwork
  if (options?.loadedImage && options.loadedImage.complete && options.loadedImage.naturalWidth > 0) {
    const img = options.loadedImage;
    const imgRatio = img.naturalWidth / img.naturalHeight;
    const canvasRatio = width / height;
    let drawW = width;
    let drawH = height;
    let drawX = 0;
    let drawY = 0;
    const isOledPoster = design.customImageBlend === 'oled-poster';

    if (imgRatio > canvasRatio) {
      drawW = height * imgRatio;
      drawX = (width - drawW) / 2;
    } else {
      drawH = width / imgRatio;
      drawY = isOledPoster ? (height - drawH) * 0.16 : (height - drawH) / 2;
    }

    ctx.save();
    if (isOledPoster) {
      ctx.globalAlpha = (design.customImageOpacity ?? 100) / 100;
      ctx.globalCompositeOperation = 'source-over';
      ctx.drawImage(img, drawX, drawY, drawW, drawH);

      // Seamless pure #000000 OLED bottom scrim so portrait emerges from pitch black
      const bottomFade = ctx.createLinearGradient(0, height * 0.54, 0, height);
      bottomFade.addColorStop(0, 'rgba(0, 0, 0, 0)');
      bottomFade.addColorStop(0.55, 'rgba(0, 0, 0, 0.86)');
      bottomFade.addColorStop(0.8, '#000000');
      bottomFade.addColorStop(1, '#000000');
      ctx.globalAlpha = 1;
      ctx.fillStyle = bottomFade;
      ctx.fillRect(0, height * 0.52, width, height * 0.48);

      // Subtle top & side OLED black edge feather
      const topFade = ctx.createLinearGradient(0, 0, 0, height * 0.16);
      topFade.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
      topFade.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = topFade;
      ctx.fillRect(0, 0, width, height * 0.16);
    } else {
      ctx.globalAlpha = (design.customImageOpacity ?? 38) / 100;
      ctx.globalCompositeOperation = 'luminosity';
      ctx.drawImage(img, drawX, drawY, drawW, drawH);
    }
    ctx.restore();
  }

  // 3. Soft darkroom vignette
  if (design.vignette > 0) {
    const vig = ctx.createRadialGradient(
      width / 2,
      height / 2,
      minDim * 0.25,
      width / 2,
      height / 2,
      Math.hypot(width, height) * 0.62,
    );
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, `rgba(0,0,0,${(design.vignette / 100) * 0.72})`);
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, width, height);
  }

  // 4. Authentic procedural film grain overlay
  if (design.grainIntensity > 0) {
    const tile = getGrainTile(design.grainStyle, design.seed);
    const pattern = ctx.createPattern(tile, 'repeat');
    if (pattern) {
      ctx.save();
      ctx.globalCompositeOperation = design.grainStyle === 'matte' ? 'soft-light' : 'overlay';
      ctx.globalAlpha = Math.min(0.62, (design.grainIntensity / 100) * 0.46);
      ctx.fillStyle = pattern;
      ctx.fillRect(0, 0, width, height);
      ctx.restore();
    }
  }

  // 5. Optional fine architectural border frame
  const fg = design.textColor;
  const fgMuted = hexToRgba(fg, 0.7);
  const fgRule = hexToRgba(fg, 0.26);

  if (design.showFrame) {
    const inset = Math.round(minDim * 0.042);
    ctx.save();
    ctx.strokeStyle = fgRule;
    ctx.lineWidth = Math.max(1, minDim * 0.0022);
    ctx.strokeRect(inset, inset, width - inset * 2, height - inset * 2);
    ctx.restore();
  }

  // 6. Typography & Editorial Layout System
  const displayTitle = design.uppercaseTitle ? cover.title.toUpperCase() : cover.title;
  const fontFamily = getFontFamily(design.fontStyle);
  const isBanner = cover.aspectRatio === 'banner';
  const isLandscape = cover.aspectRatio === 'landscape';

  const baseTitleSize = isBanner
    ? minDim * 0.2
    : isLandscape
      ? minDim * 0.125
      : minDim * 0.115;

  let fontSize = Math.round(baseTitleSize * design.titleScale);
  const maxTextWidth = width - pad * 2.15;

  ctx.save();
  ctx.fillStyle = fg;
  ctx.textBaseline = 'alphabetic';

  // Auto-fit font size so single long words never clip horizontally
  let lines: string[] = [];
  for (let attempt = 0; attempt < 8; attempt++) {
    ctx.font = `600 ${fontSize}px ${fontFamily}`;
    lines = wrapText(ctx, displayTitle, maxTextWidth, isBanner ? 2 : 3);
    const widest = Math.max(...lines.map((l) => ctx.measureText(l).width));
    if (widest <= maxTextWidth || fontSize <= minDim * 0.05) break;
    fontSize = Math.round(fontSize * 0.9);
  }

  const lineHeight = fontSize * 1.08;
  const metaSize = Math.max(11, Math.round(minDim * (isBanner ? 0.044 : 0.025)));
  const subSize = Math.max(12, Math.round(minDim * (isBanner ? 0.05 : 0.028)));
  const emblemRadius = Math.round(minDim * (isBanner ? 0.07 : 0.048));
  const catalogMetaLine = `${cover.provider} · ${cover.sourceTag} · ${cover.mediaType.toUpperCase()}`;
  const showSub = design.showSubtitle !== false && cover.subtitle.trim().length > 0;

  // Official colored streaming service SVG logo on OLED black / minimal canvas
  if (design.brandLogo && design.brandLogo !== 'none') {
    const brandImg = options?.brandImage ?? getCachedBrandImage(design.brandLogo);
    if (brandImg) {
      drawOfficialBrandLogo(ctx, brandImg, width, height, design.titleScale);
      ctx.restore();
      return;
    }
  }

  if (design.layout === 'minimal') {
    // Pure title-only cover — zero provider tags, zero subtitles, zero catalog IDs
    ctx.textAlign = 'center';
    const isOledCharacterPoster =
      Boolean(design.customImageUrl) && design.customImageBlend === 'oled-poster';
    const totalBlockH = lines.length * lineHeight;
    const startY = isOledCharacterPoster
      ? height - pad * 1.15 - (lines.length - 1) * lineHeight
      : height / 2 - totalBlockH / 2 + fontSize * 0.82;

    ctx.font = `600 ${fontSize}px ${fontFamily}`;
    ctx.fillStyle = fg;
    if (isOledCharacterPoster) {
      ctx.shadowColor = 'rgba(0, 0, 0, 0.9)';
      ctx.shadowBlur = Math.round(minDim * 0.035);
      ctx.shadowOffsetY = 2;
    }
    lines.forEach((line, idx) => {
      ctx.fillText(line, width / 2, startY + idx * lineHeight);
    });
    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
  } else if (design.layout === 'centered') {
    ctx.textAlign = 'center';
    const totalBlockH = lines.length * lineHeight;
    const startY = height / 2 - totalBlockH / 2 + fontSize * 0.82;

    if (design.showMetadata && !isBanner) {
      ctx.font = `500 ${metaSize}px "JetBrains Mono", monospace`;
      ctx.fillStyle = fgMuted;
      ctx.fillText(cover.sourceTag.toUpperCase(), width / 2, pad + metaSize * 1.1);
    }

    ctx.font = `600 ${fontSize}px ${fontFamily}`;
    ctx.fillStyle = fg;
    lines.forEach((line, idx) => {
      ctx.fillText(line, width / 2, startY + idx * lineHeight);
    });

    if (showSub) {
      ctx.font = `500 ${subSize}px "Plus Jakarta Sans", sans-serif`;
      ctx.fillStyle = fgMuted;
      ctx.fillText(
        cover.subtitle,
        width / 2,
        startY + (lines.length - 1) * lineHeight + subSize * 1.85,
      );
    }

    if (design.showMetadata && !isBanner) {
      ctx.font = `400 ${Math.round(metaSize * 0.92)}px "JetBrains Mono", monospace`;
      ctx.fillStyle = hexToRgba(fg, 0.56);
      ctx.fillText(cover.catalogId, width / 2, height - pad * 0.95);
    }
  } else if (design.layout === 'editorial') {
    ctx.textAlign = 'left';

    if (design.showMetadata) {
      ctx.font = `500 ${metaSize}px "JetBrains Mono", monospace`;
      ctx.fillStyle = fgMuted;
      ctx.fillText(catalogMetaLine, pad, pad + metaSize * 1.1);
    }

    if (design.emblem !== 'none') {
      drawEmblem(
        ctx,
        design.emblem,
        width - pad - emblemRadius,
        pad + emblemRadius * 0.9,
        emblemRadius * 0.85,
        fgMuted,
      );
    }

    // Bottom-anchored editorial headline
    const bottomAnchor = height - pad * 1.05;
    const subOffset = showSub ? subSize * 1.7 : 0;
    const firstLineY = bottomAnchor - subOffset - (lines.length - 1) * lineHeight;

    // Subtle hairline above headline
    if (design.showMetadata || design.showFrame) {
      ctx.strokeStyle = fgRule;
      ctx.lineWidth = Math.max(1, minDim * 0.002);
      ctx.beginPath();
      ctx.moveTo(pad, firstLineY - fontSize * 1.15);
      ctx.lineTo(width - pad, firstLineY - fontSize * 1.15);
      ctx.stroke();
    }

    ctx.font = `600 ${fontSize}px ${fontFamily}`;
    ctx.fillStyle = fg;
    lines.forEach((line, idx) => {
      ctx.fillText(line, pad, firstLineY + idx * lineHeight);
    });

    if (showSub) {
      ctx.font = `500 ${subSize}px "Plus Jakarta Sans", sans-serif`;
      ctx.fillStyle = fgMuted;
      ctx.fillText(cover.subtitle, pad, bottomAnchor);
    }
  } else if (design.layout === 'monograph') {
    ctx.textAlign = 'left';

    const topY = pad + fontSize * 0.95;
    ctx.font = `600 ${fontSize}px ${fontFamily}`;
    ctx.fillStyle = fg;
    lines.forEach((line, idx) => {
      ctx.fillText(line, pad, topY + idx * lineHeight);
    });

    if (showSub) {
      ctx.font = `500 ${subSize}px "Plus Jakarta Sans", sans-serif`;
      ctx.fillStyle = fgMuted;
      ctx.fillText(cover.subtitle, pad, topY + lines.length * lineHeight + subSize * 0.45);
    }

    if (design.showMetadata) {
      ctx.font = `400 ${metaSize}px "JetBrains Mono", monospace`;
      ctx.fillStyle = fgMuted;
      ctx.fillText(cover.catalogId, pad, height - pad * 0.95);
      ctx.textAlign = 'right';
      ctx.fillText(cover.provider, width - pad, height - pad * 0.95);
    }

    if (design.emblem !== 'none' && !isBanner) {
      drawEmblem(
        ctx,
        design.emblem,
        width - pad - emblemRadius * 1.1,
        height - pad * 2.15,
        emblemRadius,
        hexToRgba(fg, 0.78),
      );
    }
  } else if (design.layout === 'emblem') {
    ctx.textAlign = 'center';
    const hasEmblem = design.emblem !== 'none';
    const emblemGap = hasEmblem ? emblemRadius * 2.4 : 0;
    const totalBlockH = lines.length * lineHeight + emblemGap;
    const blockTop = height / 2 - totalBlockH / 2;

    if (hasEmblem) {
      drawEmblem(
        ctx,
        design.emblem,
        width / 2,
        blockTop + emblemRadius * 0.95,
        emblemRadius * 1.2,
        fg,
      );
    }

    const textStartY = blockTop + emblemGap + fontSize * 0.82;
    ctx.font = `600 ${fontSize}px ${fontFamily}`;
    ctx.fillStyle = fg;
    lines.forEach((line, idx) => {
      ctx.fillText(line, width / 2, textStartY + idx * lineHeight);
    });

    if (showSub) {
      ctx.font = `500 ${subSize}px "Plus Jakarta Sans", sans-serif`;
      ctx.fillStyle = fgMuted;
      ctx.fillText(
        cover.subtitle,
        width / 2,
        textStartY + (lines.length - 1) * lineHeight + subSize * 1.85,
      );
    }

    if (design.showMetadata && !isBanner) {
      ctx.font = `400 ${Math.round(metaSize * 0.9)}px "JetBrains Mono", monospace`;
      ctx.fillStyle = hexToRgba(fg, 0.55);
      ctx.fillText(catalogMetaLine, width / 2, height - pad * 0.95);
    }
  } else {
    // 'cinema' — wide architectural rules top & bottom, balanced theatrical typography
    if (design.showMetadata || design.showFrame) {
      ctx.strokeStyle = fgRule;
      ctx.lineWidth = Math.max(1, minDim * 0.0022);
      const barYTop = pad * 1.45;
      const barYBot = height - pad * 1.45;
      ctx.beginPath();
      ctx.moveTo(pad, barYTop);
      ctx.lineTo(width - pad, barYTop);
      ctx.moveTo(pad, barYBot);
      ctx.lineTo(width - pad, barYBot);
      ctx.stroke();
    }

    const barYTop = pad * 1.45;
    const barYBot = height - pad * 1.45;

    if (design.showMetadata) {
      ctx.font = `500 ${metaSize}px "JetBrains Mono", monospace`;
      ctx.fillStyle = fgMuted;
      ctx.textAlign = 'left';
      ctx.fillText(cover.provider.toUpperCase(), pad, barYTop - metaSize * 0.7);
      ctx.textAlign = 'right';
      ctx.fillText(cover.sourceTag.toUpperCase(), width - pad, barYTop - metaSize * 0.7);
    }

    ctx.textAlign = 'center';
    const totalBlockH = lines.length * lineHeight;
    const startY = height / 2 - totalBlockH / 2 + fontSize * 0.82;

    ctx.font = `600 ${fontSize}px ${fontFamily}`;
    ctx.fillStyle = fg;
    lines.forEach((line, idx) => {
      ctx.fillText(line, width / 2, startY + idx * lineHeight);
    });

    if (showSub) {
      ctx.font = `500 ${subSize}px "Plus Jakarta Sans", sans-serif`;
      ctx.fillStyle = fgMuted;
      ctx.fillText(cover.subtitle, width / 2, barYBot + subSize * 1.35);
    }
  }

  ctx.restore();
}

export async function renderCoverToBlob(
  cover: CatalogCover,
  format: 'image/png' | 'image/webp' = 'image/png',
  quality = 0.95,
): Promise<Blob> {
  const spec = ASPECT_RATIOS[cover.aspectRatio];
  const offscreen = document.createElement('canvas');
  offscreen.width = spec.width;
  offscreen.height = spec.height;

  let loadedImage: HTMLImageElement | null = null;
  if (cover.design.customImageUrl) {
    loadedImage = await new Promise<HTMLImageElement | null>((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = cover.design.customImageUrl!;
    });
  }

  const brandImage =
    cover.design.brandLogo && cover.design.brandLogo !== 'none'
      ? await loadStreamingBrandImage(cover.design.brandLogo)
      : null;

  renderCoverToCanvas(offscreen, cover, {
    targetWidth: spec.width,
    targetHeight: spec.height,
    loadedImage,
    brandImage,
  });

  return new Promise<Blob>((resolve, reject) => {
    offscreen.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Failed to encode cover image'));
      },
      format,
      quality,
    );
  });
}

const PRESET_BY_ID = new Map(INITIAL_COVERS.map((c) => [c.id, c]));

export function buildDynamicCoverUrl(
  cover: CatalogCover,
  origin: string,
  format: 'png' | 'svg' = 'png',
): string {
  const preset = PRESET_BY_ID.get(cover.id);
  const matchesPreset =
    preset &&
    preset.title === cover.title &&
    (preset.design.brandLogo ?? 'none') === (cover.design.brandLogo ?? 'none') &&
    preset.design.genreArtId === cover.design.genreArtId &&
    cover.design.layout === 'minimal' &&
    cover.design.colors[0].toLowerCase() === '#000000' &&
    cover.design.textColor.toLowerCase() === '#ffffff' &&
    (!cover.design.customImageUrl || cover.design.customImageUrl === preset.design.customImageUrl);

  if (matchesPreset) {
    const slug = getCoverSlug(preset.title);
    const ratioSuffix = cover.aspectRatio !== 'poster' ? `?ratio=${encodeURIComponent(cover.aspectRatio)}` : '';
    return `${origin}/api/covers/${slug}.${format}${ratioSuffix}`;
  }

  const isMinimal = cover.design.layout === 'minimal';
  const params = new URLSearchParams({
    title: cover.title,
    c1: cover.design.colors[0],
    c2: cover.design.colors[1],
    c3: cover.design.colors[2],
    fg: cover.design.textColor,
    grain: String(cover.design.grainIntensity),
    layout: cover.design.layout,
    ratio: cover.aspectRatio,
    mode: cover.design.gradientMode,
    showMeta: cover.design.showMetadata && !isMinimal ? '1' : '0',
    showSub: cover.design.showSubtitle !== false && !isMinimal ? '1' : '0',
    showFrame: cover.design.showFrame && !isMinimal ? '1' : '0',
  });
  if (!isMinimal && cover.design.showSubtitle !== false && cover.subtitle.trim()) {
    params.set('subtitle', cover.subtitle);
  }
  if (!isMinimal && cover.design.showMetadata) {
    params.set('catalogId', cover.catalogId);
    params.set('provider', cover.provider);
    params.set('source', cover.sourceTag);
  }
  if (cover.design.brandLogo && cover.design.brandLogo !== 'none') {
    params.set('brand', cover.design.brandLogo);
  }
  if (cover.design.genreArtId && cover.design.customImageBlend === 'oled-poster') {
    params.set('art', cover.design.genreArtId);
  }
  const endpoint = format === 'png' ? '/api/render.png' : '/api/render';
  return `${origin}${endpoint}?${params.toString()}`;
}

export function getRatioAspectClass(ratio: AspectRatioKey): string {
  switch (ratio) {
    case 'poster':
      return 'aspect-[2/3]';
    case 'landscape':
      return 'aspect-[16/9]';
    case 'square':
      return 'aspect-square';
    case 'banner':
      return 'aspect-[16/5]';
  }
}
