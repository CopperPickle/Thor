import { INITIAL_COVERS, getCoverSlug, slugifyFilename } from '../data/presets';
import { PUBLISHED_COVER_URLS } from '../data/publishedCoverUrls';
import type { CatalogCover } from '../types/cover';
import { renderCoverToBlob } from './coverRenderer';

const CUSTOM_PUBLIC_URLS_KEY = 'odin_public_cover_urls_v1';

const PRESET_BY_ID = new Map<string, CatalogCover>(INITIAL_COVERS.map((c) => [c.id, c]));

let customUrlCache: Record<string, string> | null = null;

function loadCustomCache(): Record<string, string> {
  if (customUrlCache) return customUrlCache;
  try {
    const raw = localStorage.getItem(CUSTOM_PUBLIC_URLS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        customUrlCache = parsed as Record<string, string>;
        return customUrlCache;
      }
    }
  } catch {
    // Ignore storage read errors
  }
  customUrlCache = {};
  return customUrlCache;
}

function saveCustomCache(key: string, url: string) {
  const cache = loadCustomCache();
  cache[key] = url;
  try {
    localStorage.setItem(CUSTOM_PUBLIC_URLS_KEY, JSON.stringify(cache));
  } catch {
    // Ignore storage quota errors
  }
}

export function getCoverVisualFingerprint(cover: CatalogCover): string {
  const d = cover.design;
  return JSON.stringify([
    cover.title,
    cover.subtitle,
    cover.aspectRatio,
    d.colors,
    d.textColor,
    d.gradientMode,
    d.layout,
    d.fontStyle,
    d.titleScale,
    d.uppercaseTitle,
    d.showFrame,
    d.showMetadata,
    d.showSubtitle,
    d.grainIntensity,
    d.brandLogo ?? 'none',
    d.genreArtId ?? '',
    d.customImageUrl ? `${d.customImageUrl.slice(0, 64)}:${d.customImageUrl.length}` : '',
    d.customImageBlend ?? '',
    d.customImageOpacity ?? 100,
  ]);
}

export function matchesDefaultPreset(cover: CatalogCover): CatalogCover | null {
  const preset = PRESET_BY_ID.get(cover.id);
  if (!preset) return null;
  const isMatch =
    preset.title === cover.title &&
    cover.aspectRatio === 'poster' &&
    (preset.design.brandLogo ?? 'none') === (cover.design.brandLogo ?? 'none') &&
    preset.design.genreArtId === cover.design.genreArtId &&
    cover.design.layout === 'minimal' &&
    cover.design.colors[0].toLowerCase() === '#000000' &&
    cover.design.textColor.toLowerCase() === '#ffffff' &&
    (!cover.design.customImageUrl || cover.design.customImageUrl === preset.design.customImageUrl);
  return isMatch ? preset : null;
}

/**
 * Synchronously returns a direct, publicly accessible PNG URL (https://iili.io/*.png)
 * if the cover matches a pre-published preset or has already been published in this workspace.
 */
export function getCachedPublicCoverUrl(cover: CatalogCover): string | null {
  const preset = matchesDefaultPreset(cover);
  if (preset) {
    const slug = getCoverSlug(preset.title);
    if (PUBLISHED_COVER_URLS[slug]) {
      return PUBLISHED_COVER_URLS[slug];
    }
  }
  const fp = getCoverVisualFingerprint(cover);
  const custom = loadCustomCache()[fp];
  return custom || null;
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Failed to encode cover PNG.'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to read cover PNG.'));
    reader.readAsDataURL(blob);
  });
}

/**
 * Ensures any cover (preset, edited, or custom-imported) has a permanent, publicly
 * accessible direct .png URL that loads in AIOMetadata without authentication.
 */
export async function publishCoverToPublicUrl(cover: CatalogCover): Promise<string> {
  const existing = getCachedPublicCoverUrl(cover);
  if (existing) return existing;

  const blob = await renderCoverToBlob(cover, 'image/png');
  const pngBase64 = await blobToDataUrl(blob);
  const filename = slugifyFilename(cover.title || cover.catalogId || 'cover');

  const res = await fetch('/api/publish-cover', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ filename, pngBase64 }),
  });

  const data = (await res.json()) as { url?: string; error?: string };
  if (!res.ok || !data.url) {
    throw new Error(data.error || 'Could not publish public cover URL.');
  }

  saveCustomCache(getCoverVisualFingerprint(cover), data.url);
  return data.url;
}
