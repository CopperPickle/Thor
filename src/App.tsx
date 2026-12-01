import { useEffect, useState } from 'react';
import JSZip from 'jszip';
import { AutomationHub } from './components/AutomationHub';
import { LibraryGallery } from './components/LibraryGallery';
import { ManifestImporter } from './components/ManifestImporter';
import { StudioEditor } from './components/StudioEditor';
import {
  GENRE_OLED_POSTERS,
  INITIAL_COVERS,
  STREAMING_OLED_COVERS,
  slugifyFilename,
} from './data/presets';
import type {
  AspectRatioKey,
  CatalogCover,
  CoverDesign,
  ThemeCollection,
} from './types/cover';
import { buildDynamicCoverUrl, renderCoverToBlob } from './utils/coverRenderer';
import { getCachedPublicCoverUrl } from './utils/publicCoverUrls';

type WorkspaceView = 'library' | 'studio' | 'import' | 'automation';

const STORAGE_KEY = 'grainpress_catalog_covers_v4';
const PREV_STORAGE_KEY = 'grainpress_catalog_covers_v3';
const LEGACY_STORAGE_KEY = 'grainpress_catalog_covers_v2';

function loadInitialCovers(): CatalogCover[] {
  try {
    const rawV4 = localStorage.getItem(STORAGE_KEY);
    if (rawV4) {
      const parsed = JSON.parse(rawV4);
      if (Array.isArray(parsed) && parsed.length > 0 && parsed[0]?.design?.colors) {
        const existing = parsed as CatalogCover[];
        const genreById = new Map(GENRE_OLED_POSTERS.map((c) => [c.id, c]));
        const existingIds = new Set(existing.map((c) => c.id));
        const missingGenres = GENRE_OLED_POSTERS.filter((c) => !existingIds.has(c.id));
        const missingStreaming = STREAMING_OLED_COVERS.filter((c) => !existingIds.has(c.id));
        const refreshed = existing.map((c) => genreById.get(c.id) ?? c);
        return [...missingGenres, ...missingStreaming, ...refreshed];
      }
    }

    // Migrate user-imported/custom covers from earlier versions while refreshing starter presets
    const rawOld = localStorage.getItem(PREV_STORAGE_KEY) || localStorage.getItem(LEGACY_STORAGE_KEY);
    if (rawOld) {
      const parsed = JSON.parse(rawOld);
      if (Array.isArray(parsed) && Array.isArray(INITIAL_COVERS)) {
        const starterIds = new Set(INITIAL_COVERS.map((c) => c.id));
        const customCovers = (parsed as CatalogCover[])
          .filter(
            (c) =>
              c?.id &&
              !starterIds.has(c.id) &&
              !c.id.startsWith('genre-oled-') &&
              !c.id.startsWith('aio-scifi') &&
              c.id !== 'aio-documentaries',
          )
          .map((c) => ({
            ...c,
            design: {
              ...c.design,
              colors: ['#000000', '#000000', '#000000'] as [string, string, string],
              textColor: '#FFFFFF',
              layout: 'minimal' as const,
              showFrame: false,
              showMetadata: false,
              showSubtitle: false,
              emblem: 'none' as const,
            },
          }));
        return [...customCovers, ...INITIAL_COVERS];
      }
    }
  } catch {
    // Fall back to curated OLED defaults
  }
  return INITIAL_COVERS;
}

