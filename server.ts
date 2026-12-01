import 'dotenv/config';
import { execFile } from 'node:child_process';
import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import fs from 'node:fs';
import { createServer as createHttpServer } from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import express, { type Request, type Response } from 'express';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { INITIAL_COVERS, getCoverSlug, slugifyFilename } from './src/data/presets.ts';

const execFileAsync = promisify(execFile);

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;
const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

function createGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function isPrivateOrReservedIPv4(ip: string): boolean {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true; // Link-local & cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // RFC1918
  if (a === 192 && b === 168) return true; // RFC1918
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
  if (a >= 224) return true; // Multicast & reserved
  return false;
}

function isPrivateOrReservedIP(ip: string): boolean {
  const ipVersion = net.isIP(ip);
  if (ipVersion === 4) {
    return isPrivateOrReservedIPv4(ip);
  }
  if (ipVersion === 6) {
    const normalized = ip.toLowerCase();
    if (normalized === '::1' || normalized === '::') return true;
    if (normalized.startsWith('fc') || normalized.startsWith('fd')) return true; // Unique local
    if (
      normalized.startsWith('fe8') ||
      normalized.startsWith('fe9') ||
      normalized.startsWith('fea') ||
      normalized.startsWith('feb')
    ) {
      return true; // Link-local
    }
    if (normalized.startsWith('::ffff:')) {
      const mapped = normalized.slice('::ffff:'.length);
      return net.isIP(mapped) === 4 ? isPrivateOrReservedIPv4(mapped) : true;
    }
    return false;
  }
  return true;
}

async function validateExternalUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error('Please enter a valid http:// or https:// manifest URL.');
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('Only http:// and https:// URLs are supported.');
  }

  if (parsed.username || parsed.password) {
    throw new Error('URLs containing embedded credentials are not allowed.');
  }

  const hostname = parsed.hostname.toLowerCase();
  if (
    hostname === 'localhost' ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal') ||
    hostname === 'metadata.google.internal'
  ) {
    throw new Error('Local and internal network addresses are not permitted.');
  }

  if (net.isIP(hostname) !== 0) {
    if (isPrivateOrReservedIP(hostname)) {
      throw new Error('Private or loopback IP addresses are not permitted.');
    }
    return parsed;
  }

  let addresses: Array<{ address: string }>;
  try {
    addresses = await dns.lookup(hostname, { all: true });
  } catch {
    throw new Error('Could not resolve that manifest host. Check the URL and try again.');
  }

  if (!addresses.length || addresses.some((entry) => isPrivateOrReservedIP(entry.address))) {
    throw new Error('The manifest host resolves to a restricted network address.');
  }

  return parsed;
}

function escapeXml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeHex(val: unknown, fallback: string): string {
  if (typeof val === 'string' && HEX_COLOR_RE.test(val.trim())) {
    return val.trim();
  }
  return fallback;
}

function clampNumber(val: unknown, min: number, max: number, fallback: number): number {
  const num = Number(val);
  if (Number.isNaN(num)) return fallback;
  return Math.min(max, Math.max(min, num));
}

