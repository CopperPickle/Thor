import { useState } from 'react';
import { Check, FileJson, Globe, ListPlus, Sparkles } from 'lucide-react';
import {
  ASPECT_RATIOS,
  GENRE_CHARACTER_ART,
  THEME_COLLECTIONS,
  slugifyFilename,
} from '../data/presets';
import type {
  AspectRatioKey,
  CatalogCover,
  CatalogMediaType,
  EmblemType,
  GenreArtId,
  ManifestCatalogEntry,
  ProviderType,
  StreamingBrandId,
} from '../types/cover';

interface ManifestImporterProps {
  onImportCovers: (newCovers: CatalogCover[]) => void;
}

const SAMPLE_AIOMETADATA_MANIFEST = JSON.stringify(
  {
    id: 'org.aiometadata.omni.custom',
    version: '1.4.2',
    name: 'AIOMetadata (Omni)',
    description: 'Unified TMDB, TVDB, MAL, and MDBList catalogs',
    catalogs: [
      { id: 'tmdb.trending.day.movie', type: 'movie', name: 'Daily Trending Films' },
      { id: 'tmdb.airing.series', type: 'series', name: 'Airing Tonight' },
      { id: 'mdblist.letterboxd.250', type: 'movie', name: 'Letterboxd Top 250' },
      { id: 'mdblist.nordic.noir', type: 'series', name: 'Nordic Noir Series' },
      { id: 'mal.top.airing', type: 'anime', name: 'MAL Top Airing' },
      { id: 'trakt.anticipated.movie', type: 'movie', name: 'Most Anticipated' },
    ],
  },
  null,
  2,
);

const SAMPLE_AIOSTREAMS_MANIFEST = JSON.stringify(
  {
    id: 'org.aiostreams.elfhosted',
    version: '2.1.0',
    name: 'AIOStreams Aggregator',
    description: 'Curated cached debrid & high-bitrate stream catalogs',
    catalogs: [
      { id: 'aiostreams.hdr10plus', type: 'movie', name: 'HDR10+ Reference' },
      { id: 'aiostreams.atmos.showcase', type: 'movie', name: 'Dolby Atmos Showcase' },
      { id: 'aiostreams.imax.enhanced', type: 'movie', name: 'IMAX Enhanced' },
      { id: 'aiostreams.anime.dual', type: 'anime', name: 'Dual-Audio Bluray Anime' },
    ],
  },
  null,
  2,
);

function inferMediaType(raw: string): CatalogMediaType {
  const lower = raw.toLowerCase();
  if (lower.includes('anime')) return 'anime';
  if (lower.includes('series') || lower.includes('tv') || lower.includes('show')) return 'series';
  if (lower.includes('channel') || lower.includes('live') || lower.includes('sport')) {
    return 'channel';
  }
  if (lower.includes('movie') || lower.includes('film')) return 'movie';
  return 'collection';
}

function inferSourceTag(id: string, provider: ProviderType): string {
  const lower = id.toLowerCase();
  if (lower.includes('tmdb')) return 'TMDB';
  if (lower.includes('tvdb')) return 'TVDB';
  if (lower.includes('mdblist')) return 'MDBList';
  if (lower.includes('trakt')) return 'Trakt';
  if (lower.includes('mal') || lower.includes('kitsu') || lower.includes('anilist')) return 'MAL';
  if (lower.includes('imdb')) return 'IMDb';
  if (lower.includes('debrid')) return 'Debrid';
  return provider === 'AIOStreams' ? 'AIOStreams' : 'AIOMetadata';
}

