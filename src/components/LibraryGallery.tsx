import { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Expand,
  Import,
  Link2,
  Plus,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { ASPECT_RATIOS, THEME_COLLECTIONS, slugifyFilename } from '../data/presets';
import type { AspectRatioKey, CatalogCover, ThemeCollection } from '../types/cover';
import { buildDynamicCoverUrl, renderCoverToBlob } from '../utils/coverRenderer';
import { getCachedPublicCoverUrl, publishCoverToPublicUrl } from '../utils/publicCoverUrls';
import { CoverCanvas } from './CoverCanvas';

interface LibraryGalleryProps {
  covers: CatalogCover[];
  onEditCover: (id: string) => void;
  onCreateNew: () => void;
  onGoToImport: () => void;
  onGoToUrls: () => void;
  onApplyThemeCollection: (theme: ThemeCollection) => void;
  onSetAllAspectRatio: (ratio: AspectRatioKey) => void;
  onToggleTitleOnlyAll: (titleOnly: boolean) => void;
}

type FilterKey =
  | 'All'
  | 'OLED Black'
  | 'Genres'
  | 'Discovery'
  | 'Streaming'
  | 'Anime'
  | 'Curated'
  | 'Quality & Streams'
  | 'Imported';

const FILTER_TABS: FilterKey[] = [
  'All',
  'OLED Black',
  'Genres',
  'Discovery',
  'Streaming',
  'Anime',
  'Curated',
  'Quality & Streams',
  'Imported',
];

export function LibraryGallery({
  covers,
  onEditCover,
  onCreateNew,
  onGoToImport,
  onGoToUrls,
  onApplyThemeCollection,
  onSetAllAspectRatio,
  onToggleTitleOnlyAll,
}: LibraryGalleryProps) {
  const [filter, setFilter] = useState<FilterKey>('All');
  const [search, setSearch] = useState('');
  const [appliedOled, setAppliedOled] = useState(false);
  const [lightboxCover, setLightboxCover] = useState<CatalogCover | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [publishingId, setPublishingId] = useState<string | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  const visibleCovers = useMemo(() => {
    const query = search.trim().toLowerCase();
    return covers.filter((cover) => {
      if (filter !== 'All' && cover.group !== filter) {
        return false;
      }
      if (!query) return true;
      return (
        cover.title.toLowerCase().includes(query) ||
        cover.catalogId.toLowerCase().includes(query) ||
        cover.sourceTag.toLowerCase().includes(query) ||
        cover.subtitle.toLowerCase().includes(query)
      );
    });
  }, [covers, filter, search]);

  const currentGlobalRatio = covers[0]?.aspectRatio ?? 'poster';
  const importedCount = covers.filter((c) => c.group === 'Imported').length;
  const aiometaCount = covers.filter((c) => c.provider === 'AIOMetadata').length;
  const aiostreamsCount = covers.filter((c) => c.provider === 'AIOStreams').length;

  const handleQuickDownload = async (e: React.MouseEvent, cover: CatalogCover) => {
    e.stopPropagation();
    setDownloadingId(cover.id);
    try {
      const blob = await renderCoverToBlob(cover, 'image/png');
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `${slugifyFilename(cover.catalogId || cover.title)}.png`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
    } finally {
      setDownloadingId(null);
    }
  };

  const handleCopyUrl = async (e: React.MouseEvent, cover: CatalogCover) => {
    e.stopPropagation();
    let url = getCachedPublicCoverUrl(cover);
    if (!url) {
      setPublishingId(cover.id);
      try {
        url = await publishCoverToPublicUrl(cover);
      } catch {
        url = buildDynamicCoverUrl(cover, window.location.origin, 'png');
      } finally {
        setPublishingId(null);
      }
    }
    await navigator.clipboard.writeText(url);
    setCopiedId(cover.id);
    setTimeout(() => setCopiedId(null), 1600);
  };

  const gridColsClass =
    currentGlobalRatio === 'banner'
      ? 'grid-cols-1 md:grid-cols-2'
      : currentGlobalRatio === 'landscape'
        ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
        : 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5';

  return (
    <div className="mx-auto max-w-[1440px] px-6 py-10">
      {/* Editorial Hero Header */}
      <section className="flex flex-col gap-6 border-b border-zinc-800/80 pb-9 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-2xl">
          <div className="flex items-center gap-2 text-xs text-zinc-400">
            <span>AIOMetadata ({aiometaCount})</span>
            <span aria-hidden="true">·</span>
            <span>AIOStreams ({aiostreamsCount})</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">{covers.length} Ready Covers</span>
          </div>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight text-zinc-50 sm:text-4xl lg:text-[42px] lg:leading-[1.08]">
            Pure OLED black covers &amp; vertical genre posters
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-zinc-400 sm:text-[15px]">
            Pitch-black #000000 catalog artwork for AIOMetadata, AIOStreams, Stremio, Omni, and
            Plex shelves—featuring official streaming logos, vertical genre character posters, and
            clean title-only covers.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onGoToUrls}
            className="inline-flex items-center gap-2 rounded-lg border border-zinc-800 bg-zinc-900 px-4 py-2.5 text-xs font-medium text-zinc-200 hover:border-zinc-700 hover:bg-zinc-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Link2 className="h-3.5 w-3.5" />
            All Cover URLs
          </button>
          <button
            type="button"
            onClick={onGoToImport}
            className="inline-flex items-center gap-2 rounded-lg border border-zinc-800 bg-zinc-900 px-4 py-2.5 text-xs font-medium text-zinc-200 hover:border-zinc-700 hover:bg-zinc-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Import className="h-3.5 w-3.5" />
            Import Manifest
          </button>
          <button
            type="button"
            onClick={onCreateNew}
            className="inline-flex items-center gap-2 rounded-lg bg-zinc-100 px-4 py-2.5 text-xs font-semibold text-zinc-950 hover:bg-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            New Catalog Cover
          </button>
        </div>
      </section>

      {/* Single OLED Black Theme Bar */}
      <section className="flex flex-wrap items-center justify-between gap-4 py-5 border-b border-zinc-800/80">
        <div className="flex items-center gap-3">
          <span
            className="h-5 w-5 rounded-full bg-black ring-1 ring-white/25 shrink-0"
            aria-hidden="true"
          />
          <div>
            <div className="text-xs font-semibold text-zinc-100">OLED Black Theme</div>
            <div className="text-[11px] text-zinc-500">
              Pure #000000 background · title-only &amp; character posters · zero clutter tags
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            onApplyThemeCollection(THEME_COLLECTIONS[0]);
            setAppliedOled(true);
            setTimeout(() => setAppliedOled(false), 1600);
          }}
          className="inline-flex items-center gap-2 rounded-lg border border-zinc-800 bg-zinc-950 px-3.5 py-2 text-xs font-medium text-zinc-200 hover:border-zinc-700 hover:bg-zinc-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          {appliedOled ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : null}
          {appliedOled ? 'OLED Black Applied' : `Apply OLED Black to All (${covers.length})`}
        </button>
      </section>

      {/* Filter Tabs, Search & Global Aspect Ratio Bar */}
      <section className="flex flex-col gap-4 py-6 xl:flex-row xl:items-center xl:justify-between">
        <div className="flex items-center gap-1 overflow-x-auto pb-1 xl:pb-0">
          {FILTER_TABS.filter((tab) => tab !== 'Imported' || importedCount > 0).map((tab) => {
            const active = filter === tab;
            return (
              <button
                key={tab}
                type="button"
                onClick={() => setFilter(tab)}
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

        <div className="flex flex-wrap items-center gap-3">
          {/* One-click Title Only (No Tags on Cover) Toggle */}
          {(() => {
            const allTitleOnly =
              covers.length > 0 && covers.every((c) => c.design.layout === 'minimal');
            return (
              <button
                type="button"
                onClick={() => onToggleTitleOnlyAll(!allTitleOnly)}
                className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  allTitleOnly
                    ? 'border-zinc-100 bg-zinc-100 text-zinc-950'
                    : 'border-zinc-800 bg-zinc-900 text-zinc-300 hover:border-zinc-700 hover:text-zinc-100'
                }`}
                title="Hide provider tags, subtitles, and frames on all covers so only the cover title appears"
              >
                {allTitleOnly ? 'Title Only: On' : 'Title Only'}
              </button>
            );
          })()}

          {/* Global Aspect Ratio Toggle */}
          <div className="flex items-center gap-1 rounded-lg bg-zinc-900 p-1">
            {(Object.keys(ASPECT_RATIOS) as AspectRatioKey[]).map((key) => {
              const spec = ASPECT_RATIOS[key];
              const active = currentGlobalRatio === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => onSetAllAspectRatio(key)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active ? 'bg-zinc-100 text-zinc-950' : 'text-zinc-400 hover:text-zinc-100'
                  }`}
                  title={`Switch all covers to ${spec.label} (${spec.ratioText})`}
                >
                  {spec.ratioText}
                </button>
              );
            })}
          </div>

          {/* Search Input */}
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter catalog or ID..."
              className="w-full rounded-lg border border-zinc-800 bg-zinc-950 py-1.5 pl-9 pr-3 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-zinc-600 focus:outline-none"
            />
          </div>
        </div>
      </section>

      {/* Catalog Cover Grid */}
      {visibleCovers.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-zinc-800/80 bg-[#111114] px-6 py-20 text-center">
          <p className="text-sm font-medium text-zinc-200">No catalog covers match your filter</p>
          <p className="mt-1 text-xs text-zinc-500">
            Clear your search query or create a new catalog cover from scratch.
          </p>
          <button
            type="button"
            onClick={() => {
              setFilter('All');
              setSearch('');
            }}
            className="mt-4 rounded-lg bg-zinc-100 px-4 py-2 text-xs font-semibold text-zinc-950 hover:bg-white cursor-pointer"
          >
            Show All Covers
          </button>
        </div>
      ) : (
        <div className={`grid gap-x-5 gap-y-8 ${gridColsClass}`}>
          {visibleCovers.map((cover) => (
            <article key={cover.id} className="group flex flex-col">
              {/* Interactive Cover Card */}
              <div
                onClick={() => onEditCover(cover.id)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onEditCover(cover.id);
                  }
                }}
                className="relative cursor-pointer overflow-hidden rounded-lg ring-1 ring-white/10 transition-transform duration-200 ease-out group-hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-100"
              >
                <CoverCanvas cover={cover} resolution="thumb" />

                {/* Hover Action Scrim */}
                <div className="pointer-events-none absolute inset-0 flex flex-col justify-between bg-gradient-to-t from-black/75 via-transparent to-black/30 p-3 opacity-0 transition-opacity duration-150 group-hover:opacity-100">
                  <div className="flex justify-end gap-1.5 pointer-events-auto">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setLightboxCover(cover);
                      }}
                      title="Full-screen preview"
                      className="flex h-8 w-8 items-center justify-center rounded-md bg-zinc-950/80 text-zinc-200 backdrop-blur-sm hover:bg-zinc-100 hover:text-zinc-950 transition-colors cursor-pointer"
                    >
                      <Expand className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => handleCopyUrl(e, cover)}
                      title="Copy AIOMetadata PNG URL"
                      className="flex h-8 w-8 items-center justify-center rounded-md bg-zinc-950/80 text-zinc-200 backdrop-blur-sm hover:bg-zinc-100 hover:text-zinc-950 transition-colors cursor-pointer"
                    >
                      {copiedId === cover.id ? (
                        <Check className="h-3.5 w-3.5 text-emerald-400" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-2 pointer-events-auto">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onEditCover(cover.id);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-md bg-zinc-100 px-3 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-white transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <SlidersHorizontal className="h-3 w-3" />
                      Customize
                    </button>
                    <button
                      type="button"
                      onClick={(e) => handleQuickDownload(e, cover)}
                      title="Download 2K PNG"
                      className="inline-flex items-center gap-1 rounded-md bg-zinc-950/85 px-2.5 py-1.5 text-xs font-medium text-zinc-100 backdrop-blur-sm hover:bg-zinc-800 transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <Download className="h-3 w-3" />
                      {downloadingId === cover.id ? '…' : 'PNG'}
                    </button>
                  </div>
                </div>
              </div>

              {/* Clean Unboxed Typographic Metadata (Zero Pills) */}
              <div className="mt-3 flex items-baseline justify-between gap-2">
                <h3 className="truncate text-sm font-medium text-zinc-100">{cover.title}</h3>
                <span className="font-mono text-[11px] tabular-nums text-zinc-500 shrink-0">
                  {ASPECT_RATIOS[cover.aspectRatio].ratioText}
                </span>
              </div>
              <div className="mt-0.5 flex items-center gap-1.5 truncate text-xs text-zinc-500">
                <span>{cover.provider}</span>
                <span aria-hidden="true">·</span>
                <span className="truncate font-mono text-[11px]">{cover.catalogId}</span>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Fullscreen Lightbox Preview Modal */}
      {lightboxCover && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/88 p-6 backdrop-blur-sm"
          onClick={() => setLightboxCover(null)}
        >
          <div
            className="relative flex w-full max-w-3xl flex-col items-center gap-5"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setLightboxCover(null)}
              aria-label="Close preview"
              className="absolute -top-2 right-0 flex h-10 w-10 items-center justify-center rounded-lg border border-zinc-800 bg-zinc-950 text-zinc-200 hover:bg-zinc-800 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>

            <div
              className={`w-full ${
                lightboxCover.aspectRatio === 'poster'
                  ? 'max-w-[400px]'
                  : lightboxCover.aspectRatio === 'square'
                    ? 'max-w-[480px]'
                    : 'max-w-[760px]'
              }`}
            >
              <CoverCanvas
                cover={lightboxCover}
                resolution="preview"
                className="rounded-lg shadow-2xl ring-1 ring-white/15"
              />
            </div>

            <div className="flex flex-wrap items-center justify-center gap-4 text-xs text-zinc-400">
              <span className="font-medium text-zinc-100">{lightboxCover.title}</span>
              <span aria-hidden="true">·</span>
              <span>{lightboxCover.provider}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono">{lightboxCover.catalogId}</span>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={() => {
                  const id = lightboxCover.id;
                  setLightboxCover(null);
                  onEditCover(id);
                }}
                className="font-medium text-zinc-100 underline underline-offset-4 hover:text-white cursor-pointer"
              >
                Open in Studio
              </button>
              <button
                type="button"
                onClick={(e) => handleCopyUrl(e, lightboxCover)}
                className="inline-flex items-center gap-1.5 rounded-md border border-zinc-700 bg-zinc-900 px-3 py-1.5 font-medium text-zinc-100 hover:bg-zinc-800 cursor-pointer"
              >
                {copiedId === lightboxCover.id ? (
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                {publishingId === lightboxCover.id
                  ? 'Publishing…'
                  : copiedId === lightboxCover.id
                    ? 'Copied Public PNG URL'
                    : 'Copy Public PNG URL'}
              </button>
              <button
                type="button"
                onClick={(e) => handleQuickDownload(e, lightboxCover)}
                className="rounded-md bg-zinc-100 px-3 py-1.5 font-semibold text-zinc-950 hover:bg-white cursor-pointer"
              >
                Download 2K PNG
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