export default function App() {
  const [covers, setCovers] = useState<CatalogCover[]>(loadInitialCovers);
  const [view, setView] = useState<WorkspaceView>('library');
  const [activeCoverId, setActiveCoverId] = useState<string>(() => loadInitialCovers()[0]?.id ?? '');
  const [exportingAll, setExportingAll] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(covers));
    } catch {
      // Ignore storage quota errors if user uploads huge custom images
    }
  }, [covers]);

  const showToast = (message: string) => {
    setToast(message);
    setTimeout(() => {
      setToast((curr) => (curr === message ? null : curr));
    }, 2800);
  };

  const activeCover = covers.find((c) => c.id === activeCoverId) ?? covers[0];

  const handleOpenStudio = (id: string) => {
    setActiveCoverId(id);
    setView('studio');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleCreateNewCover = () => {
    const id = `custom-${Date.now()}`;
    const currentRatio = covers[0]?.aspectRatio ?? 'poster';
    const fresh: CatalogCover = {
      id,
      catalogId: 'aiometadata.custom.list',
      title: 'Untitled Catalog',
      subtitle: '',
      provider: 'AIOMetadata',
      mediaType: 'movie',
      group: 'OLED Black',
      sourceTag: 'TMDB',
      aspectRatio: currentRatio,
      updatedAt: new Date().toISOString(),
      design: {
        colors: ['#000000', '#000000', '#000000'],
        textColor: '#FFFFFF',
        gradientMode: 'spotlight',
        angle: 135,
        focalX: 50,
        focalY: 48,
        grainIntensity: 8,
        grainStyle: 'fine',
        layout: 'minimal',
        fontStyle: 'display',
        titleScale: 1.06,
        uppercaseTitle: false,
        showFrame: false,
        showMetadata: false,
        showSubtitle: false,
        vignette: 0,
        emblem: 'none',
        seed: Math.floor(Math.random() * 9999),
      },
    };
    setCovers((prev) => [fresh, ...prev]);
    setActiveCoverId(id);
    setView('studio');
  };

  const handleUpdateCover = (updated: CatalogCover) => {
    setCovers((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
  };

  const handleDeleteCover = (id: string) => {
    setCovers((prev) => {
      const next = prev.filter((c) => c.id !== id);
      if (next.length > 0 && activeCoverId === id) {
        setActiveCoverId(next[0].id);
      }
      return next;
    });
    setView('library');
    showToast('Removed catalog cover from library.');
  };

  const handleApplyStyleToAll = (design: CoverDesign, aspectRatio: AspectRatioKey) => {
    setCovers((prev) =>
      prev.map((cover) => ({
        ...cover,
        aspectRatio,
        updatedAt: new Date().toISOString(),
        design: {
          ...cover.design,
          layout: design.layout,
          fontStyle: design.fontStyle,
          grainIntensity: design.grainIntensity,
          grainStyle: design.grainStyle,
          gradientMode: design.gradientMode,
          showFrame: design.showFrame,
          showMetadata: design.showMetadata,
          showSubtitle: design.showSubtitle,
          uppercaseTitle: design.uppercaseTitle,
          vignette: design.vignette,
          titleScale: design.titleScale,
          emblem: design.layout === 'minimal' ? 'none' : cover.design.emblem,
        },
      })),
    );
    showToast(`Applied layout & film grain across all ${covers.length} covers.`);
  };

  const handleApplyThemeCollection = (theme: ThemeCollection) => {
    setCovers((prev) =>
      prev.map((cover) => {
        const isBrandOled = Boolean(cover.design.brandLogo && cover.design.brandLogo !== 'none');
        const isGenrePoster = cover.design.customImageBlend === 'oled-poster';
        return {
          ...cover,
          updatedAt: new Date().toISOString(),
          design: {
            ...cover.design,
            colors: ['#000000', '#000000', '#000000'] as [string, string, string],
            textColor: '#FFFFFF',
            layout: 'minimal',
            fontStyle: cover.design.fontStyle,
            grainIntensity: isBrandOled ? 0 : isGenrePoster ? 10 : theme.defaultGrain,
            grainStyle: theme.defaultGrainStyle,
            gradientMode: theme.defaultGradientMode,
            showFrame: false,
            showMetadata: false,
            showSubtitle: false,
            emblem: 'none',
            vignette: isGenrePoster ? 12 : 0,
          },
        };
      }),
    );
    showToast(`Applied ${theme.name} across all ${covers.length} covers.`);
  };

  const handleToggleTitleOnlyAll = (titleOnly: boolean) => {
    setCovers((prev) =>
      prev.map((cover) => ({
        ...cover,
        updatedAt: new Date().toISOString(),
        design: {
          ...cover.design,
          layout: titleOnly ? 'minimal' : 'editorial',
          showMetadata: !titleOnly,
          showSubtitle: !titleOnly,
          showFrame: !titleOnly,
          emblem: titleOnly ? 'none' : cover.design.emblem,
        },
      })),
    );
    showToast(
      titleOnly
        ? 'Switched all covers to Title Only (no tags or subtitles).'
        : 'Restored editorial layout and catalog tags.',
    );
  };

  const handleSetAllAspectRatio = (ratio: AspectRatioKey) => {
    setCovers((prev) => prev.map((cover) => ({ ...cover, aspectRatio: ratio })));
  };

  const handleImportCovers = (newCovers: CatalogCover[]) => {
    setCovers((prev) => [...newCovers, ...prev]);
    if (newCovers[0]) setActiveCoverId(newCovers[0].id);
    setView('library');
    showToast(`Generated ${newCovers.length} OLED catalog covers.`);
  };

  const handleQuickExportPack = async () => {
    if (covers.length === 0 || exportingAll) return;
    setExportingAll(true);
    try {
      const zip = new JSZip();
      const origin = window.location.origin;
      const manifestItems = [];

      for (const cover of covers) {
        const blob = await renderCoverToBlob(cover, 'image/png');
        const folder = cover.provider.toLowerCase();
        const filename = `${slugifyFilename(cover.catalogId || cover.title)}.png`;
        zip.file(`${folder}/${filename}`, blob);
        manifestItems.push({
          catalogId: cover.catalogId,
          title: cover.title,
          provider: cover.provider,
          type: cover.mediaType,
          file: `${folder}/${filename}`,
          coverUrl: getCachedPublicCoverUrl(cover) ?? buildDynamicCoverUrl(cover, origin),
          dynamicCoverUrl: buildDynamicCoverUrl(cover, origin),
        });
      }

      zip.file('catalog-covers-manifest.json', JSON.stringify(manifestItems, null, 2));
      const archive = await zip.generateAsync({ type: 'blob' });
      const url = URL.createObjectURL(archive);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `odin-oled-cover-pack-${covers.length}.zip`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
      showToast(`Exported ${covers.length} 2K PNG covers as ZIP.`);
    } finally {
      setExportingAll(false);
    }
  };

  const handleResetDefaults = () => {
    setCovers(INITIAL_COVERS);
    setActiveCoverId(INITIAL_COVERS[0].id);
    showToast('Restored default Odin OLED Cover Pack presets.');
  };

  const navItems: Array<{ key: WorkspaceView; label: string }> = [
    { key: 'library', label: 'Library' },
    { key: 'studio', label: 'Studio' },
    { key: 'import', label: 'Manifest Import' },
    { key: 'automation', label: 'Cover URLs' },
  ];

  return (
    <div className="min-h-screen bg-[#09090B] text-[#FAFAFA] flex flex-col">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-40 border-b border-zinc-800/80 bg-[#09090B]/92 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-8 px-6 py-4">
          {/* Zone 1: Single text wordmark */}
          <button
            type="button"
            onClick={() => setView('library')}
            className="font-display text-lg font-bold tracking-tight text-zinc-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Odin OLED Cover Pack
          </button>

          {/* Zone 2: 4 clean single-line text navigation links */}
          <nav className="flex items-center gap-6 overflow-x-auto text-sm font-medium">
            {navItems.map((item) => {
              const active = view === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setView(item.key)}
                  className={`relative py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'text-zinc-50 after:absolute after:inset-x-0 after:-bottom-[17px] after:h-[2px] after:bg-zinc-100'
                      : 'text-zinc-400 hover:text-zinc-100'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="shrink-0">
            <button
              type="button"
              onClick={handleQuickExportPack}
              disabled={exportingAll || covers.length === 0}
              className="rounded-lg bg-zinc-100 px-4 py-2 text-xs font-semibold text-zinc-950 hover:bg-white transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              {exportingAll ? 'Exporting...' : 'Export Pack'}
            </button>
          </div>
        </div>
      </header>

      {/* Main Workspace Viewport */}
      <main className="flex-1">
        {view === 'library' && (
          <LibraryGallery
            covers={covers}
            onEditCover={handleOpenStudio}
            onCreateNew={handleCreateNewCover}
            onGoToImport={() => setView('import')}
            onGoToUrls={() => setView('automation')}
            onApplyThemeCollection={handleApplyThemeCollection}
            onSetAllAspectRatio={handleSetAllAspectRatio}
            onToggleTitleOnlyAll={handleToggleTitleOnlyAll}
          />
        )}

        {view === 'studio' &&
          (activeCover ? (
            <StudioEditor
              cover={activeCover}
              onChange={handleUpdateCover}
              onApplyStyleToAll={handleApplyStyleToAll}
              onDelete={handleDeleteCover}
              onBackToLibrary={() => setView('library')}
              totalCoverCount={covers.length}
            />
          ) : (
            <div className="mx-auto flex max-w-md flex-col items-center justify-center px-6 py-28 text-center">
              <p className="text-sm font-medium text-zinc-200">No covers in your library yet</p>
              <p className="mt-1 text-xs text-zinc-500">
                Create a fresh catalog cover or restore the starter presets to begin customizing.
              </p>
              <div className="mt-5 flex items-center gap-3">
                <button
                  type="button"
                  onClick={handleCreateNewCover}
                  className="rounded-lg bg-zinc-100 px-4 py-2 text-xs font-semibold text-zinc-950 hover:bg-white cursor-pointer"
                >
                  New Catalog Cover
                </button>
                <button
                  type="button"
                  onClick={handleResetDefaults}
                  className="rounded-lg border border-zinc-800 px-4 py-2 text-xs font-medium text-zinc-300 hover:bg-zinc-900 cursor-pointer"
                >
                  Restore Defaults
                </button>
              </div>
            </div>
          ))}

        {view === 'import' && <ManifestImporter onImportCovers={handleImportCovers} />}

        {view === 'automation' && (
          <AutomationHub
            covers={covers}
            onUpdateCovers={setCovers}
            onResetDefaults={handleResetDefaults}
          />
        )}
      </main>

      {/* Quiet Editorial Footer */}
      <footer className="mt-16 border-t border-zinc-900 px-6 py-6">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-4 text-xs text-zinc-500">
          <span>Odin OLED Cover Pack · Pure OLED black catalog covers for AIOMetadata &amp; AIOStreams</span>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => setView('import')}
              className="hover:text-zinc-200 transition-colors cursor-pointer"
            >
              Import Manifest
            </button>
            <button
              type="button"
              onClick={() => setView('automation')}
              className="hover:text-zinc-200 transition-colors cursor-pointer"
            >
              Dynamic Cover API
            </button>
          </div>
        </div>
      </footer>

      {/* Subtle Transient Toast */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-6 right-6 z-50 rounded-lg border border-zinc-700 bg-zinc-900 px-4 py-2.5 text-xs font-medium text-zinc-100 shadow-xl"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