function inferStreamingBrand(name: string, id: string): StreamingBrandId | undefined {
  const text = `${name} ${id}`.toLowerCase();
  if (text.includes('netflix')) return 'netflix';
  if (text.includes('apple tv') || text.includes('appletv')) return 'appletv';
  if (text.includes('disney')) return 'disney';
  if (text.includes('prime video') || text.includes('amazon prime') || text.includes('.prime')) return 'prime';
  if (text.includes('hulu')) return 'hulu';
  if (text.includes('paramount')) return 'paramount';
  if (text.includes('peacock')) return 'peacock';
  if (text.includes('discovery+') || text.includes('discoveryplus') || text.includes('discovery plus') || text.includes('discovery_plus')) return 'discovery';
  if (text.includes('crunchyroll')) return 'crunchyroll';
  if (text.includes('criterion')) return 'criterion';
  if (text.includes('mubi')) return 'mubi';
  if (/\ba24\b/.test(text)) return 'a24';
  if (/\bhbo\b/.test(text)) return 'hbo';
  if (/\bmax\b/.test(text)) return 'max';
  return undefined;
}

function inferGenreArt(name: string, id: string): { id: GenreArtId; imageUrl: string } | undefined {
  const text = `${name} ${id}`.toLowerCase();
  const find = (artId: GenreArtId) => {
    const item = GENRE_CHARACTER_ART.find((g) => g.id === artId);
    return item ? { id: item.id, imageUrl: item.imageUrl } : undefined;
  };
  if (/\baction\b/.test(text)) return find('action');
  if (/\badventure\b/.test(text)) return find('adventure');
  if (/\banimation\b|\banime\b/.test(text)) return find('animation');
  if (/\bcomedy\b/.test(text)) return find('comedy');
  if (/\bcrime\b|\bnoir\b/.test(text)) return find('crime');
  if (/\bdrama\b/.test(text)) return find('drama');
  if (/\bdocumentar/.test(text)) return find('documentary');
  if (/\bfantasy\b/.test(text)) return find('fantasy');
  if (/\bhistor/.test(text)) return find('historical');
  if (/\bmystery\b|\bdetective\b/.test(text)) return find('mystery');
  if (/\bmusical|\bmusic\b/.test(text)) return find('musicals');
  if (/\bromance\b|\bromantic\b/.test(text)) return find('romance');
  if (/sci[\s-]*fi|science fiction/.test(text)) return find('scifi');
  if (/\bthriller\b|\bsuspense\b/.test(text)) return find('thriller');
  if (/\breality/.test(text)) return find('realitytv');
  if (/\bhorror\b/.test(text)) return find('horror');
  if (/\bwestern\b/.test(text)) return find('western');
  return undefined;
}

