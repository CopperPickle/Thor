import { useMemo, useState } from 'react';
import JSZip from 'jszip';
import {
  Check,
  CloudUpload,
  Code2,
  Copy,
  Download,
  FileSpreadsheet,
  FolderArchive,
  Link2,
  Loader2,
  RotateCcw,
  Search,
  Sparkles,
  Upload,
} from 'lucide-react';
import { slugifyFilename } from '../data/presets';
import type { CatalogCover, CatalogGroup, EmblemType, ProviderType } from '../types/cover';
import { buildDynamicCoverUrl, renderCoverToBlob } from '../utils/coverRenderer';
import { getCachedPublicCoverUrl, publishCoverToPublicUrl } from '../utils/publicCoverUrls';
import { CoverCanvas } from './CoverCanvas';

interface AutomationHubProps {
  covers: CatalogCover[];
  onUpdateCovers: (updated: CatalogCover[]) => void;
  onResetDefaults: () => void;
}

const MOOD_PRESETS = [
  'Moody Scandinavian cinema with deep fjord blues, charcoal ink, and subtle warm tungsten grain',
  'Warm 1970s Criterion darkroom prints in ochre, vermilion, espresso shadow, and soft 16mm stock',
  'Architectural Swiss monograph with obsidian black, brushed titanium, and focused cobalt light',
  'Muted botanical gallery paper with forest moss, dusty sage, mineral bone, and matte texture',
];

type UrlGroupFilter = 'All' | CatalogGroup;
type UrlSourceMode = 'public' | 'app-png' | 'app-svg';

const URL_GROUP_TABS: UrlGroupFilter[] = [
  'All',
  'Genres',
  'Streaming',
  'OLED Black',
  'Discovery',
  'Anime',
  'Curated',
  'Quality & Streams',
  'Imported',
];

