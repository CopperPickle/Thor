import type { StreamingBrandId } from '../types/cover';

export interface StreamingBrandMeta {
  id: Exclude<StreamingBrandId, 'none'>;
  label: string;
  accentColor: string;
  logoPath: string;
}

export const STREAMING_BRANDS: StreamingBrandMeta[] = [
  { id: 'netflix', label: 'Netflix', accentColor: '#E50914', logoPath: '/src/assets/logos/netflix.svg' },
  { id: 'appletv', label: 'Apple TV+', accentColor: '#FFFFFF', logoPath: '/src/assets/logos/appletv.svg' },
  { id: 'max', label: 'Max', accentColor: '#002BE7', logoPath: '/src/assets/logos/max.svg' },
  { id: 'hbo', label: 'HBO', accentColor: '#FFFFFF', logoPath: '/src/assets/logos/hbo.svg' },
  { id: 'disney', label: 'Disney+', accentColor: '#2BD9FE', logoPath: '/src/assets/logos/disney.svg' },
  { id: 'prime', label: 'Prime Video', accentColor: '#00A8E1', logoPath: '/src/assets/logos/prime.svg' },
  { id: 'hulu', label: 'Hulu', accentColor: '#1CE783', logoPath: '/src/assets/logos/hulu.svg' },
  { id: 'paramount', label: 'Paramount+', accentColor: '#0064FF', logoPath: '/src/assets/logos/paramount.svg' },
  { id: 'peacock', label: 'Peacock', accentColor: '#FCCC12', logoPath: '/src/assets/logos/peacock.svg' },
  { id: 'discovery', label: 'discovery+', accentColor: '#2175D9', logoPath: '/src/assets/logos/discovery.svg?v=2' },
  { id: 'crunchyroll', label: 'Crunchyroll', accentColor: '#FF5E00', logoPath: '/src/assets/logos/crunchyroll.svg' },
  { id: 'a24', label: 'A24', accentColor: '#FFFFFF', logoPath: '/src/assets/logos/a24.svg' },
  { id: 'criterion', label: 'Criterion', accentColor: '#FFFFFF', logoPath: '/src/assets/logos/criterion.svg' },
  { id: 'mubi', label: 'MUBI', accentColor: '#FFFFFF', logoPath: '/src/assets/logos/mubi.svg' },
];

const brandById = new Map<StreamingBrandId, StreamingBrandMeta>(
  STREAMING_BRANDS.map((b) => [b.id, b]),
);

const imageCache = new Map<string, HTMLImageElement>();
const inflightLoads = new Map<string, Promise<HTMLImageElement | null>>();

export function getStreamingBrandLogoPath(brand?: StreamingBrandId): string | null {
  if (!brand || brand === 'none') return null;
  return brandById.get(brand)?.logoPath ?? null;
}

export function getCachedBrandImage(brand?: StreamingBrandId): HTMLImageElement | null {
  if (!brand || brand === 'none') return null;
  const cached = imageCache.get(brand);
  if (cached && cached.complete && cached.naturalWidth > 0) return cached;
  return null;
}

export function loadStreamingBrandImage(
  brand?: StreamingBrandId,
): Promise<HTMLImageElement | null> {
  if (!brand || brand === 'none') return Promise.resolve(null);

  const cached = getCachedBrandImage(brand);
  if (cached) return Promise.resolve(cached);

  const pending = inflightLoads.get(brand);
  if (pending) return pending;

  const path = getStreamingBrandLogoPath(brand);
  if (!path) return Promise.resolve(null);

  const promise = new Promise<HTMLImageElement | null>((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      imageCache.set(brand, img);
      inflightLoads.delete(brand);
      resolve(img);
    };
    img.onerror = () => {
      inflightLoads.delete(brand);
      resolve(null);
    };
    img.src = path;
  });

  inflightLoads.set(brand, promise);
  return promise;
}

/**
 * Draws the loaded official streaming service SVG logo centered and proportionally
 * scaled inside the cover canvas across all aspect ratios (2:3, 16:9, 1:1, 16:5).
 */
export function drawOfficialBrandLogo(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  width: number,
  height: number,
  scaleFactor = 1,
) {
  if (!img.complete || img.naturalWidth <= 0 || img.naturalHeight <= 0) return;

  const isBanner = width / height > 2.2;
  const isLandscape = width / height > 1.3 && !isBanner;

  const maxW = width * (isBanner ? 0.44 : isLandscape ? 0.5 : 0.66) * scaleFactor;
  const maxH = height * (isBanner ? 0.56 : isLandscape ? 0.46 : 0.34) * scaleFactor;

  const logoRatio = img.naturalWidth / img.naturalHeight;
  let drawW = maxW;
  let drawH = drawW / logoRatio;

  if (drawH > maxH) {
    drawH = maxH;
    drawW = drawH * logoRatio;
  }

  const x = (width - drawW) / 2;
  const y = (height - drawH) / 2;

  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, x, y, drawW, drawH);
  ctx.restore();
}
