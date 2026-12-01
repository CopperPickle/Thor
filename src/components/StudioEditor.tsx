import { useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  ImagePlus,
  Layers,
  Shuffle,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { ASPECT_RATIOS, GENRE_CHARACTER_ART, slugifyFilename } from '../data/presets';
import type {
  AspectRatioKey,
  CatalogCover,
  CatalogMediaType,
  CoverDesign,
  EmblemType,
  FontStyle,
  GenreArtId,
  GradientMode,
  GrainStyle,
  LayoutTemplate,
  ProviderType,
  StreamingBrandId,
} from '../types/cover';
import { buildDynamicCoverUrl, renderCoverToBlob } from '../utils/coverRenderer';
import { getCachedPublicCoverUrl, publishCoverToPublicUrl } from '../utils/publicCoverUrls';
import { STREAMING_BRANDS } from '../utils/streamingLogos';
import { CoverCanvas } from './CoverCanvas';

interface StudioEditorProps {
  cover: CatalogCover;
  onChange: (updated: CatalogCover) => void;
  onApplyStyleToAll: (design: CoverDesign, aspectRatio: AspectRatioKey) => void;
  onDelete: (id: string) => void;
  onBackToLibrary: () => void;
  totalCoverCount: number;
}

const GRADIENT_MODES: Array<{ key: GradientMode; label: string }> = [
  { key: 'mesh', label: 'Mesh' },
  { key: 'aurora', label: 'Aurora' },
  { key: 'spotlight', label: 'Spotlight' },
  { key: 'horizon', label: 'Horizon' },
  { key: 'linear', label: 'Linear' },
  { key: 'duotone', label: 'Duotone' },
];

const LAYOUTS: Array<{ key: LayoutTemplate; label: string }> = [
  { key: 'minimal', label: 'Minimal' },
  { key: 'editorial', label: 'Editorial' },
  { key: 'centered', label: 'Centered' },
  { key: 'monograph', label: 'Monograph' },
  { key: 'emblem', label: 'Emblem' },
  { key: 'cinema', label: 'Cinema' },
];

const GRAIN_STYLES: Array<{ key: GrainStyle; label: string }> = [
  { key: 'fine', label: '35mm Fine' },
  { key: 'coarse', label: '16mm Coarse' },
  { key: 'chromatic', label: 'Chromatic' },
  { key: 'matte', label: 'Matte Paper' },
];

const FONT_STYLES: Array<{ key: FontStyle; label: string }> = [
  { key: 'display', label: 'Grotesque' },
  { key: 'serif', label: 'Editorial Serif' },
  { key: 'mono', label: 'Technical Mono' },
];

const EMBLEMS: Array<{ key: EmblemType; label: string }> = [
  { key: 'none', label: 'None' },
  { key: 'aperture', label: 'Aperture' },
  { key: 'film', label: 'Film' },
  { key: 'orbit', label: 'Orbit' },
  { key: 'prism', label: 'Prism' },
  { key: 'wave', label: 'Wave' },
  { key: 'grid', label: 'Grid' },
  { key: 'play', label: 'Play' },
  { key: 'bolt', label: 'Bolt' },
  { key: 'crown', label: 'Crown' },
  { key: 'spark', label: 'Spark' },
];

const QUICK_SWATCHES: Array<{ name: string; colors: [string, string, string]; text: string }> = [
  { name: 'Pure OLED Black', colors: ['#000000', '#000000', '#000000'], text: '#FFFFFF' },
  { name: 'OLED Obsidian', colors: ['#000000', '#000000', '#0B0B0D'], text: '#FAFAFA' },
  { name: 'OLED Graphite', colors: ['#000000', '#050507', '#141418'], text: '#F4F4F5' },
];

export function StudioEditor({
  cover,
  onChange,
  onApplyStyleToAll,
  onDelete,
  onBackToLibrary,
  totalCoverCount,
}: StudioEditorProps) {
  const [aiMood, setAiMood] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [syncedAll, setSyncedAll] = useState(false);
  const [exportingFormat, setExportingFormat] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const updateDesign = (patch: Partial<CoverDesign>) => {
    onChange({
      ...cover,
      updatedAt: new Date().toISOString(),
      design: {
        ...cover.design,
        ...patch,
      },
    });
  };

  const updateColor = (index: 0 | 1 | 2, value: string) => {
    const next: [string, string, string] = [...cover.design.colors] as [string, string, string];
    next[index] = value;
    updateDesign({ colors: next });
  };

  const handleRandomize = () => {
    const swatch = QUICK_SWATCHES[Math.floor(Math.random() * QUICK_SWATCHES.length)];
    const mode = GRADIENT_MODES[Math.floor(Math.random() * GRADIENT_MODES.length)].key;
    updateDesign({
      colors: [...swatch.colors] as [string, string, string],
      textColor: swatch.text,
      gradientMode: mode,
      focalX: Math.floor(20 + Math.random() * 60),
      focalY: Math.floor(20 + Math.random() * 60),
      angle: Math.floor(Math.random() * 360),
      seed: Math.floor(Math.random() * 9999),
    });
  };

  const handleDownload = async (format: 'image/png' | 'image/webp') => {
    setExportingFormat(format);
    try {
      const blob = await renderCoverToBlob(cover, format);
      const url = URL.createObjectURL(blob);
      const ext = format === 'image/png' ? 'png' : 'webp';
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `${slugifyFilename(cover.catalogId || cover.title)}.${ext}`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
    } finally {
      setExportingFormat(null);
    }
  };

  const handleCopyDynamicUrl = async () => {
    let url = getCachedPublicCoverUrl(cover);
    if (!url) {
      try {
        url = await publishCoverToPublicUrl(cover);
      } catch {
        url = buildDynamicCoverUrl(cover, window.location.origin, 'png');
      }
    }
    await navigator.clipboard.writeText(url);
    setCopiedUrl(true);
    setTimeout(() => setCopiedUrl(false), 1800);
  };

  const handleSyncAll = () => {
    onApplyStyleToAll(cover.design, cover.aspectRatio);
    setSyncedAll(true);
    setTimeout(() => setSyncedAll(false), 1800);
  };

  const handleImageUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) return;
    if (file.size > 6 * 1024 * 1024) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        updateDesign({ customImageUrl: reader.result, customImageOpacity: 36 });
      }
    };
    reader.readAsDataURL(file);
  };

  const handleAiArtDirectSingle = async (e: React.FormEvent) => {
    e.preventDefault();
    setAiLoading(true);
    setAiError(null);
    try {
      const res = await fetch('/api/ai/art-direct', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          moodPrompt:
            aiMood.trim() ||
            `Tailored minimalist film-grain aesthetic for ${cover.title} (${cover.provider} ${cover.mediaType})`,
          catalogs: [
            {
              id: cover.id,
              title: cover.title,
              provider: cover.provider,
              mediaType: cover.mediaType,
            },
          ],
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not generate AI art direction.');
      }
      const result = data.designs?.[0];
      if (result) {
        onChange({
          ...cover,
          subtitle: result.subtitle || cover.subtitle,
          updatedAt: new Date().toISOString(),
          design: {
            ...cover.design,
            colors: result.colors,
            textColor: result.textColor,
            gradientMode: result.gradientMode,
            grainIntensity: result.grainIntensity,
            grainStyle: result.grainStyle,
            emblem: result.emblem,
            focalX: result.focalX,
            focalY: result.focalY,
            seed: Math.floor(Math.random() * 9999),
          },
        });
      }
    } catch (err: unknown) {
      setAiError(err instanceof Error ? err.message : 'AI generation failed.');
    } finally {
      setAiLoading(false);
    }
  };

  const spec = ASPECT_RATIOS[cover.aspectRatio];

  return (
    <div className="mx-auto max-w-[1440px] px-6 py-8">
      {/* Studio Sub-Header */}
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4 border-b border-zinc-800/80 pb-5">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-xs text-zinc-400">
            <button
              type="button"
              onClick={onBackToLibrary}
              className="hover:text-zinc-100 transition-colors cursor-pointer"
            >
              Library
            </button>
            <span aria-hidden="true">/</span>
            <span>Cover Studio</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums text-zinc-300">{cover.catalogId}</span>
          </div>
          <h1 className="mt-1.5 text-2xl font-semibold tracking-tight text-zinc-50">
            {cover.title}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleRandomize}
            className="inline-flex items-center gap-2 rounded-lg border border-zinc-800 bg-zinc-900 px-3.5 py-2 text-xs font-medium text-zinc-200 hover:border-zinc-700 hover:bg-zinc-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Shuffle className="h-3.5 w-3.5" />
            Shuffle Grain
          </button>
          <button
            type="button"
            onClick={handleSyncAll}
            className="inline-flex items-center gap-2 rounded-lg border border-zinc-800 bg-zinc-900 px-3.5 py-2 text-xs font-medium text-zinc-200 hover:border-zinc-700 hover:bg-zinc-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {syncedAll ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Layers className="h-3.5 w-3.5" />}
            {syncedAll ? `Synced to ${totalCoverCount} covers` : `Sync Layout to All (${totalCoverCount})`}
          </button>
          <button
            type="button"
            onClick={() => handleDownload('image/png')}
            disabled={exportingFormat !== null}
            className="inline-flex items-center gap-2 rounded-lg bg-zinc-100 px-4 py-2 text-xs font-semibold text-zinc-950 hover:bg-white transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
          >
            <Download className="h-3.5 w-3.5" />
            {exportingFormat === 'image/png' ? 'Rendering...' : 'Download PNG'}
          </button>
        </div>
      </div>

      {/* Main Two-Column Darkroom Split */}
      <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-start">
        {/* Left: Preview Stage */}
        <div className="lg:sticky lg:top-24 lg:col-span-6 xl:col-span-7">
          <div className="flex flex-col items-center justify-center rounded-xl border border-zinc-800/90 bg-[#0D0D10] p-6 sm:p-10">
            <div
              className={`w-full transition-all duration-200 ${
                cover.aspectRatio === 'poster'
                  ? 'max-w-[380px]'
                  : cover.aspectRatio === 'square'
                    ? 'max-w-[440px]'
                    : 'max-w-[660px]'
              }`}
            >
              <CoverCanvas
                cover={cover}
                resolution="preview"
                className="rounded-lg shadow-2xl shadow-black/70 ring-1 ring-white/10"
              />
            </div>

            {/* Aspect Ratio Selector & Export Strip */}
            <div className="mt-8 flex w-full flex-wrap items-center justify-between gap-4 border-t border-zinc-800/80 pt-5">
              <div className="flex items-center gap-1 rounded-lg bg-zinc-900/90 p-1">
                {(Object.keys(ASPECT_RATIOS) as AspectRatioKey[]).map((key) => {
                  const item = ASPECT_RATIOS[key];
                  const active = cover.aspectRatio === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => onChange({ ...cover, aspectRatio: key })}
                      className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        active
                          ? 'bg-zinc-100 text-zinc-950'
                          : 'text-zinc-400 hover:text-zinc-100'
                      }`}
                    >
                      {item.label} <span className="font-mono opacity-70">{item.ratioText}</span>
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-3 text-xs text-zinc-400">
                <span className="font-mono tabular-nums">
                  {spec.width} × {spec.height}px
                </span>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={() => handleDownload('image/webp')}
                  className="text-zinc-300 hover:text-white underline-offset-4 hover:underline cursor-pointer"
                >
                  WebP
                </button>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={handleCopyDynamicUrl}
                  className="inline-flex items-center gap-1.5 text-zinc-300 hover:text-white cursor-pointer"
                >
                  {copiedUrl ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                      Copied API URL
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      Copy Dynamic URL
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>

          {/* AI Art Direction Prompt Strip */}
          <form
            onSubmit={handleAiArtDirectSingle}
            className="mt-5 flex flex-col gap-3 rounded-xl border border-zinc-800/90 bg-[#111114] p-4 sm:flex-row sm:items-center"
          >
            <div className="flex flex-1 items-center gap-2.5">
              <Sparkles className="h-4 w-4 shrink-0 text-amber-400" />
              <input
                type="text"
                value={aiMood}
                onChange={(e) => setAiMood(e.target.value)}
                placeholder="Describe a film mood or palette (e.g. Tokyo neon rain, Nordic winter slate, 70s Criterion)..."
                className="w-full bg-transparent text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={aiLoading}
              className="rounded-lg bg-amber-400 px-4 py-2 text-xs font-semibold text-zinc-950 hover:bg-amber-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
            >
              {aiLoading ? 'Generating...' : 'AI Art Direct'}
            </button>
          </form>
          {aiError && <p className="mt-2 text-xs text-rose-400">{aiError}</p>}
        </div>

        {/* Right: Studio Controls Inspector */}
        <div className="space-y-8 lg:col-span-6 xl:col-span-5">
          {/* Section 1: Catalog Identity */}
          <section className="space-y-4">
            <h2 className="text-sm font-semibold text-zinc-100">Catalog Identity</h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <label className="block space-y-1.5 sm:col-span-2">
                <span className="text-xs text-zinc-400">Cover Title</span>
                <input
                  type="text"
                  value={cover.title}
                  onChange={(e) => onChange({ ...cover, title: e.target.value })}
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3.5 py-2 text-sm text-zinc-100 focus:border-zinc-500 focus:outline-none"
                />
              </label>

              <label className="block space-y-1.5 sm:col-span-2">
                <span className="text-xs text-zinc-400">Subtitle / Kicker</span>
                <input
                  type="text"
                  value={cover.subtitle}
                  onChange={(e) => onChange({ ...cover, subtitle: e.target.value })}
                  placeholder="Optional secondary line"
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3.5 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-zinc-500 focus:outline-none"
                />
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs text-zinc-400">Stremio Catalog ID</span>
                <input
                  type="text"
                  value={cover.catalogId}
                  onChange={(e) => onChange({ ...cover, catalogId: e.target.value })}
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3.5 py-2 font-mono text-xs text-zinc-200 focus:border-zinc-500 focus:outline-none"
                />
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs text-zinc-400">Source Tag</span>
                <input
                  type="text"
                  value={cover.sourceTag}
                  onChange={(e) => onChange({ ...cover, sourceTag: e.target.value })}
                  placeholder="TMDB, MDBList, Debrid..."
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3.5 py-2 text-xs text-zinc-200 focus:border-zinc-500 focus:outline-none"
                />
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs text-zinc-400">Provider</span>
                <select
                  value={cover.provider}
                  onChange={(e) =>
                    onChange({ ...cover, provider: e.target.value as ProviderType })
                  }
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-200 focus:border-zinc-500 focus:outline-none"
                >
                  <option value="AIOMetadata">AIOMetadata</option>
                  <option value="AIOStreams">AIOStreams</option>
                  <option value="Custom">Custom Library</option>
                </select>
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs text-zinc-400">Media Type</span>
                <select
                  value={cover.mediaType}
                  onChange={(e) =>
                    onChange({ ...cover, mediaType: e.target.value as CatalogMediaType })
                  }
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-200 focus:border-zinc-500 focus:outline-none"
                >
                  <option value="movie">Movie</option>
                  <option value="series">Series</option>
                  <option value="anime">Anime</option>
                  <option value="channel">Channel / Live</option>
                  <option value="collection">Collection</option>
                </select>
              </label>
            </div>
          </section>

          <hr className="border-zinc-800/80" />

          {/* Section 2: Color Palette & Gradient Mesh */}
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-zinc-100">Color &amp; Gradient Mesh</h2>
              <div className="flex items-center gap-1.5">
                {QUICK_SWATCHES.map((swatch) => (
                  <button
                    key={swatch.name}
                    type="button"
                    title={swatch.name}
                    onClick={() =>
                      updateDesign({
                        colors: [...swatch.colors] as [string, string, string],
                        textColor: swatch.text,
                      })
                    }
                    className="h-5 w-5 rounded-full ring-1 ring-white/20 transition-transform hover:scale-110 cursor-pointer"
                    style={{
                      background: `linear-gradient(135deg, ${swatch.colors[0]} 0%, ${swatch.colors[1]} 55%, ${swatch.colors[2]} 100%)`,
                    }}
                  />
                ))}
              </div>
            </div>

            <div className="grid grid-cols-4 gap-3">
              {(['Base', 'Midtone', 'Bloom'] as const).map((label, idx) => {
                const colorIdx = idx as 0 | 1 | 2;
                return (
                  <label key={label} className="space-y-1.5">
                    <span className="block text-xs text-zinc-400">{label}</span>
                    <div className="flex items-center gap-2 rounded-lg border border-zinc-800 bg-zinc-950 px-2 py-1.5">
                      <input
                        type="color"
                        value={cover.design.colors[colorIdx]}
                        onChange={(e) => updateColor(colorIdx, e.target.value)}
                        className="h-5 w-5 shrink-0 cursor-pointer rounded border-0 bg-transparent p-0"
                      />
                      <span className="font-mono text-[11px] text-zinc-300 uppercase">
                        {cover.design.colors[colorIdx]}
                      </span>
                    </div>
                  </label>
                );
              })}

              <label className="space-y-1.5">
                <span className="block text-xs text-zinc-400">Ink</span>
                <div className="flex items-center gap-2 rounded-lg border border-zinc-800 bg-zinc-950 px-2 py-1.5">
                  <input
                    type="color"
                    value={cover.design.textColor}
                    onChange={(e) => updateDesign({ textColor: e.target.value })}
                    className="h-5 w-5 shrink-0 cursor-pointer rounded border-0 bg-transparent p-0"
                  />
                  <span className="font-mono text-[11px] text-zinc-300 uppercase">
                    {cover.design.textColor}
                  </span>
                </div>
              </label>
            </div>

            <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-6">
              {GRADIENT_MODES.map((m) => (
                <button
                  key={m.key}
                  type="button"
                  onClick={() => updateDesign({ gradientMode: m.key })}
                  className={`rounded-md px-2.5 py-2 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    cover.design.gradientMode === m.key
                      ? 'bg-zinc-100 text-zinc-950'
                      : 'bg-zinc-900 text-zinc-400 hover:text-zinc-100'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-4 pt-1">
              <label className="space-y-1.5">
                <div className="flex justify-between text-xs text-zinc-400">
                  <span>Light Focus X</span>
                  <span className="font-mono tabular-nums">{cover.design.focalX}%</span>
                </div>
                <input
                  type="range"
                  min={10}
                  max={90}
                  value={cover.design.focalX}
                  onChange={(e) => updateDesign({ focalX: Number(e.target.value) })}
                  className="w-full"
                />
              </label>

              <label className="space-y-1.5">
                <div className="flex justify-between text-xs text-zinc-400">
                  <span>Light Focus Y</span>
                  <span className="font-mono tabular-nums">{cover.design.focalY}%</span>
                </div>
                <input
                  type="range"
                  min={10}
                  max={90}
                  value={cover.design.focalY}
                  onChange={(e) => updateDesign({ focalY: Number(e.target.value) })}
                  className="w-full"
                />
              </label>
            </div>
          </section>

          <hr className="border-zinc-800/80" />

          {/* Section 3: Analog Film Grain & Backdrop */}
          <section className="space-y-4">
            <h2 className="text-sm font-semibold text-zinc-100">Film Grain &amp; Atmosphere</h2>

            <div className="grid grid-cols-2 gap-4">
              <label className="space-y-1.5">
                <div className="flex justify-between text-xs text-zinc-400">
                  <span>Grain Intensity</span>
                  <span className="font-mono tabular-nums">{cover.design.grainIntensity}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={cover.design.grainIntensity}
                  onChange={(e) => updateDesign({ grainIntensity: Number(e.target.value) })}
                  className="w-full"
                />
              </label>

              <label className="space-y-1.5">
                <div className="flex justify-between text-xs text-zinc-400">
                  <span>Darkroom Vignette</span>
                  <span className="font-mono tabular-nums">{cover.design.vignette}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={90}
                  value={cover.design.vignette}
                  onChange={(e) => updateDesign({ vignette: Number(e.target.value) })}
                  className="w-full"
                />
              </label>
            </div>

            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
              {GRAIN_STYLES.map((g) => (
                <button
                  key={g.key}
                  type="button"
                  onClick={() => updateDesign({ grainStyle: g.key })}
                  className={`rounded-md px-2.5 py-2 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    cover.design.grainStyle === g.key
                      ? 'bg-zinc-100 text-zinc-950'
                      : 'bg-zinc-900 text-zinc-400 hover:text-zinc-100'
                  }`}
                >
                  {g.label}
                </button>
              ))}
            </div>

            {/* OLED Genre Character Art & Custom Backdrop */}
            <div className="space-y-3 pt-1">
              <label className="block space-y-1.5">
                <span className="block text-xs text-zinc-400">
                  OLED Genre Character Art (2:3 Vertical Poster)
                </span>
                <select
                  value={cover.design.genreArtId ?? ''}
                  onChange={(e) => {
                    const artId = e.target.value as GenreArtId | '';
                    const found = GENRE_CHARACTER_ART.find((item) => item.id === artId);
                    if (found) {
                      onChange({
                        ...cover,
                        aspectRatio: 'poster',
                        updatedAt: new Date().toISOString(),
                        design: {
                          ...cover.design,
                          brandLogo: 'none',
                          colors: ['#000000', '#000000', '#000000'],
                          textColor: '#FFFFFF',
                          layout: 'minimal',
                          showFrame: false,
                          showMetadata: false,
                          showSubtitle: false,
                          emblem: 'none',
                          grainIntensity: 10,
                          vignette: 12,
                          customImageUrl: found.imageUrl,
                          customImageOpacity: 100,
                          customImageBlend: 'oled-poster',
                          genreArtId: found.id,
                        },
                      });
                    } else {
                      updateDesign({
                        customImageUrl: undefined,
                        customImageBlend: undefined,
                        genreArtId: undefined,
                      });
                    }
                  }}
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-200 focus:border-zinc-500 focus:outline-none"
                >
                  <option value="">None (Gradient / Minimal Background)</option>
                  {GENRE_CHARACTER_ART.map((art) => (
                    <option key={art.id} value={art.id}>
                      {art.label} — {art.characterLabel}
                    </option>
                  ))}
                </select>
              </label>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleImageUpload}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-2 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-800 cursor-pointer"
                >
                  <ImagePlus className="h-3.5 w-3.5" />
                  {cover.design.customImageUrl ? 'Replace Character / Photo' : 'Upload Character / Photo'}
                </button>
                {cover.design.customImageUrl && (
                  <div className="flex items-center gap-2.5">
                    <div className="flex items-center gap-1 rounded-md bg-zinc-900 p-0.5">
                      <button
                        type="button"
                        onClick={() =>
                          updateDesign({
                            customImageBlend: 'oled-poster',
                            customImageOpacity: 100,
                            colors: ['#000000', '#000000', '#000000'],
                          })
                        }
                        className={`rounded px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                          cover.design.customImageBlend === 'oled-poster'
                            ? 'bg-zinc-100 text-zinc-950'
                            : 'text-zinc-400 hover:text-zinc-100'
                        }`}
                      >
                        OLED Poster
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          updateDesign({
                            customImageBlend: 'luminosity',
                            customImageOpacity: Math.min(cover.design.customImageOpacity ?? 38, 60),
                          })
                        }
                        className={`rounded px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                          cover.design.customImageBlend !== 'oled-poster'
                            ? 'bg-zinc-100 text-zinc-950'
                            : 'text-zinc-400 hover:text-zinc-100'
                        }`}
                      >
                        Luminosity
                      </button>
                    </div>
                    <input
                      type="range"
                      min={15}
                      max={100}
                      value={cover.design.customImageOpacity ?? 100}
                      onChange={(e) =>
                        updateDesign({ customImageOpacity: Number(e.target.value) })
                      }
                      className="w-20"
                      aria-label="Artwork opacity"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        updateDesign({
                          customImageUrl: undefined,
                          customImageBlend: undefined,
                          genreArtId: undefined,
                        })
                      }
                      className="text-xs text-zinc-400 hover:text-rose-400 cursor-pointer"
                      aria-label="Remove artwork"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                )}
              </div>
            </div>
          </section>

          <hr className="border-zinc-800/80" />

          {/* Section 4: Editorial Layout & Typography */}
          <section className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-zinc-100">Editorial Layout &amp; Type</h2>
              <button
                type="button"
                onClick={() =>
                  updateDesign({
                    layout: 'minimal',
                    showMetadata: false,
                    showSubtitle: false,
                    showFrame: false,
                    emblem: 'none',
                  })
                }
                className="text-xs font-medium text-zinc-400 hover:text-zinc-100 transition-colors cursor-pointer"
              >
                Title Only (No Tags)
              </button>
            </div>

            <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-6">
              {LAYOUTS.map((l) => (
                <button
                  key={l.key}
                  type="button"
                  onClick={() =>
                    updateDesign(
                      l.key === 'minimal'
                        ? {
                            layout: 'minimal',
                            showMetadata: false,
                            showSubtitle: false,
                            showFrame: false,
                            emblem: 'none',
                          }
                        : { layout: l.key },
                    )
                  }
                  className={`rounded-md px-2 py-2 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    cover.design.layout === l.key
                      ? 'bg-zinc-100 text-zinc-950'
                      : 'bg-zinc-900 text-zinc-400 hover:text-zinc-100'
                  }`}
                >
                  {l.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              {FONT_STYLES.map((f) => (
                <button
                  key={f.key}
                  type="button"
                  onClick={() => updateDesign({ fontStyle: f.key })}
                  className={`rounded-md px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    cover.design.fontStyle === f.key
                      ? 'bg-zinc-100 text-zinc-950'
                      : 'bg-zinc-900 text-zinc-400 hover:text-zinc-100'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <label className="space-y-1.5 sm:col-span-2">
                <div className="flex items-center justify-between">
                  <span className="block text-xs text-zinc-400">
                    Official Streaming Service Logo (OLED)
                  </span>
                  {cover.design.brandLogo && cover.design.brandLogo !== 'none' && (
                    <button
                      type="button"
                      onClick={() =>
                        updateDesign({
                          colors: ['#000000', '#000000', '#000000'],
                          grainIntensity: 0,
                          vignette: 0,
                          showFrame: false,
                          showMetadata: false,
                          showSubtitle: false,
                          layout: 'minimal',
                        })
                      }
                      className="text-[11px] text-zinc-400 hover:text-zinc-100 cursor-pointer"
                    >
                      Reset to Pure OLED Black
                    </button>
                  )}
                </div>
                <select
                  value={cover.design.brandLogo ?? 'none'}
                  onChange={(e) => {
                    const nextBrand = e.target.value as StreamingBrandId;
                    if (nextBrand !== 'none') {
                      updateDesign({
                        brandLogo: nextBrand,
                        colors: ['#000000', '#000000', '#000000'],
                        grainIntensity: 0,
                        vignette: 0,
                        layout: 'minimal',
                        showFrame: false,
                        showMetadata: false,
                        showSubtitle: false,
                      });
                    } else {
                      updateDesign({ brandLogo: 'none' });
                    }
                  }}
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-200 focus:border-zinc-500 focus:outline-none"
                >
                  <option value="none">None (Custom Cover Typography)</option>
                  {STREAMING_BRANDS.map((brand) => (
                    <option key={brand.id} value={brand.id}>
                      {brand.label} — Official Colored Logo
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1.5">
                <div className="flex justify-between text-xs text-zinc-400">
                  <span>{cover.design.brandLogo && cover.design.brandLogo !== 'none' ? 'Logo Scale' : 'Title Scale'}</span>
                  <span className="font-mono tabular-nums">
                    {Math.round(cover.design.titleScale * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={70}
                  max={135}
                  value={Math.round(cover.design.titleScale * 100)}
                  onChange={(e) => updateDesign({ titleScale: Number(e.target.value) / 100 })}
                  className="w-full"
                />
              </label>

              <label className="space-y-1.5">
                <span className="block text-xs text-zinc-400">Geometric Emblem</span>
                <select
                  value={cover.design.emblem}
                  onChange={(e) => updateDesign({ emblem: e.target.value as EmblemType })}
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-xs text-zinc-200 focus:border-zinc-500 focus:outline-none"
                >
                  {EMBLEMS.map((em) => (
                    <option key={em.key} value={em.key}>
                      {em.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-5 pt-1 text-xs text-zinc-300">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={cover.design.showFrame}
                  onChange={(e) => updateDesign({ showFrame: e.target.checked })}
                  className="h-4 w-4 rounded border-zinc-700 bg-zinc-900 accent-zinc-100"
                />
                Hairline Frame
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={cover.design.showMetadata}
                  onChange={(e) => updateDesign({ showMetadata: e.target.checked })}
                  className="h-4 w-4 rounded border-zinc-700 bg-zinc-900 accent-zinc-100"
                />
                Catalog Tags
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={cover.design.showSubtitle !== false}
                  onChange={(e) => updateDesign({ showSubtitle: e.target.checked })}
                  className="h-4 w-4 rounded border-zinc-700 bg-zinc-900 accent-zinc-100"
                />
                Subtitle
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={cover.design.uppercaseTitle}
                  onChange={(e) => updateDesign({ uppercaseTitle: e.target.checked })}
                  className="h-4 w-4 rounded border-zinc-700 bg-zinc-900 accent-zinc-100"
                />
                Uppercase Title
              </label>
            </div>
          </section>

          <hr className="border-zinc-800/80" />

          {/* Delete Catalog */}
          <div className="flex items-center justify-between">
            <span className="text-xs text-zinc-500">
              Remove this catalog cover from your workspace library
            </span>
            <button
              type="button"
              onClick={() => onDelete(cover.id)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-rose-400 hover:text-rose-300 cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Delete Cover
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