export function ManifestImporter({ onImportCovers }: ManifestImporterProps) {
  const [mode, setMode] = useState<'url' | 'json' | 'list'>('url');
  const [manifestUrl, setManifestUrl] = useState('');
  const [rawJson, setRawJson] = useState('');
  const [bulkText, setBulkText] = useState(
    'Criterion Top Picks\nA24 Horror Archive\n4K Dolby Vision Remux\nWeekly Anime Releases\nSci-Fi Masterpieces',
  );
  const [provider, setProvider] = useState<ProviderType>('AIOMetadata');
  const [selectedThemeId, setSelectedThemeId] = useState<string>(THEME_COLLECTIONS[0].id);
  const [selectedRatio, setSelectedRatio] = useState<AspectRatioKey>('poster');
  const [useAiDirection, setUseAiDirection] = useState(false);

  const [loading, setLoading] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [detectedAddonName, setDetectedAddonName] = useState<string | null>(null);
  const [stagedCatalogs, setStagedCatalogs] = useState<ManifestCatalogEntry[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  const handleFetchManifestUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/import-manifest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: manifestUrl }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to fetch manifest.');
      }
      setDetectedAddonName(data.addonName);
      setProvider(data.providerGuess);
      setStagedCatalogs(data.catalogs);
      setSelectedIds(new Set(data.catalogs.map((c: ManifestCatalogEntry) => `${c.type}:${c.id}`)));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to fetch manifest URL.');
    } finally {
      setLoading(false);
    }
  };

  const handleParseRawJson = (jsonInput: string) => {
    setError(null);
    try {
      const parsed = JSON.parse(jsonInput);
      const rawCatalogs = Array.isArray(parsed?.catalogs) ? parsed.catalogs : [];
      if (rawCatalogs.length === 0) {
        throw new Error('No "catalogs" array found inside the JSON payload.');
      }
      const addonName = typeof parsed.name === 'string' ? parsed.name : 'Parsed Manifest';
      const combined = `${addonName} ${parsed.id ?? ''}`.toLowerCase();
      setProvider(combined.includes('stream') ? 'AIOStreams' : 'AIOMetadata');
      setDetectedAddonName(addonName);
      const normalized: ManifestCatalogEntry[] = rawCatalogs
        .slice(0, 80)
        .filter((item: unknown) => Boolean(item && typeof item === 'object'))
        .map((item: Record<string, unknown>, i: number) => ({
          id: typeof item.id === 'string' ? item.id : `catalog.${i + 1}`,
          name:
            typeof item.name === 'string'
              ? item.name
              : typeof item.id === 'string'
                ? item.id
                : `Catalog ${i + 1}`,
          type: typeof item.type === 'string' ? item.type : 'movie',
        }));
      setStagedCatalogs(normalized);
      setSelectedIds(new Set(normalized.map((c) => `${c.type}:${c.id}`)));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Invalid JSON structure.');
    }
  };

  const handleStageBulkList = () => {
    setError(null);
    const lines = bulkText
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);
    if (lines.length === 0) {
      setError('Enter at least one catalog name.');
      return;
    }
    const entries: ManifestCatalogEntry[] = lines.slice(0, 50).map((name) => ({
      id: `${provider.toLowerCase()}.${slugifyFilename(name)}`,
      name,
      type: name.toLowerCase().includes('anime')
        ? 'anime'
        : name.toLowerCase().includes('series') || name.toLowerCase().includes('tv')
          ? 'series'
          : 'movie',
    }));
    setDetectedAddonName(`${provider} Custom List`);
    setStagedCatalogs(entries);
    setSelectedIds(new Set(entries.map((c) => `${c.type}:${c.id}`)));
  };

  const toggleItem = (key: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const handleGenerateCovers = async () => {
    const chosen = stagedCatalogs.filter((c) => selectedIds.has(`${c.type}:${c.id}`));
    if (chosen.length === 0) return;

    setGenerating(true);
    setError(null);

    const theme =
      THEME_COLLECTIONS.find((t) => t.id === selectedThemeId) ?? THEME_COLLECTIONS[0];
    const now = new Date().toISOString();

    let created: CatalogCover[] = chosen.map((entry, idx) => {
      const palette = theme.palettes[idx % theme.palettes.length];
      const mediaType = inferMediaType(`${entry.type} ${entry.name}`);
      const sourceTag = inferSourceTag(entry.id, provider);
      const detectedBrand = inferStreamingBrand(entry.name, entry.id);
      const detectedGenre = detectedBrand ? undefined : inferGenreArt(entry.name, entry.id);
      const isMinimalTheme =
        theme.defaultLayout === 'minimal' || Boolean(detectedBrand) || Boolean(detectedGenre);
      return {
        id: `imp-${slugifyFilename(entry.id)}-${Date.now()}-${idx}`,
        catalogId: entry.id,
        title: entry.name,
        subtitle: isMinimalTheme ? '' : `${provider} · ${sourceTag}`,
        provider,
        mediaType,
        group: detectedBrand ? 'Streaming' : detectedGenre ? 'Genres' : 'Imported',
        sourceTag,
        aspectRatio: detectedGenre ? 'poster' : selectedRatio,
        updatedAt: now,
        design: {
          colors: ['#000000', '#000000', '#000000'] as [string, string, string],
          textColor: palette.textColor || '#FFFFFF',
          gradientMode: theme.defaultGradientMode,
          angle: 130 + ((idx * 23) % 60),
          focalX: 50,
          focalY: 48,
          grainIntensity: detectedBrand ? 0 : detectedGenre ? 10 : theme.defaultGrain,
          grainStyle: theme.defaultGrainStyle,
          layout: 'minimal',
          fontStyle: theme.defaultFont,
          titleScale: detectedBrand ? 1 : 1.06,
          uppercaseTitle: false,
          showFrame: false,
          showMetadata: false,
          showSubtitle: false,
          vignette: detectedGenre ? 12 : 0,
          emblem: 'none',
          brandLogo: detectedBrand,
          customImageUrl: detectedGenre?.imageUrl,
          customImageOpacity: detectedGenre ? 100 : undefined,
          customImageBlend: detectedGenre ? 'oled-poster' : undefined,
          genreArtId: detectedGenre?.id,
          seed: 500 + idx * 37,
        },
      };
    });

    if (useAiDirection) {
      try {
        const res = await fetch('/api/ai/art-direct', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            moodPrompt: `${theme.name} — ${theme.description}`,
            catalogs: created.map((c) => ({
              id: c.id,
              title: c.title,
              provider: c.provider,
              mediaType: c.mediaType,
            })),
          }),
        });
        if (res.ok) {
          const data = await res.json();
          const map = new Map<string, Record<string, unknown>>();
          for (const item of data.designs ?? []) {
            if (item?.id) map.set(String(item.id), item);
          }
          created = created.map((cover) => {
            const ai = map.get(cover.id) as
              | {
                  colors?: [string, string, string];
                  textColor?: string;
                  gradientMode?: CatalogCover['design']['gradientMode'];
                  grainIntensity?: number;
                  grainStyle?: CatalogCover['design']['grainStyle'];
                  emblem?: EmblemType;
                  subtitle?: string;
                  focalX?: number;
                  focalY?: number;
                }
              | undefined;
            if (!ai) return cover;
            return {
              ...cover,
              subtitle: ai.subtitle || cover.subtitle,
              design: {
                ...cover.design,
                colors: ai.colors ?? cover.design.colors,
                textColor: ai.textColor ?? cover.design.textColor,
                gradientMode: ai.gradientMode ?? cover.design.gradientMode,
                grainIntensity: ai.grainIntensity ?? cover.design.grainIntensity,
                grainStyle: ai.grainStyle ?? cover.design.grainStyle,
                emblem: ai.emblem ?? cover.design.emblem,
                focalX: ai.focalX ?? cover.design.focalX,
                focalY: ai.focalY ?? cover.design.focalY,
              },
            };
          });
        }
      } catch {
        // Proceed with curated theme palettes if AI call fails
      }
    }

    setGenerating(false);
    onImportCovers(created);
  };

  return (
    <div className="mx-auto max-w-[1200px] px-6 py-10">
      <div className="mb-8 border-b border-zinc-800/80 pb-6">
        <p className="text-xs font-medium text-zinc-400">Stremio · AIOMetadata · AIOStreams</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-zinc-50">
          Import Manifest &amp; Generate Catalog Covers
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-zinc-400">
          Connect an AIOMetadata or AIOStreams <span className="font-mono text-zinc-300">manifest.json</span>{' '}
          URL, paste raw config JSON, or enter a list of catalog names to automatically generate a
          visually unified set of film-grain covers.
        </p>
      </div>

      {/* Intake Mode Switcher */}
      <div className="mb-8 inline-flex items-center gap-1 rounded-lg bg-zinc-900 p-1">
        <button
          type="button"
          onClick={() => {
            setMode('url');
            setError(null);
          }}
          className={`inline-flex items-center gap-2 rounded-md px-4 py-2 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
            mode === 'url' ? 'bg-zinc-100 text-zinc-950' : 'text-zinc-400 hover:text-zinc-100'
          }`}
        >
          <Globe className="h-3.5 w-3.5" />
          Manifest URL
        </button>
        <button
          type="button"
          onClick={() => {
            setMode('json');
            setError(null);
          }}
          className={`inline-flex items-center gap-2 rounded-md px-4 py-2 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
            mode === 'json' ? 'bg-zinc-100 text-zinc-950' : 'text-zinc-400 hover:text-zinc-100'
          }`}
        >
          <FileJson className="h-3.5 w-3.5" />
          Paste JSON
        </button>
        <button
          type="button"
          onClick={() => {
            setMode('list');
            setError(null);
          }}
          className={`inline-flex items-center gap-2 rounded-md px-4 py-2 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
            mode === 'list' ? 'bg-zinc-100 text-zinc-950' : 'text-zinc-400 hover:text-zinc-100'
          }`}
        >
          <ListPlus className="h-3.5 w-3.5" />
          Bulk Catalog List
        </button>
      </div>

      <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
        {/* Left: Input Source */}
        <div className="space-y-6 lg:col-span-7">
          {mode === 'url' && (
            <form
              onSubmit={handleFetchManifestUrl}
              className="space-y-4 rounded-xl border border-zinc-800/90 bg-[#111114] p-6"
            >
              <div>
                <label className="block text-sm font-medium text-zinc-100">
                  Stremio Addon Manifest URL
                </label>
                <p className="mt-1 text-xs text-zinc-400">
                  Accepts public <span className="font-mono text-zinc-300">https://</span> or{' '}
                  <span className="font-mono text-zinc-300">stremio://</span> manifest URLs from
                  AIOMetadata (Omni, ElfHosted, Midnight) or AIOStreams.
                </p>
              </div>
              <div className="flex flex-col gap-3 sm:flex-row">
                <input
                  type="text"
                  value={manifestUrl}
                  onChange={(e) => setManifestUrl(e.target.value)}
                  placeholder="https://aiometadata.elfhosted.com/stremio/<uuid>/manifest.json"
                  className="flex-1 rounded-lg border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 font-mono text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-zinc-500 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={loading || !manifestUrl.trim()}
                  className="rounded-lg bg-zinc-100 px-5 py-2.5 text-xs font-semibold text-zinc-950 hover:bg-white transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                >
                  {loading ? 'Fetching...' : 'Fetch Catalogs'}
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-3 pt-1 text-xs text-zinc-500">
                <span>Try a sample payload instead:</span>
                <button
                  type="button"
                  onClick={() => {
                    setMode('json');
                    setRawJson(SAMPLE_AIOMETADATA_MANIFEST);
                    handleParseRawJson(SAMPLE_AIOMETADATA_MANIFEST);
                  }}
                  className="text-zinc-300 underline-offset-4 hover:underline cursor-pointer"
                >
                  Sample AIOMetadata Manifest
                </button>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={() => {
                    setMode('json');
                    setRawJson(SAMPLE_AIOSTREAMS_MANIFEST);
                    handleParseRawJson(SAMPLE_AIOSTREAMS_MANIFEST);
                  }}
                  className="text-zinc-300 underline-offset-4 hover:underline cursor-pointer"
                >
                  Sample AIOStreams Manifest
                </button>
              </div>
            </form>
          )}

          {mode === 'json' && (
            <div className="space-y-4 rounded-xl border border-zinc-800/90 bg-[#111114] p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-sm font-medium text-zinc-100">
                  Raw manifest.json Payload
                </label>
                <div className="flex items-center gap-3 text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      setRawJson(SAMPLE_AIOMETADATA_MANIFEST);
                      handleParseRawJson(SAMPLE_AIOMETADATA_MANIFEST);
                    }}
                    className="text-zinc-400 hover:text-zinc-100 cursor-pointer"
                  >
                    Load AIOMetadata Sample
                  </button>
                  <span className="text-zinc-700" aria-hidden="true">
                    ·
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setRawJson(SAMPLE_AIOSTREAMS_MANIFEST);
                      handleParseRawJson(SAMPLE_AIOSTREAMS_MANIFEST);
                    }}
                    className="text-zinc-400 hover:text-zinc-100 cursor-pointer"
                  >
                    Load AIOStreams Sample
                  </button>
                </div>
              </div>
              <textarea
                rows={10}
                value={rawJson}
                onChange={(e) => setRawJson(e.target.value)}
                placeholder='{ "name": "AIOMetadata", "catalogs": [ { "id": "tmdb.trending", "type": "movie", "name": "Trending" } ] }'
                className="w-full rounded-lg border border-zinc-800 bg-zinc-950 p-3.5 font-mono text-xs text-zinc-200 placeholder:text-zinc-600 focus:border-zinc-500 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => handleParseRawJson(rawJson)}
                disabled={!rawJson.trim()}
                className="rounded-lg bg-zinc-100 px-5 py-2 text-xs font-semibold text-zinc-950 hover:bg-white transition-colors cursor-pointer disabled:opacity-50"
              >
                Parse Manifest JSON
              </button>
            </div>
          )}

          {mode === 'list' && (
            <div className="space-y-4 rounded-xl border border-zinc-800/90 bg-[#111114] p-6">
              <div className="flex items-center justify-between gap-4">
                <label className="text-sm font-medium text-zinc-100">
                  One Catalog Title Per Line
                </label>
                <select
                  value={provider}
                  onChange={(e) => setProvider(e.target.value as ProviderType)}
                  className="rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-xs text-zinc-200"
                >
                  <option value="AIOMetadata">AIOMetadata</option>
                  <option value="AIOStreams">AIOStreams</option>
                  <option value="Custom">Custom Library</option>
                </select>
              </div>
              <textarea
                rows={8}
                value={bulkText}
                onChange={(e) => setBulkText(e.target.value)}
                className="w-full rounded-lg border border-zinc-800 bg-zinc-950 p-3.5 text-sm text-zinc-100 focus:border-zinc-500 focus:outline-none"
              />
              <button
                type="button"
                onClick={handleStageBulkList}
                className="rounded-lg bg-zinc-100 px-5 py-2 text-xs font-semibold text-zinc-950 hover:bg-white transition-colors cursor-pointer"
              >
                Stage Catalogs for Generation
              </button>
            </div>
          )}

          {error && (
            <div className="rounded-lg border border-rose-500/30 bg-rose-950/30 px-4 py-3 text-xs text-rose-200">
              {error}
            </div>
          )}

          {/* Staged Catalogs Preview Table */}
          {stagedCatalogs.length > 0 && (
            <div className="rounded-xl border border-zinc-800/90 bg-[#111114] overflow-hidden">
              <div className="flex items-center justify-between border-b border-zinc-800 px-5 py-3.5">
                <div>
                  <h2 className="text-sm font-semibold text-zinc-100">{detectedAddonName}</h2>
                  <p className="text-xs text-zinc-400 tabular-nums">
                    {selectedIds.size} of {stagedCatalogs.length} catalogs selected · {provider}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (selectedIds.size === stagedCatalogs.length) {
                      setSelectedIds(new Set());
                    } else {
                      setSelectedIds(new Set(stagedCatalogs.map((c) => `${c.type}:${c.id}`)));
                    }
                  }}
                  className="text-xs text-zinc-300 hover:text-white cursor-pointer"
                >
                  {selectedIds.size === stagedCatalogs.length ? 'Clear All' : 'Select All'}
                </button>
              </div>
              <div className="max-h-[340px] divide-y divide-zinc-800/70 overflow-y-auto">
                {stagedCatalogs.map((cat) => {
                  const key = `${cat.type}:${cat.id}`;
                  const checked = selectedIds.has(key);
                  return (
                    <label
                      key={key}
                      className="flex items-center justify-between gap-4 px-5 py-3 hover:bg-zinc-900/60 cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleItem(key)}
                          className="h-4 w-4 rounded border-zinc-700 bg-zinc-900 accent-zinc-100"
                        />
                        <div className="min-w-0">
                          <div className="truncate text-sm font-medium text-zinc-100">
                            {cat.name}
                          </div>
                          <div className="truncate font-mono text-xs text-zinc-500">{cat.id}</div>
                        </div>
                      </div>
                      <span className="text-xs text-zinc-400 shrink-0">{cat.type}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Right: Visual Style Preset & Generate Action */}
        <div className="space-y-6 lg:col-span-5">
          <div className="space-y-5 rounded-xl border border-zinc-800/90 bg-[#111114] p-6">
            <h2 className="text-sm font-semibold text-zinc-100">Generation Preset</h2>

            <div className="space-y-2">
              <span className="block text-xs text-zinc-400">Film-Grain Collection Style</span>
              <div className="grid grid-cols-1 gap-2">
                {THEME_COLLECTIONS.map((theme) => {
                  const active = theme.id === selectedThemeId;
                  return (
                    <button
                      key={theme.id}
                      type="button"
                      onClick={() => setSelectedThemeId(theme.id)}
                      className={`flex items-center justify-between gap-3 rounded-lg border px-3.5 py-2.5 text-left transition-colors cursor-pointer ${
                        active
                          ? 'border-zinc-200 bg-zinc-900 text-zinc-50'
                          : 'border-zinc-800/80 bg-zinc-950/60 text-zinc-300 hover:border-zinc-700'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold">{theme.name}</div>
                        <div className="truncate text-[11px] text-zinc-500">
                          {theme.defaultLayout} · {theme.defaultGrainStyle} grain
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        {theme.palettes.slice(0, 4).map((p, i) => (
                          <span
                            key={i}
                            className="h-4 w-4 rounded-full ring-1 ring-white/15"
                            style={{
                              background: `linear-gradient(135deg, ${p.colors[0]}, ${p.colors[2]})`,
                            }}
                          />
                        ))}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <span className="block text-xs text-zinc-400">Target Aspect Ratio</span>
              <div className="grid grid-cols-2 gap-2">
                {(Object.keys(ASPECT_RATIOS) as AspectRatioKey[]).map((key) => {
                  const spec = ASPECT_RATIOS[key];
                  const active = selectedRatio === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setSelectedRatio(key)}
                      className={`rounded-lg border px-3 py-2 text-left transition-colors cursor-pointer ${
                        active
                          ? 'border-zinc-200 bg-zinc-900 text-zinc-50'
                          : 'border-zinc-800 bg-zinc-950/60 text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      <div className="text-xs font-medium">
                        {spec.label}{' '}
                        <span className="font-mono text-[11px] opacity-70">{spec.ratioText}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <label className="flex items-start gap-3 rounded-lg border border-zinc-800 bg-zinc-950/70 p-3.5 cursor-pointer">
              <input
                type="checkbox"
                checked={useAiDirection}
                onChange={(e) => setUseAiDirection(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-zinc-700 bg-zinc-900 accent-amber-400"
              />
              <div>
                <div className="flex items-center gap-1.5 text-xs font-medium text-zinc-100">
                  <Sparkles className="h-3.5 w-3.5 text-amber-400" />
                  AI-Curated Color Harmony
                </div>
                <p className="mt-0.5 text-[11px] leading-relaxed text-zinc-400">
                  Let Gemini assign bespoke color moods, lighting focal points, and emblems per
                  catalog title automatically.
                </p>
              </div>
            </label>

            <button
              type="button"
              onClick={handleGenerateCovers}
              disabled={selectedIds.size === 0 || generating}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-zinc-100 px-4 py-3 text-xs font-semibold text-zinc-950 hover:bg-white transition-colors cursor-pointer disabled:opacity-40"
            >
              <Check className="h-4 w-4" />
              {generating
                ? 'Generating Catalog Covers...'
                : `Generate ${selectedIds.size || 0} Catalog Covers`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