async function startServer() {
  const app = express();
  const httpServer = createHttpServer(app);
  app.use(express.json({ limit: '1mb' }));

  // 1. Secure Stremio / AIOMetadata / AIOStreams Manifest Importer
  app.post('/api/import-manifest', async (req: Request, res: Response) => {
    try {
      const rawUrl = typeof req.body?.url === 'string' ? req.body.url.trim() : '';
      if (!rawUrl) {
        res.status(400).json({ error: 'Manifest URL is required.' });
        return;
      }

      // Normalize stremio:// scheme to https:// for convenience
      const normalizedUrl = rawUrl.startsWith('stremio://')
        ? `https://${rawUrl.slice('stremio://'.length)}`
        : rawUrl;

      const parsedUrl = await validateExternalUrl(normalizedUrl);

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 8000);

      let response: globalThis.Response;
      try {
        response = await fetch(parsedUrl.toString(), {
          method: 'GET',
          headers: {
            Accept: 'application/json',
            'User-Agent': 'Odin-OLED-Cover-Pack/1.0',
          },
          redirect: 'manual',
          signal: controller.signal,
        });
      } finally {
        clearTimeout(timeout);
      }

      if (response.status >= 300 && response.status < 400) {
        res.status(400).json({
          error:
            'The manifest URL returned a redirect. Please paste the direct manifest.json URL instead.',
        });
        return;
      }

      if (!response.ok) {
        res.status(502).json({
          error: `Upstream manifest returned HTTP ${response.status}. Verify that the manifest.json URL is publicly reachable.`,
        });
        return;
      }

      const contentLength = Number(response.headers.get('content-length') || '0');
      if (contentLength > 2 * 1024 * 1024) {
        res.status(413).json({ error: 'Manifest payload exceeds the 2MB safety limit.' });
        return;
      }

      const text = await response.text();
      if (text.length > 2 * 1024 * 1024) {
        res.status(413).json({ error: 'Manifest payload exceeds the 2MB safety limit.' });
        return;
      }

      let data: Record<string, unknown>;
      try {
        data = JSON.parse(text) as Record<string, unknown>;
      } catch {
        res.status(422).json({ error: 'The URL did not return valid JSON.' });
        return;
      }

      const rawCatalogs = Array.isArray(data.catalogs) ? data.catalogs : [];
      if (rawCatalogs.length === 0) {
        res.status(422).json({
          error: 'No catalogs array found in this manifest.json file.',
        });
        return;
      }

      const addonName = typeof data.name === 'string' ? data.name.slice(0, 80) : 'Imported Addon';
      const addonId = typeof data.id === 'string' ? data.id.slice(0, 100) : 'stremio.addon';
      const addonDescription =
        typeof data.description === 'string' ? data.description.slice(0, 240) : '';

      const combinedMeta = `${addonName} ${addonId} ${parsedUrl.hostname}`.toLowerCase();
      const providerGuess = combinedMeta.includes('stream')
        ? 'AIOStreams'
        : combinedMeta.includes('meta') || combinedMeta.includes('omni')
          ? 'AIOMetadata'
          : 'AIOMetadata';

      const catalogs = rawCatalogs
        .slice(0, 80)
        .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
        .map((item, idx) => ({
          id:
            typeof item.id === 'string' && item.id.trim()
              ? item.id.trim().slice(0, 120)
              : `catalog.${idx + 1}`,
          name:
            typeof item.name === 'string' && item.name.trim()
              ? item.name.trim().slice(0, 90)
              : typeof item.id === 'string'
                ? item.id.slice(0, 90)
                : `Catalog ${idx + 1}`,
          type:
            typeof item.type === 'string' && item.type.trim()
              ? item.type.trim().slice(0, 32)
              : 'movie',
        }));

      res.json({
        addonName,
        addonId,
        addonDescription,
        providerGuess,
        catalogs,
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Unable to import manifest.';
      res.status(400).json({ error: message });
    }
  });

  // 2. Server-Side Gemini AI Art Director for Cohesive Catalog Cover Palettes
  app.post('/api/ai/art-direct', async (req: Request, res: Response) => {
    try {
      const rawCatalogs = Array.isArray(req.body?.catalogs) ? req.body.catalogs : [];
      const moodPrompt =
        typeof req.body?.moodPrompt === 'string'
          ? req.body.moodPrompt.trim().slice(0, 400)
          : 'Minimalist grainy.works analog film aesthetic, rich editorial contrast, cohesive darkroom color harmony';

      if (rawCatalogs.length === 0) {
        res.status(400).json({ error: 'At least one catalog item is required.' });
        return;
      }

      const catalogs = rawCatalogs.slice(0, 32).map((c: Record<string, unknown>, index: number) => ({
        id: typeof c?.id === 'string' ? c.id.slice(0, 100) : `cat-${index}`,
        title: typeof c?.title === 'string' ? c.title.slice(0, 80) : `Catalog ${index + 1}`,
        provider: typeof c?.provider === 'string' ? c.provider.slice(0, 40) : 'AIOMetadata',
        mediaType: typeof c?.mediaType === 'string' ? c.mediaType.slice(0, 24) : 'movie',
      }));

      const ai = createGeminiClient();

      const prompt = [
        'You are a master editorial art director inspired by grainy.works minimalist film-grain media library covers.',
        `Creative direction: "${moodPrompt}".`,
        'Design a cohesive, distinct, gallery-grade cover recipe for each catalog in the list below.',
        'Rules:',
        '- Each cover gets 3 harmonious 6-digit hex colors (c1: deep shadow/base, c2: rich midtone, c3: luminous accent bloom) and textColor (#FAFAFA or dark #111113 for light pastel bases) with strong WCAG AA contrast.',
        '- Avoid muddy neon purple/cyan clichés unless explicitly asked; favor cinema film stock, architectural pigments, mineral blues, warm tungsten amber, deep vermilion, forest moss, bone/slate.',
        '- Make every catalog visually distinguishable yet unmistakably part of the same curated shelf.',
        '- subtitle should be concise (2-4 words, e.g. "AIOMetadata · Prestige TV" or "AIOStreams · Lossless UHD").',
        '',
        'Catalogs to art-direct:',
        JSON.stringify(catalogs),
      ].join('\n');

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                id: { type: Type.STRING },
                c1: { type: Type.STRING, description: '6-digit hex color like #0B0D12' },
                c2: { type: Type.STRING, description: '6-digit hex color like #1F3A5F' },
                c3: { type: Type.STRING, description: '6-digit hex color like #D97736' },
                textColor: { type: Type.STRING, description: 'High-contrast 6-digit hex text color' },
                gradientMode: {
                  type: Type.STRING,
                  enum: ['mesh', 'aurora', 'spotlight', 'linear', 'horizon', 'duotone'],
                },
                grainIntensity: { type: Type.INTEGER, description: 'Integer between 25 and 60' },
                grainStyle: {
                  type: Type.STRING,
                  enum: ['fine', 'coarse', 'chromatic', 'matte'],
                },
                emblem: {
                  type: Type.STRING,
                  enum: [
                    'aperture',
                    'film',
                    'orbit',
                    'prism',
                    'wave',
                    'grid',
                    'play',
                    'bolt',
                    'crown',
                    'spark',
                    'none',
                  ],
                },
                subtitle: { type: Type.STRING },
                focalX: { type: Type.INTEGER, description: 'Integer 20 to 80' },
                focalY: { type: Type.INTEGER, description: 'Integer 20 to 80' },
              },
              required: [
                'id',
                'c1',
                'c2',
                'c3',
                'textColor',
                'gradientMode',
                'grainIntensity',
                'grainStyle',
                'emblem',
                'subtitle',
                'focalX',
                'focalY',
              ],
            },
          },
        },
      });

      const rawText = (response.text ?? '[]').trim();
      const parsed = JSON.parse(rawText) as Array<Record<string, unknown>>;

      const allowedModes = new Set(['mesh', 'aurora', 'spotlight', 'linear', 'horizon', 'duotone']);
      const allowedGrains = new Set(['fine', 'coarse', 'chromatic', 'matte']);
      const allowedEmblems = new Set([
        'aperture',
        'film',
        'orbit',
        'prism',
        'wave',
        'grid',
        'play',
        'bolt',
        'crown',
        'spark',
        'none',
      ]);

      const sanitized = parsed.map((item) => ({
        id: typeof item.id === 'string' ? item.id : '',
        colors: [
          safeHex(item.c1, '#0D0E12'),
          safeHex(item.c2, '#283655'),
          safeHex(item.c3, '#D97736'),
        ] as [string, string, string],
        textColor: safeHex(item.textColor, '#FAFAFA'),
        gradientMode: allowedModes.has(String(item.gradientMode))
          ? String(item.gradientMode)
          : 'mesh',
        grainIntensity: Math.round(clampNumber(item.grainIntensity, 15, 70, 42)),
        grainStyle: allowedGrains.has(String(item.grainStyle)) ? String(item.grainStyle) : 'fine',
        emblem: allowedEmblems.has(String(item.emblem)) ? String(item.emblem) : 'aperture',
        subtitle: typeof item.subtitle === 'string' ? item.subtitle.slice(0, 60) : '',
        focalX: Math.round(clampNumber(item.focalX, 15, 85, 65)),
        focalY: Math.round(clampNumber(item.focalY, 15, 85, 32)),
      }));

      res.json({ designs: sanitized });
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'AI art direction request failed. Please try again.';
      res.status(500).json({ error: message });
    }
  });

  // 3. Automated Dynamic Cover Render Endpoints (/api/covers, /api/covers/:slug.png, /api/render, /api/render.png)
  const ALLOWED_BRANDS = new Set([
    'netflix',
    'appletv',
    'max',
    'hbo',
    'disney',
    'prime',
    'hulu',
    'paramount',
    'peacock',
    'discovery',
    'crunchyroll',
    'a24',
    'criterion',
    'mubi',
  ]);

  const GENRE_ART_FILES: Record<string, string> = {
    action: 'genre_action_wick_oled_1796077714412.jpg',
    adventure: 'genre_adventure_oled_1796076987387.jpg',
    animation: 'genre_animation_simpsons_oled.jpg',
    comedy: 'genre_comedy_chrisrock_oled_1796079515297.jpg',
    crime: 'genre_crime_pulpfiction_oled_1796078944109.jpg',
    drama: 'genre_drama_oled_1796077271296.jpg',
    documentary: 'genre_doc_cameraman_oled_1796078945470.jpg',
    fantasy: 'genre_fantasy_wizard_oled_1796076984869.jpg',
    historical: 'genre_historical_300_oled_1796079036860.jpg',
    mystery: 'genre_mystery_sherlock_oled_1796077717430.jpg',
    musicals: 'genre_musicals_oz_oled_1796077712898.jpg',
    romance: 'genre_romance_romcom_oled_1796077720226.jpg',
    scifi: 'genre_scifi_oled_bright.jpg',
    thriller: 'genre_thriller_bateman_oled_1796077968467.jpg',
    realitytv: 'genre_realitytv_dating_oled_1796078362173.jpg',
    horror: 'genre_horror_scream_oled_1796078360277.jpg',
    western: 'genre_western_django_oled_studio.jpg',
  };

  interface RenderCoverOptions {
    title: string;
    subtitle?: string;
    catalogId?: string;
    provider?: string;
    source?: string;
    c1?: string;
    c2?: string;
    c3?: string;
    fg?: string;
    grain?: number;
    ratio?: string;
    layout?: string;
    showMeta?: boolean;
    showSub?: boolean;
    showFrame?: boolean;
    brand?: string;
    art?: string;
    forPng?: boolean;
  }

  function buildCoverSvg(opts: RenderCoverOptions): string {
    const title = escapeXml((opts.title || 'Movies').slice(0, 64));
    const subtitle = escapeXml((opts.subtitle ?? '').slice(0, 72));
    const catalogId = escapeXml((opts.catalogId ?? '').slice(0, 64));
    const provider = escapeXml((opts.provider ?? '').slice(0, 32));
    const source = escapeXml((opts.source ?? '').slice(0, 24));

    const c1 = safeHex(opts.c1, '#000000');
    const c2 = safeHex(opts.c2, '#000000');
    const c3 = safeHex(opts.c3, '#000000');
    const fg = safeHex(opts.fg, '#FFFFFF');
    const isPureBlack = c1 === '#000000' && c2 === '#000000' && c3 === '#000000';
    // Skip heavy feTurbulence filter when rasterizing pure #000000 OLED covers to PNG for fast crisp output
    const rawGrain = clampNumber(opts.grain, 0, 100, 0);
    const grain = opts.forPng && isPureBlack ? 0 : rawGrain;
    const ratio = opts.ratio || 'poster';
    const layout = opts.layout || 'minimal';
    const showMeta = Boolean(opts.showMeta) && layout !== 'minimal';
    const showSub = Boolean(opts.showSub) && layout !== 'minimal' && subtitle.length > 0;
    const showFrame = Boolean(opts.showFrame) && layout !== 'minimal';

    const dimensions: Record<string, [number, number]> = {
      poster: [1000, 1500],
      landscape: [1600, 900],
      square: [1200, 1200],
      banner: [1600, 500],
    };
    const [w, h] = dimensions[ratio] ?? dimensions.poster;
    const minDim = Math.min(w, h);
    const pad = Math.round(minDim * 0.085);
    const inset = Math.round(minDim * 0.042);
    const titleSize = Math.round(minDim * (ratio === 'banner' ? 0.19 : 0.11));
    const subSize = Math.round(minDim * (ratio === 'banner' ? 0.05 : 0.028));
    const metaSize = Math.round(minDim * (ratio === 'banner' ? 0.042 : 0.024));
    const grainOpacity = Math.min(0.45, (grain / 100) * 0.36).toFixed(3);

    const isEditorial = layout === 'editorial' || layout === 'monograph';
    const textX = isEditorial ? pad : w / 2;
    const textAnchor = isEditorial ? 'start' : 'middle';
    const titleY =
      layout === 'editorial'
        ? h - pad * 1.55
        : layout === 'monograph'
          ? pad + titleSize
          : h / 2 + titleSize * 0.34;
    const subY = layout === 'editorial' ? h - pad : titleY + subSize * 1.85;

    const frameSvg = showFrame
      ? `<rect x="${inset}" y="${inset}" width="${w - inset * 2}" height="${h - inset * 2}" fill="none" stroke="${fg}" stroke-opacity="0.24" stroke-width="2" />`
      : '';
    const topMetaSvg =
      showMeta && (provider || source)
        ? `<text x="${pad}" y="${pad + metaSize}" fill="${fg}" fill-opacity="0.72" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="${metaSize}" letter-spacing="1.5">${[provider, source].filter(Boolean).join(' · ')}</text>`
        : '';
    const subSvg = showSub
      ? `<text x="${textX}" y="${subY}" text-anchor="${textAnchor}" fill="${fg}" fill-opacity="0.74" font-family="DejaVu Sans, Liberation Sans, system-ui, sans-serif" font-weight="500" font-size="${subSize}">${subtitle}</text>`
      : '';
    const bottomMetaSvg =
      showMeta && catalogId
        ? `<text x="${w - pad}" y="${h - pad * 0.9}" text-anchor="end" fill="${fg}" fill-opacity="0.52" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="${Math.round(metaSize * 0.9)}">${catalogId}</text>`
        : '';
    const grainLayer =
      grain > 0
        ? `<rect width="${w}" height="${h}" filter="url(#grainFilter)" opacity="${grainOpacity}" style="mix-blend-mode: overlay;" />`
        : '';

    const brand = String(opts.brand ?? '').trim().toLowerCase();
    let brandSvg = '';

    if (ALLOWED_BRANDS.has(brand)) {
      const logosDir = path.resolve(__dirname, 'src/assets/logos');
      const logoFile = path.resolve(logosDir, `${brand}.svg`);
      if (logoFile.startsWith(logosDir + path.sep) && fs.existsSync(logoFile)) {
        const rawLogo = fs.readFileSync(logoFile, 'utf8');
        const openTagMatch = rawLogo.match(/<svg\b[^>]*>/i);
        const closeIdx = rawLogo.lastIndexOf('</svg>');
        if (openTagMatch && closeIdx > openTagMatch.index!) {
          const openTag = openTagMatch[0];
          const inner = rawLogo.slice(openTagMatch.index! + openTag.length, closeIdx);
          const vbMatch = openTag.match(/viewBox="([^"]+)"/i);
          const fillMatch = openTag.match(/\bfill="([^"]+)"/i);
          const viewBox = vbMatch ? vbMatch[1] : '0 0 512 200';
          const vbParts = viewBox.trim().split(/[\s,]+/).map(Number);
          const vbW = vbParts[2] > 0 ? vbParts[2] : 512;
          const vbH = vbParts[3] > 0 ? vbParts[3] : 200;
          const logoRatio = vbW / vbH;

          const isBannerRatio = w / h > 2.2;
          const isLandscapeRatio = w / h > 1.3 && !isBannerRatio;
          const maxW = w * (isBannerRatio ? 0.44 : isLandscapeRatio ? 0.5 : 0.66);
          const maxH = h * (isBannerRatio ? 0.56 : isLandscapeRatio ? 0.46 : 0.34);

          let drawW = maxW;
          let drawH = drawW / logoRatio;
          if (drawH > maxH) {
            drawH = maxH;
            drawW = drawH * logoRatio;
          }
          const lx = ((w - drawW) / 2).toFixed(1);
          const ly = ((h - drawH) / 2).toFixed(1);
          const extraFill = fillMatch ? ` fill="${fillMatch[1]}"` : '';

          brandSvg = `<svg x="${lx}" y="${ly}" width="${drawW.toFixed(1)}" height="${drawH.toFixed(1)}" viewBox="${viewBox}"${extraFill}>${inner}</svg>`;
        }
      }
    }

    const artKey = String(opts.art ?? '').trim().toLowerCase();
    let genreArtLayer = '';
    if (Object.prototype.hasOwnProperty.call(GENRE_ART_FILES, artKey)) {
      const imagesDir = path.resolve(__dirname, 'src/assets/images');
      const fileName = GENRE_ART_FILES[artKey];
      const artFile = path.resolve(imagesDir, fileName);
      if (artFile.startsWith(imagesDir + path.sep) && fs.existsSync(artFile)) {
        const mime = fileName.endsWith('.svg') ? 'image/svg+xml' : 'image/jpeg';
        const b64 = fs.readFileSync(artFile).toString('base64');
        genreArtLayer = `<image x="0" y="0" width="${w}" height="${h}" preserveAspectRatio="xMidYMin slice" href="data:${mime};base64,${b64}" />
  <rect x="0" y="${Math.round(h * 0.52)}" width="${w}" height="${Math.round(h * 0.48)}" fill="url(#oledFade)" />`;
      }
    }

    const effectiveTitleY = genreArtLayer ? Math.round(h - pad * 1.15) : titleY;
    const effectiveTextX = genreArtLayer ? w / 2 : textX;
    const effectiveAnchor = genreArtLayer ? 'middle' : textAnchor;

    const contentSvg = brandSvg
      ? brandSvg
      : `${frameSvg}
  ${topMetaSvg}
  <text x="${effectiveTextX}" y="${effectiveTitleY}" text-anchor="${effectiveAnchor}" fill="${fg}" font-family="DejaVu Sans, Liberation Sans, system-ui, sans-serif" font-weight="700" font-size="${titleSize}" letter-spacing="-1.5">${title}</text>
  ${subSvg}
  ${bottomMetaSvg}`;

    return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <defs>
    <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${c1}" />
      <stop offset="55%" stop-color="${c2}" />
      <stop offset="100%" stop-color="${c1}" />
    </linearGradient>
    <radialGradient id="orb1" cx="72%" cy="28%" r="68%">
      <stop offset="0%" stop-color="${c3}" stop-opacity="0.85" />
      <stop offset="52%" stop-color="${c2}" stop-opacity="0.32" />
      <stop offset="100%" stop-color="${c1}" stop-opacity="0" />
    </radialGradient>
    <radialGradient id="orb2" cx="24%" cy="76%" r="60%">
      <stop offset="0%" stop-color="${c2}" stop-opacity="0.75" />
      <stop offset="100%" stop-color="${c1}" stop-opacity="0" />
    </radialGradient>
    <linearGradient id="oledFade" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#000000" stop-opacity="0" />
      <stop offset="55%" stop-color="#000000" stop-opacity="0.88" />
      <stop offset="82%" stop-color="#000000" stop-opacity="1" />
      <stop offset="100%" stop-color="#000000" stop-opacity="1" />
    </linearGradient>
    <filter id="grainFilter" x="0%" y="0%" width="100%" height="100%">
      <feTurbulence type="fractalNoise" baseFrequency="0.78" numOctaves="3" stitchTiles="stitch" />
      <feColorMatrix type="saturate" values="0" />
    </filter>
  </defs>
  <rect width="${w}" height="${h}" fill="${isPureBlack ? '#000000' : 'url(#bg)'}" />
  ${isPureBlack ? '' : `<rect width="${w}" height="${h}" fill="url(#orb1)" /><rect width="${w}" height="${h}" fill="url(#orb2)" />`}
  ${genreArtLayer}
  ${grainLayer}
  ${contentSvg}