export function AutomationHub({
  covers,
  onUpdateCovers,
  onResetDefaults,
}: AutomationHubProps) {
  const [urlGroup, setUrlGroup] = useState<UrlGroupFilter>('All');
  const [urlSearch, setUrlSearch] = useState('');
  const [urlMode, setUrlMode] = useState<UrlSourceMode>('public');
  const [publishTick, setPublishTick] = useState(0);
  const [publishingRowId, setPublishingRowId] = useState<string | null>(null);
  const [bulkPublishProgress, setBulkPublishProgress] = useState<{
    current: number;
    total: number;
  } | null>(null);
  const [publishError, setPublishError] = useState<string | null>(null);
  const [copiedRowId, setCopiedRowId] = useState<string | null>(null);
  const [copiedBulk, setCopiedBulk] = useState<'labeled' | 'plain' | 'json' | null>(null);

  const [aiMood, setAiMood] = useState(MOOD_PRESETS[0]);
  const [aiScope, setAiScope] = useState<'all' | ProviderType>('all');
  const [aiRunning, setAiRunning] = useState(false);
  const [aiStatus, setAiStatus] = useState<string | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);

  const [exportFormat, setExportFormat] = useState<'image/png' | 'image/webp'>('image/png');
  const [namingMode, setNamingMode] = useState<'catalogId' | 'slug'>('catalogId');
  const [groupByProvider, setGroupByProvider] = useState(true);
  const [zipProgress, setZipProgress] = useState<{ current: number; total: number } | null>(null);

  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const importedCount = covers.filter((c) => c.group === 'Imported').length;

  const filteredUrlEntries = useMemo(() => {
    void publishTick;
    const query = urlSearch.trim().toLowerCase();
    return covers
      .filter((cover) => {
        if (urlGroup !== 'All' && cover.group !== urlGroup) return false;
        if (!query) return true;
        return (
          cover.title.toLowerCase().includes(query) ||
          cover.catalogId.toLowerCase().includes(query) ||
          cover.group.toLowerCase().includes(query)
        );
      })
      .map((cover) => {
        const publicPngUrl = getCachedPublicCoverUrl(cover);
        const appPngUrl = buildDynamicCoverUrl(cover, origin, 'png');
        const appSvgUrl = buildDynamicCoverUrl(cover, origin, 'svg');
        const activeUrl =
          urlMode === 'public'
            ? (publicPngUrl ?? '')
            : urlMode === 'app-png'
              ? appPngUrl
              : appSvgUrl;
        return {
          cover,
          publicPngUrl,
          pngUrl: publicPngUrl ?? appPngUrl,
          appPngUrl,
          svgUrl: appSvgUrl,
          activeUrl,
        };
      });
  }, [covers, origin, publishTick, urlGroup, urlMode, urlSearch]);

  const unpublishedEntries = useMemo(
    () => filteredUrlEntries.filter((entry) => !entry.publicPngUrl),
    [filteredUrlEntries],
  );

  const buildCoverMapJson = (resolvedMap?: Map<string, string>) =>
    JSON.stringify(
      {
        generatedBy: 'Odin OLED Cover Pack',
        generatedAt: new Date().toISOString(),
        count: filteredUrlEntries.length,
        catalogs: filteredUrlEntries.map(({ cover, publicPngUrl, appPngUrl, svgUrl }) => {
          const ext = exportFormat === 'image/png' ? 'png' : 'webp';
          const baseName =
            namingMode === 'catalogId'
              ? slugifyFilename(cover.catalogId)
              : slugifyFilename(cover.title);
          const folder = groupByProvider ? `${cover.provider.toLowerCase()}/` : '';
          const finalPublicUrl = resolvedMap?.get(cover.id) ?? publicPngUrl;
          const coverUrl =
            urlMode === 'public'
              ? (finalPublicUrl ?? appPngUrl)
              : urlMode === 'app-png'
                ? appPngUrl
                : svgUrl;
          return {
            catalogId: cover.catalogId,
            title: cover.title,
            group: cover.group,
            provider: cover.provider,
            type: cover.mediaType,
            aspectRatio: cover.aspectRatio,
            file: `${folder}${baseName}.${ext}`,
            coverUrl,
            pngUrl: finalPublicUrl ?? appPngUrl,
            svgUrl,
          };
        }),
      },
      null,
      2,
    );

  const coverMapJson = useMemo(
    () => buildCoverMapJson(),
    [exportFormat, filteredUrlEntries, groupByProvider, namingMode, urlMode],
  );

  const ensurePublicUrlsPublished = async (
    entries: typeof filteredUrlEntries,
  ): Promise<Map<string, string>> => {
    const resolved = new Map<string, string>();
    const missing = entries.filter((entry) => !entry.publicPngUrl);
    for (const entry of entries) {
      if (entry.publicPngUrl) {
        resolved.set(entry.cover.id, entry.publicPngUrl);
      }
    }
    if (missing.length === 0) return resolved;

    setPublishError(null);
    setBulkPublishProgress({ current: 0, total: missing.length });
    try {
      for (let i = 0; i < missing.length; i++) {
        const entry = missing[i];
        const url = await publishCoverToPublicUrl(entry.cover);
        resolved.set(entry.cover.id, url);
        setBulkPublishProgress({ current: i + 1, total: missing.length });
      }
      setPublishTick((t) => t + 1);
    } finally {
      setBulkPublishProgress(null);
    }
    return resolved;
  };

  const handlePublishMissing = async () => {
    if (unpublishedEntries.length === 0 || bulkPublishProgress) return;
    try {
      await ensurePublicUrlsPublished(filteredUrlEntries);
    } catch (err: unknown) {
      setPublishError(err instanceof Error ? err.message : 'Failed to publish custom cover URLs.');
    }
  };

  const handleCopySingleUrl = async (cover: CatalogCover, currentUrl: string) => {
    setPublishError(null);
    let urlToCopy = currentUrl;
    if (urlMode === 'public' && !urlToCopy) {
      setPublishingRowId(cover.id);
      try {
        urlToCopy = await publishCoverToPublicUrl(cover);
        setPublishTick((t) => t + 1);
      } catch (err: unknown) {
        setPublishError(err instanceof Error ? err.message : 'Failed to publish cover URL.');
        return;
      } finally {
        setPublishingRowId((prev) => (prev === cover.id ? null : prev));
      }
    }
    await navigator.clipboard.writeText(urlToCopy);
    setCopiedRowId(cover.id);
    setTimeout(() => setCopiedRowId((prev) => (prev === cover.id ? null : prev)), 1600);
  };

  const handleCopyBulk = async (mode: 'labeled' | 'plain' | 'json') => {
    setPublishError(null);
    let resolvedPublic: Map<string, string> | undefined;
    if (urlMode === 'public' && unpublishedEntries.length > 0) {
      try {
        resolvedPublic = await ensurePublicUrlsPublished(filteredUrlEntries);
      } catch (err: unknown) {
        setPublishError(err instanceof Error ? err.message : 'Failed to publish custom cover URLs.');
        return;
      }
    }

    const resolveActive = (entry: (typeof filteredUrlEntries)[number]) => {
      if (urlMode === 'public') {
        return resolvedPublic?.get(entry.cover.id) ?? entry.publicPngUrl ?? entry.appPngUrl;
      }
      return entry.activeUrl;
    };

    let text = '';
    if (mode === 'labeled') {
      text = filteredUrlEntries
        .map((entry) => `${entry.cover.title} (${entry.cover.catalogId}): ${resolveActive(entry)}`)
        .join('\n');
    } else if (mode === 'plain') {
      text = filteredUrlEntries.map((entry) => resolveActive(entry)).join('\n');
    } else {
      text = buildCoverMapJson(resolvedPublic);
    }
    await navigator.clipboard.writeText(text);
    setCopiedBulk(mode);
    setTimeout(() => setCopiedBulk((prev) => (prev === mode ? null : prev)), 1800);
  };

  const handleDownloadCsv = async () => {
    setPublishError(null);
    let resolvedPublic: Map<string, string> | undefined;
    if (urlMode === 'public' && unpublishedEntries.length > 0) {
      try {
        resolvedPublic = await ensurePublicUrlsPublished(filteredUrlEntries);
      } catch (err: unknown) {
        setPublishError(err instanceof Error ? err.message : 'Failed to publish custom cover URLs.');
        return;
      }
    }
    const escapeCsv = (val: string) => `"${val.replace(/"/g, '""')}"`;
    const rows = [
      ['Title', 'Catalog ID', 'Group', 'Aspect Ratio', 'Public PNG URL', 'App SVG URL'].join(','),
      ...filteredUrlEntries.map(({ cover, publicPngUrl, appPngUrl, svgUrl }) => {
        const png = resolvedPublic?.get(cover.id) ?? publicPngUrl ?? appPngUrl;
        return [
          escapeCsv(cover.title),
          escapeCsv(cover.catalogId),
          escapeCsv(cover.group),
          escapeCsv(cover.aspectRatio),
          escapeCsv(png),
          escapeCsv(svgUrl),
        ].join(',');
      }),
    ];
    const blob = new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `odin-oled-cover-urls-${filteredUrlEntries.length}.csv`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  };

  const handleBatchAiArtDirect = async (e: React.FormEvent) => {
    e.preventDefault();
    const targets = aiScope === 'all' ? covers : covers.filter((c) => c.provider === aiScope);
    if (targets.length === 0) return;

    setAiRunning(true);
    setAiError(null);
    setAiStatus(`Art-directing ${targets.length} catalog covers...`);

    try {
      const res = await fetch('/api/ai/art-direct', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          moodPrompt: aiMood,
          catalogs: targets.map((c) => ({
            id: c.id,
            title: c.title,
            provider: c.provider,
            mediaType: c.mediaType,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'AI batch generation failed.');
      }

      const designMap = new Map<string, Record<string, unknown>>();
      for (const item of data.designs ?? []) {
        if (item?.id) designMap.set(String(item.id), item);
      }

      const nextCovers = covers.map((cover) => {
        const ai = designMap.get(cover.id) as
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
          updatedAt: new Date().toISOString(),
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
            seed: Math.floor(Math.random() * 9999),
          },
        };
      });

      onUpdateCovers(nextCovers);
      setAiStatus(`Updated ${designMap.size} covers with bespoke AI film-grain palettes.`);
    } catch (err: unknown) {
      setAiError(err instanceof Error ? err.message : 'Batch AI generation failed.');
      setAiStatus(null);
    } finally {
      setAiRunning(false);
    }
  };

  const handleDownloadZipPack = async () => {
    if (covers.length === 0 || zipProgress) return;
    setZipProgress({ current: 0, total: covers.length });
    try {
      const zip = new JSZip();
      const ext = exportFormat === 'image/png' ? 'png' : 'webp';

      for (let i = 0; i < covers.length; i++) {
        const cover = covers[i];
        const blob = await renderCoverToBlob(cover, exportFormat);
        const baseName =
          namingMode === 'catalogId'
            ? slugifyFilename(cover.catalogId)
            : slugifyFilename(cover.title);
        const path = groupByProvider
          ? `${cover.provider.toLowerCase()}/${baseName}.${ext}`
          : `${baseName}.${ext}`;
        zip.file(path, blob);
        setZipProgress({ current: i + 1, total: covers.length });
      }

      zip.file('catalog-covers-manifest.json', coverMapJson);
      const archive = await zip.generateAsync({ type: 'blob' });
      const url = URL.createObjectURL(archive);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `odin-oled-cover-pack-${covers.length}.zip`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
    } finally {
      setZipProgress(null);
    }
  };

  const handleBackupWorkspace = () => {
    const blob = new Blob([JSON.stringify(covers, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'odin-oled-cover-pack-backup.json';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  };

  const handleRestoreWorkspace = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (Array.isArray(parsed) && parsed.length > 0 && parsed[0]?.design?.colors) {
          onUpdateCovers(parsed as CatalogCover[]);
          setAiStatus(`Restored ${parsed.length} covers from backup.`);
        }
      } catch {
        setAiError('Could not read workspace backup JSON.');
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="mx-auto max-w-[1280px] px-6 py-10 space-y-12">
      <div className="border-b border-zinc-800/80 pb-6">
        <p className="text-xs font-medium text-zinc-400">
          Public Direct PNG URLs · Batch ZIP Export · JSON Feed
        </p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-zinc-50">
          AIOMetadata Cover URLs &amp; Export Pipeline
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-zinc-400">
          Every cover uses a public, unauthenticated direct{' '}
          <span className="font-mono text-zinc-200">.png</span> CDN link ready to paste straight
          into AIOMetadata catalog poster fields, Stremio, or Omni.
        </p>
      </div>

      {/* Section 1: Complete AIOMetadata Direct Cover URL Directory */}
      <section className="space-y-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <h2 className="text-base font-semibold text-zinc-100">
              01. Public Direct Cover URLs for AIOMetadata ({filteredUrlEntries.length})
            </h2>
            <p className="mt-1 text-xs text-zinc-400">
              {urlMode === 'public'
                ? 'Public direct PNG image links — no login wall, CORS-enabled, ready to paste directly into AIOMetadata.'
                : 'Self-hosted app server endpoints (only reachable by external apps after publishing to a public URL).'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 rounded-lg bg-zinc-900 p-1">
              {(
                [
                  { id: 'public', label: 'Public PNG' },
                  { id: 'app-png', label: 'App PNG' },
                  { id: 'app-svg', label: 'App SVG' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setUrlMode(opt.id)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    urlMode === opt.id
                      ? 'bg-zinc-100 text-zinc-950'
                      : 'text-zinc-400 hover:text-zinc-100'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {urlMode === 'public' && unpublishedEntries.length > 0 && (
              <button
                type="button"
                onClick={handlePublishMissing}
                disabled={bulkPublishProgress !== null}
                className="inline-flex items-center gap-1.5 rounded-lg bg-amber-400 px-3 py-2 text-xs font-semibold text-zinc-950 hover:bg-amber-300 transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60"
              >
                {bulkPublishProgress ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <CloudUpload className="h-3.5 w-3.5" />
                )}
                {bulkPublishProgress
                  ? `Publishing ${bulkPublishProgress.current}/${bulkPublishProgress.total}...`
                  : `Publish Custom (${unpublishedEntries.length})`}
              </button>
            )}

            <button
              type="button"
              onClick={() => handleCopyBulk('labeled')}
              disabled={bulkPublishProgress !== null}
              className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-100 px-3.5 py-2 text-xs font-semibold text-zinc-950 hover:bg-white transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60"
            >
              {copiedBulk === 'labeled' ? (
                <Check className="h-3.5 w-3.5 text-emerald-700" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              {copiedBulk === 'labeled'
                ? 'Copied All'
                : `Copy All (${filteredUrlEntries.length})`}
            </button>

            <button
              type="button"
              onClick={() => handleCopyBulk('plain')}
              disabled={bulkPublishProgress !== null}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs font-medium text-zinc-200 hover:bg-zinc-800 transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60"
            >
              {copiedBulk === 'plain' ? (
                <Check className="h-3.5 w-3.5 text-emerald-400" />
              ) : (
                <Link2 className="h-3.5 w-3.5" />
              )}
              {copiedBulk === 'plain' ? 'Copied URLs' : 'Copy Plain URLs'}
            </button>

            <button
              type="button"
              onClick={() => handleCopyBulk('json')}
              disabled={bulkPublishProgress !== null}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs font-medium text-zinc-200 hover:bg-zinc-800 transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60"
            >
              {copiedBulk === 'json' ? (
                <Check className="h-3.5 w-3.5 text-emerald-400" />
              ) : (
                <Code2 className="h-3.5 w-3.5" />
              )}
              {copiedBulk === 'json' ? 'Copied JSON' : 'Copy JSON'}
            </button>

            <button
              type="button"
              onClick={handleDownloadCsv}
              disabled={bulkPublishProgress !== null}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs font-medium text-zinc-200 hover:bg-zinc-800 transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              CSV
            </button>
          </div>
        </div>

        {publishError && (
          <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-300">
            {publishError}
          </div>
        )}

        {/* Group Filter Tabs & Search */}
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-1 overflow-x-auto pb-1 md:pb-0">
            {URL_GROUP_TABS.filter((tab) => tab !== 'Imported' || importedCount > 0).map((tab) => {
              const active = urlGroup === tab;
              return (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setUrlGroup(tab)}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-zinc-100 text-zinc-950'
                      : 'text-zinc-400 hover:bg-zinc-900 hover:text-zinc-100'
                  }`}
                >
                  {tab}
                </button>
              );
            })}
          </div>

          <div className="relative w-full md:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
            <input
              type="text"
              value={urlSearch}
              onChange={(e) => setUrlSearch(e.target.value)}
              placeholder="Filter cover or catalog ID..."
              className="w-full rounded-lg border border-zinc-800 bg-zinc-950 py-1.5 pl-9 pr-3 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-zinc-600 focus:outline-none"
            />
          </div>
        </div>

        {/* All Cover URLs List */}
        <div className="overflow-hidden rounded-xl border border-zinc-800/90 bg-[#111114]">
          <div className="max-h-[560px] divide-y divide-zinc-800/70 overflow-y-auto">
            {filteredUrlEntries.map(({ cover, activeUrl }) => {
              const copied = copiedRowId === cover.id;
              const publishing = publishingRowId === cover.id;
              const needsPublish = urlMode === 'public' && !activeUrl;
              return (
                <div
                  key={cover.id}
                  className="flex flex-col gap-3 px-4 py-3 hover:bg-zinc-900/50 transition-colors sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex min-w-0 items-center gap-3.5">
                    <div className="w-10 shrink-0 overflow-hidden rounded ring-1 ring-white/15 bg-black">
                      <CoverCanvas cover={cover} resolution="thumb" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-sm font-medium text-zinc-100">
                          {cover.title}
                        </span>
                        <span className="text-[11px] text-zinc-500 shrink-0">{cover.group}</span>
                      </div>
                      <div className="truncate font-mono text-[11px] text-zinc-500">
                        {cover.catalogId}
                      </div>
                    </div>
                  </div>

                  <div className="flex min-w-0 flex-1 items-center justify-end gap-2 sm:max-w-[60%]">
                    <input
                      type="text"
                      readOnly
                      value={
                        needsPublish
                          ? 'Edited/custom cover — click Publish & Copy to generate public PNG URL'
                          : activeUrl
                      }
                      onFocus={(e) => {
                        if (!needsPublish) e.currentTarget.select();
                      }}
                      aria-label={`${cover.title} cover URL`}
                      className={`w-full min-w-0 rounded-md border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 font-mono text-[11px] focus:border-zinc-600 focus:outline-none ${
                        needsPublish ? 'text-zinc-500 italic' : 'text-zinc-300'
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => handleCopySingleUrl(cover, activeUrl)}
                      disabled={publishing || bulkPublishProgress !== null}
                      className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-100 hover:text-zinc-950 transition-colors cursor-pointer disabled:opacity-60"
                    >
                      {publishing ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : copied ? (
                        <Check className="h-3.5 w-3.5 text-emerald-500" />
                      ) : needsPublish ? (
                        <CloudUpload className="h-3.5 w-3.5" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      {publishing
                        ? 'Publishing...'
                        : copied
                          ? 'Copied'
                          : needsPublish
                            ? 'Publish & Copy'
                            : 'Copy'}
                    </button>
                  </div>
                </div>
              );
            })}
            {filteredUrlEntries.length === 0 && (
              <div className="px-6 py-12 text-center text-xs text-zinc-500">
                No covers match your filter.
              </div>
            )}
          </div>
        </div>
      </section>

      <hr className="border-zinc-800/80" />

      {/* Section 2: Batch ZIP Export */}
      <section className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        <div className="lg:col-span-4 space-y-2">
          <h2 className="text-base font-semibold text-zinc-100">02. Batch Cover Pack Export</h2>
          <p className="text-sm leading-relaxed text-zinc-400">
            Render every cover in your library at full 2K resolution and package them into a ZIP
            archive along with a structured{' '}
            <span className="font-mono text-zinc-300">catalog-covers-manifest.json</span> map.
          </p>
        </div>

        <div className="space-y-5 rounded-xl border border-zinc-800/90 bg-[#111114] p-6 lg:col-span-8">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <span className="block text-xs text-zinc-400">Image Format</span>
              <div className="grid grid-cols-2 gap-1.5 rounded-lg bg-zinc-950 p-1">
                <button
                  type="button"
                  onClick={() => setExportFormat('image/png')}
                  className={`rounded-md py-2 text-xs font-medium transition-colors cursor-pointer ${
                    exportFormat === 'image/png'
                      ? 'bg-zinc-100 text-zinc-950'
                      : 'text-zinc-400 hover:text-zinc-100'
                  }`}
                >
                  Lossless PNG
                </button>
                <button
                  type="button"
                  onClick={() => setExportFormat('image/webp')}
                  className={`rounded-md py-2 text-xs font-medium transition-colors cursor-pointer ${
                    exportFormat === 'image/webp'
                      ? 'bg-zinc-100 text-zinc-950'
                      : 'text-zinc-400 hover:text-zinc-100'
                  }`}
                >
                  Compact WebP
                </button>
              </div>
            </div>

            <div className="space-y-2">
              <span className="block text-xs text-zinc-400">Filename Convention</span>
              <div className="grid grid-cols-2 gap-1.5 rounded-lg bg-zinc-950 p-1">
                <button
                  type="button"
                  onClick={() => setNamingMode('catalogId')}
                  className={`rounded-md py-2 text-xs font-medium transition-colors cursor-pointer ${
                    namingMode === 'catalogId'
                      ? 'bg-zinc-100 text-zinc-950'
                      : 'text-zinc-400 hover:text-zinc-100'
                  }`}
                >
                  Catalog ID
                </button>
                <button
                  type="button"
                  onClick={() => setNamingMode('slug')}
                  className={`rounded-md py-2 text-xs font-medium transition-colors cursor-pointer ${
                    namingMode === 'slug'
                      ? 'bg-zinc-100 text-zinc-950'
                      : 'text-zinc-400 hover:text-zinc-100'
                  }`}
                >
                  Title Slug
                </button>
              </div>
            </div>
          </div>

          <label className="inline-flex items-center gap-2.5 text-xs text-zinc-300 cursor-pointer">
            <input
              type="checkbox"
              checked={groupByProvider}
              onChange={(e) => setGroupByProvider(e.target.checked)}
              className="h-4 w-4 rounded border-zinc-700 bg-zinc-900 accent-zinc-100"
            />
            Organize into provider folders (<span className="font-mono">aiometadata/</span> and{' '}
            <span className="font-mono">aiostreams/</span>)
          </label>

          {zipProgress && (
            <div className="space-y-2">
              <div className="flex justify-between text-xs text-zinc-400 tabular-nums">
                <span>Rendering high-resolution covers...</span>
                <span>
                  {zipProgress.current} / {zipProgress.total}
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
                <div
                  className="h-full bg-zinc-100 transition-all duration-150"
                  style={{ width: `${(zipProgress.current / zipProgress.total) * 100}%` }}
                />
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-zinc-800/80 pt-4">
            <span className="text-xs text-zinc-400 tabular-nums">
              {covers.length} covers + JSON mapping included
            </span>
            <button
              type="button"
              onClick={handleDownloadZipPack}
              disabled={covers.length === 0 || zipProgress !== null}
              className="inline-flex items-center gap-2 rounded-lg bg-zinc-100 px-5 py-2.5 text-xs font-semibold text-zinc-950 hover:bg-white transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
            >
              <FolderArchive className="h-4 w-4" />
              {zipProgress ? 'Packaging ZIP...' : `Download ZIP Pack (${covers.length})`}
            </button>
          </div>
        </div>
      </section>

      <hr className="border-zinc-800/80" />

      {/* Section 3: Batch AI Art Direction */}
      <section className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        <div className="lg:col-span-4 space-y-2">
          <h2 className="text-base font-semibold text-zinc-100">03. Batch AI Art Director</h2>
          <p className="text-sm leading-relaxed text-zinc-400">
            Optionally art-direct custom palettes and grain across your library using Gemini in one
            pass.
          </p>
        </div>

        <form
          onSubmit={handleBatchAiArtDirect}
          className="space-y-4 rounded-xl border border-zinc-800/90 bg-[#111114] p-6 lg:col-span-8"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs font-medium text-zinc-300">Target Scope</span>
            <div className="flex items-center gap-1 rounded-lg bg-zinc-950 p-1">
              {(['all', 'AIOMetadata', 'AIOStreams'] as const).map((scope) => (
                <button
                  key={scope}
                  type="button"
                  onClick={() => setAiScope(scope)}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    aiScope === scope
                      ? 'bg-zinc-100 text-zinc-950'
                      : 'text-zinc-400 hover:text-zinc-100'
                  }`}
                >
                  {scope === 'all' ? `All (${covers.length})` : scope}
                </button>
              ))}
            </div>
          </div>

          <textarea
            rows={3}
            value={aiMood}
            onChange={(e) => setAiMood(e.target.value)}
            placeholder="Describe your library aesthetic..."
            className="w-full rounded-lg border border-zinc-800 bg-zinc-950 p-3.5 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-zinc-500 focus:outline-none"
          />

          <div className="flex flex-wrap gap-2">
            {MOOD_PRESETS.map((preset, i) => (
              <button
                key={i}
                type="button"
                onClick={() => setAiMood(preset)}
                className="rounded-md border border-zinc-800 bg-zinc-900/80 px-2.5 py-1.5 text-[11px] text-zinc-400 hover:border-zinc-700 hover:text-zinc-200 transition-colors cursor-pointer"
              >
                Preset {i + 1}: {preset.split(' ').slice(0, 3).join(' ')}…
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
            <div className="text-xs">
              {aiStatus && <span className="text-emerald-400">{aiStatus}</span>}
              {aiError && <span className="text-rose-400">{aiError}</span>}
            </div>
            <button
              type="submit"
              disabled={aiRunning || covers.length === 0}
              className="inline-flex items-center gap-2 rounded-lg bg-amber-400 px-5 py-2.5 text-xs font-semibold text-zinc-950 hover:bg-amber-300 transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {aiRunning ? 'Generating Library Theme...' : 'Generate Library Theme'}
            </button>
          </div>
        </form>
      </section>

      <hr className="border-zinc-800/80" />

      {/* Section 4: Workspace Backup & Reset */}
      <section className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-sm font-semibold text-zinc-100">Workspace Backup &amp; Defaults</h2>
          <p className="mt-0.5 text-xs text-zinc-400">
            Save your entire Odin OLED Cover Pack configuration to JSON or restore the built-in
            presets.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleBackupWorkspace}
            className="inline-flex items-center gap-2 rounded-lg border border-zinc-800 bg-zinc-900 px-3.5 py-2 text-xs font-medium text-zinc-200 hover:bg-zinc-800 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            Export Workspace JSON
          </button>
          <label className="inline-flex items-center gap-2 rounded-lg border border-zinc-800 bg-zinc-900 px-3.5 py-2 text-xs font-medium text-zinc-200 hover:bg-zinc-800 cursor-pointer">
            <Upload className="h-3.5 w-3.5" />
            Restore JSON
            <input
              type="file"
              accept="application/json"
              onChange={handleRestoreWorkspace}
              className="hidden"
            />
          </label>
          <button
            type="button"
            onClick={onResetDefaults}
            className="inline-flex items-center gap-2 rounded-lg border border-zinc-800 px-3.5 py-2 text-xs font-medium text-zinc-400 hover:border-zinc-700 hover:text-zinc-100 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Defaults
          </button>
        </div>
      </section>
    </div>
  );
}