</svg>`;
  }

  const MAX_PNG_CACHE = 160;
  const pngCache = new Map<string, Buffer>();
  const inflightPng = new Map<string, Promise<Buffer>>();

  async function rasterizeSvgToPng(svg: string): Promise<Buffer> {
    const hash = crypto.createHash('sha256').update(svg).digest('hex');
    const cached = pngCache.get(hash);
    if (cached) return cached;

    const pending = inflightPng.get(hash);
    if (pending) return pending;

    const task = (async () => {
      const uid = crypto.randomUUID();
      const tmpSvg = path.join(os.tmpdir(), `odin-cover-${uid}.svg`);
      const tmpPng = path.join(os.tmpdir(), `odin-cover-${uid}.png`);
      try {
        await fs.promises.writeFile(tmpSvg, svg, 'utf8');
        await execFileAsync('ffmpeg', ['-y', '-i', tmpSvg, '-frames:v', '1', tmpPng], {
          timeout: 15000,
          maxBuffer: 4 * 1024 * 1024,
        });
        const buf = await fs.promises.readFile(tmpPng);
        if (pngCache.size >= MAX_PNG_CACHE) {
          const oldestKey = pngCache.keys().next().value;
          if (oldestKey) pngCache.delete(oldestKey);
        }
        pngCache.set(hash, buf);
        return buf;
      } finally {
        fs.promises.unlink(tmpSvg).catch(() => {});
        fs.promises.unlink(tmpPng).catch(() => {});
      }
    })();

    inflightPng.set(hash, task);
    try {
      return await task;
    } finally {
      inflightPng.delete(hash);
    }
  }

  function parseRenderQuery(req: Request, forPng: boolean): RenderCoverOptions {
    const layout = String(req.query.layout || 'minimal');
    return {
      title: String(req.query.title || 'Movies'),
      subtitle: String(req.query.subtitle ?? ''),
      catalogId: String(req.query.catalogId ?? ''),
      provider: String(req.query.provider ?? ''),
      source: String(req.query.source ?? ''),
      c1: typeof req.query.c1 === 'string' ? req.query.c1 : '#000000',
      c2: typeof req.query.c2 === 'string' ? req.query.c2 : '#000000',
      c3: typeof req.query.c3 === 'string' ? req.query.c3 : '#000000',
      fg: typeof req.query.fg === 'string' ? req.query.fg : '#FFFFFF',
      grain: Number(req.query.grain ?? 0),
      ratio: String(req.query.ratio || 'poster'),
      layout,
      showMeta: req.query.showMeta !== '0' && layout !== 'minimal',
      showSub: req.query.showSub !== '0' && layout !== 'minimal',
      showFrame: req.query.showFrame !== '0' && layout !== 'minimal',
      brand: String(req.query.brand ?? ''),
      art: String(req.query.art ?? ''),
      forPng,
    };
  }

  function getRequestOrigin(req: Request): string {
    const forwardedProto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim();
    const proto = forwardedProto || req.protocol || 'https';
    const host = req.get('host') || `localhost:${PORT}`;
    return `${proto}://${host}`;
  }

  // Build slug/alias lookup map for every preset cover in Odin OLED Cover Pack
  const PRESET_COVER_LOOKUP = new Map<string, (typeof INITIAL_COVERS)[number]>();
  for (const cover of INITIAL_COVERS) {
    PRESET_COVER_LOOKUP.set(getCoverSlug(cover.title), cover);
    PRESET_COVER_LOOKUP.set(slugifyFilename(cover.title), cover);
    PRESET_COVER_LOOKUP.set(cover.id.toLowerCase(), cover);
    PRESET_COVER_LOOKUP.set(cover.catalogId.toLowerCase(), cover);
  }

  const PUBLISHED_URLS_PATH = path.resolve(__dirname, 'src/data/publishedCoverUrls.json');
  const publishedHashCache = new Map<string, string>();
  const PUBLIC_PNG_URL_PATTERN =
    /^https:\/\/(iili\.io\/[A-Za-z0-9_-]+\.png|pomf2\.lain\.la\/f\/[A-Za-z0-9_-]+\.png)$/;

  function readPublishedSlugMap(): Record<string, string> {
    try {
      if (fs.existsSync(PUBLISHED_URLS_PATH)) {
        const parsed = JSON.parse(fs.readFileSync(PUBLISHED_URLS_PATH, 'utf8'));
        if (parsed && typeof parsed === 'object') {
          return parsed as Record<string, string>;
        }
      }
    } catch {
      // Ignore corrupt/missing cache file
    }
    return {};
  }

  async function uploadPngToPublicHost(pngBuffer: Buffer, filename: string): Promise<string> {
    // Verify PNG signature (89 50 4E 47 0D 0A 1A 0A)
    if (
      pngBuffer.length < 24 ||
      pngBuffer[0] !== 0x89 ||
      pngBuffer[1] !== 0x50 ||
      pngBuffer[2] !== 0x4e ||
      pngBuffer[3] !== 0x47
    ) {
      throw new Error('Invalid PNG image data.');
    }

    const hash = crypto.createHash('sha256').update(pngBuffer).digest('hex');
    const cached = publishedHashCache.get(hash);
    if (cached) return cached;

    const safeName = `${filename.replace(/[^a-z0-9_-]/gi, '-').slice(0, 48) || 'cover'}.png`;
    const pngBlob = new Blob([new Uint8Array(pngBuffer)], { type: 'image/png' });

    // Primary: freeimage.host -> permanent direct https://iili.io/*.png with Access-Control-Allow-Origin: *
    try {
      const fiForm = new FormData();
      fiForm.append('key', process.env.FREEIMAGE_API_KEY || '6d207e02198a847aa98d0a2a901485a5');
      fiForm.append('action', 'upload');
      fiForm.append('format', 'json');
      fiForm.append('source', pngBlob, safeName);

      const fiController = new AbortController();
      const fiTimeout = setTimeout(() => fiController.abort(), 20000);
      try {
        const fiRes = await fetch('https://freeimage.host/api/1/upload', {
          method: 'POST',
          body: fiForm,
          signal: fiController.signal,
        });
        if (fiRes.ok) {
          const fiJson = (await fiRes.json()) as {
            status_code?: number;
            image?: { url?: string };
          };
          const fiUrl = fiJson?.image?.url;
          if (
            fiJson?.status_code === 200 &&
            typeof fiUrl === 'string' &&
            PUBLIC_PNG_URL_PATTERN.test(fiUrl)
          ) {
            publishedHashCache.set(hash, fiUrl);
            return fiUrl;
          }
        }
      } finally {
        clearTimeout(fiTimeout);
      }
    } catch {
      // Fall through to secondary public host
    }

    // Secondary fallback: pomf2.lain.la -> permanent direct https://pomf2.lain.la/f/*.png
    const form = new FormData();
    form.append('files[]', pngBlob, safeName);

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 20000);
    let response: globalThis.Response;
    try {
      response = await fetch('https://pomf2.lain.la/upload.php', {
        method: 'POST',
        body: form,
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timeout);
    }

    if (!response.ok) {
      throw new Error(`Public image host returned HTTP ${response.status}.`);
    }

    const payload = (await response.json()) as {
      success?: boolean;
      files?: Array<{ url?: string }>;
    };
    const publicUrl = payload?.files?.[0]?.url;
    if (!payload?.success || typeof publicUrl !== 'string' || !PUBLIC_PNG_URL_PATTERN.test(publicUrl)) {
      throw new Error('Public image host did not return a valid direct PNG URL.');
    }

    publishedHashCache.set(hash, publicUrl);
    return publicUrl;
  }

  // Publish any preset or custom cover PNG to a permanent, unauthenticated public direct .png URL
  app.post(
    '/api/publish-cover',
    express.json({ limit: '6mb' }),
    async (req: Request, res: Response) => {
      try {
        const slugInput = typeof req.body?.slug === 'string' ? req.body.slug.trim().toLowerCase() : '';
        const ratioInput = typeof req.body?.ratio === 'string' ? req.body.ratio.trim().toLowerCase() : 'poster';
        const pngBase64 = typeof req.body?.pngBase64 === 'string' ? req.body.pngBase64.trim() : '';
        const filenameInput =
          typeof req.body?.filename === 'string' ? req.body.filename.trim() : slugInput || 'cover';

        let pngBuffer: Buffer | null = null;

        if (pngBase64) {
          const prefix = 'data:image/png;base64,';
          if (!pngBase64.startsWith(prefix)) {
            res.status(400).json({ error: 'Only PNG data URLs are accepted.' });
            return;
          }
          const b64Payload = pngBase64.slice(prefix.length);
          const decoded = Buffer.from(b64Payload, 'base64');
          if (decoded.length === 0 || decoded.length > 4 * 1024 * 1024) {
            res.status(413).json({ error: 'PNG cover exceeds the 4MB upload limit.' });
            return;
          }
          pngBuffer = decoded;
        } else if (slugInput) {
          const cover = PRESET_COVER_LOOKUP.get(slugInput);
          if (!cover) {
            res.status(404).json({ error: `Unknown cover slug "${slugInput}".` });
            return;
          }
          const canonicalSlug = getCoverSlug(cover.title);
          if (ratioInput === 'poster') {
            const existingMap = readPublishedSlugMap();
            if (existingMap[canonicalSlug] && PUBLIC_PNG_URL_PATTERN.test(existingMap[canonicalSlug])) {
              res.json({ url: existingMap[canonicalSlug], cached: true });
              return;
            }
          }
          const svg = buildCoverSvg({
            title: cover.title,
            subtitle: cover.subtitle,
            catalogId: cover.catalogId,
            provider: cover.provider,
            source: cover.sourceTag,
            c1: cover.design.colors[0],
            c2: cover.design.colors[1],
            c3: cover.design.colors[2],
            fg: cover.design.textColor,
            grain: cover.design.grainIntensity,
            ratio: ratioInput,
            layout: cover.design.layout,
            showMeta: false,
            showSub: false,
            showFrame: false,
            brand:
              cover.design.brandLogo && cover.design.brandLogo !== 'none'
                ? cover.design.brandLogo
                : '',
            art:
              cover.design.genreArtId && cover.design.customImageBlend === 'oled-poster'
                ? cover.design.genreArtId
                : '',
            forPng: true,
          });
          pngBuffer = await rasterizeSvgToPng(svg);
        } else {
          res.status(400).json({ error: 'Provide either a cover slug or PNG image data.' });
          return;
        }

        const publicUrl = await uploadPngToPublicHost(pngBuffer, filenameInput);
        res.json({ url: publicUrl, cached: false });
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : 'Failed to publish public cover URL.';
        res.status(502).json({ error: message });
      }
    },
  );

  // JSON directory of all direct cover URLs ready for AIOMetadata catalogs
  app.get('/api/covers', (req: Request, res: Response) => {
    const origin = getRequestOrigin(req);
    const publishedMap = readPublishedSlugMap();
    const items = INITIAL_COVERS.map((cover) => {
      const slug = getCoverSlug(cover.title);
      const publicPngUrl = publishedMap[slug] || null;
      return {
        slug,
        id: cover.id,
        catalogId: cover.catalogId,
        title: cover.title,
        group: cover.group,
        provider: cover.provider,
        mediaType: cover.mediaType,
        aspectRatio: cover.aspectRatio,
        publicPngUrl,
        pngUrl: publicPngUrl ?? `${origin}/api/covers/${slug}.png`,
        serverPngUrl: `${origin}/api/covers/${slug}.png`,
        svgUrl: `${origin}/api/covers/${slug}.svg`,
      };
    });
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.json({
      pack: 'Odin OLED Cover Pack',
      count: items.length,
      covers: items,
    });
  });

  // Clean direct cover URLs: /api/covers/action.png, /api/covers/netflix.png, /api/covers/discovery-plus.png
  app.get('/api/covers/:slug', async (req: Request, res: Response) => {
    try {
      const rawParam = String(req.params.slug || '').trim().toLowerCase();
      let format: 'png' | 'svg' = 'png';
      let lookupKey = rawParam;
      if (rawParam.endsWith('.png')) {
        format = 'png';
        lookupKey = rawParam.slice(0, -4);
      } else if (rawParam.endsWith('.svg')) {
        format = 'svg';
        lookupKey = rawParam.slice(0, -4);
      }

      const cover = PRESET_COVER_LOOKUP.get(lookupKey);
      if (!cover) {
        res.status(404).json({ error: `Unknown cover slug "${lookupKey}". Fetch /api/covers for available slugs.` });
        return;
      }

      const ratio = typeof req.query.ratio === 'string' ? req.query.ratio : cover.aspectRatio;
      const svg = buildCoverSvg({
        title: cover.title,
        subtitle: cover.subtitle,
        catalogId: cover.catalogId,
        provider: cover.provider,
        source: cover.sourceTag,
        c1: cover.design.colors[0],
        c2: cover.design.colors[1],
        c3: cover.design.colors[2],
        fg: cover.design.textColor,
        grain: cover.design.grainIntensity,
        ratio,
        layout: cover.design.layout,
        showMeta: false,
        showSub: false,
        showFrame: false,
        brand: cover.design.brandLogo && cover.design.brandLogo !== 'none' ? cover.design.brandLogo : '',
        art: cover.design.genreArtId && cover.design.customImageBlend === 'oled-poster' ? cover.design.genreArtId : '',
        forPng: format === 'png',
      });

      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'public, max-age=3600');

      if (format === 'svg') {
        res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
        res.setHeader('Content-Security-Policy', "default-src 'none'; img-src data:; style-src 'unsafe-inline'");
        res.send(svg);
        return;
      }

      const pngBuffer = await rasterizeSvgToPng(svg);
      res.setHeader('Content-Type', 'image/png');
      res.send(pngBuffer);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to render cover image.';
      res.status(500).json({ error: message });
    }
  });

  app.get('/api/render.png', async (req: Request, res: Response) => {
    try {
      const svg = buildCoverSvg(parseRenderQuery(req, true));
      const pngBuffer = await rasterizeSvgToPng(svg);
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
      res.setHeader('Content-Type', 'image/png');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'public, max-age=3600');
      res.send(pngBuffer);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to render PNG cover.';
      res.status(500).json({ error: message });
    }
  });

  app.get('/api/render', (req: Request, res: Response) => {
    const svg = buildCoverSvg(parseRenderQuery(req, false));
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
    res.setHeader('Content-Security-Policy', "default-src 'none'; img-src data:; style-src 'unsafe-inline'");
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.send(svg);
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: { server: httpServer },
        watch: process.env.DISABLE_HMR === 'true' ? null : {},
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Odin OLED Cover Pack running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
