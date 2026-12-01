export type ProviderType = 'AIOMetadata' | 'AIOStreams' | 'Custom';

export type CatalogMediaType = 'movie' | 'series' | 'anime' | 'channel' | 'collection';

export type CatalogGroup =
  | 'OLED Black'
  | 'Genres'
  | 'Discovery'
  | 'Streaming'
  | 'Curated'
  | 'Anime'
  | 'Quality & Streams'
  | 'Imported';

export type AspectRatioKey = 'poster' | 'landscape' | 'square' | 'banner';

export type GradientMode =
  | 'mesh'
  | 'aurora'
  | 'spotlight'
  | 'linear'
  | 'horizon'
  | 'duotone';

export type LayoutTemplate =
  | 'minimal'
  | 'centered'
  | 'editorial'
  | 'monograph'
  | 'emblem'
  | 'cinema';

export type FontStyle = 'display' | 'serif' | 'mono';

export type GrainStyle = 'fine' | 'coarse' | 'chromatic' | 'matte';

export type EmblemType =
  | 'none'
  | 'aperture'
  | 'film'
  | 'orbit'
  | 'prism'
  | 'wave'
  | 'grid'
  | 'play'
  | 'bolt'
  | 'crown'
  | 'spark';

export type StreamingBrandId =
  | 'none'
  | 'netflix'
  | 'appletv'
  | 'max'
  | 'hbo'
  | 'disney'
  | 'prime'
  | 'hulu'
  | 'paramount'
  | 'peacock'
  | 'discovery'
  | 'crunchyroll'
  | 'a24'
  | 'criterion'
  | 'mubi';

export type GenreArtId =
  | 'action'
  | 'adventure'
  | 'animation'
  | 'comedy'
  | 'crime'
  | 'drama'
  | 'documentary'
  | 'fantasy'
  | 'historical'
  | 'mystery'
  | 'musicals'
  | 'romance'
  | 'scifi'
  | 'thriller'
  | 'realitytv'
  | 'horror'
  | 'western';

export type ImageBlendMode = 'luminosity' | 'oled-poster';

export interface CoverDesign {
  colors: [string, string, string];
  textColor: string;
  gradientMode: GradientMode;
  angle: number;
  focalX: number; // 0 to 100
  focalY: number; // 0 to 100
  grainIntensity: number; // 0 to 100
  grainStyle: GrainStyle;
  layout: LayoutTemplate;
  fontStyle: FontStyle;
  titleScale: number; // 0.7 to 1.4
  uppercaseTitle: boolean;
  showFrame: boolean;
  showMetadata: boolean;
  showSubtitle?: boolean;
  vignette: number; // 0 to 100
  emblem: EmblemType;
  brandLogo?: StreamingBrandId;
  seed: number;
  customImageUrl?: string;
  customImageOpacity?: number;
  customImageBlend?: ImageBlendMode;
  genreArtId?: GenreArtId;
}

export interface CatalogCover {
  id: string;
  catalogId: string;
  title: string;
  subtitle: string;
  provider: ProviderType;
  mediaType: CatalogMediaType;
  group: CatalogGroup;
  sourceTag: string;
  aspectRatio: AspectRatioKey;
  design: CoverDesign;
  updatedAt: string;
}

export interface AspectRatioSpec {
  key: AspectRatioKey;
  label: string;
  ratioText: string;
  width: number;
  height: number;
  usage: string;
}

export interface ThemeCollection {
  id: string;
  name: string;
  description: string;
  defaultLayout: LayoutTemplate;
  defaultFont: FontStyle;
  defaultGrain: number;
  defaultGrainStyle: GrainStyle;
  defaultGradientMode: GradientMode;
  showFrame: boolean;
  defaultShowMetadata?: boolean;
  defaultShowSubtitle?: boolean;
  defaultEmblem?: EmblemType;
  palettes: Array<{
    colors: [string, string, string];
    textColor: string;
  }>;
}

export interface ManifestCatalogEntry {
  id: string;
  name: string;
  type: string;
  extra?: Array<{ name: string; isRequired?: boolean }>;
}

export interface ManifestImportResponse {
  addonName: string;
  addonId: string;
  addonDescription: string;
  providerGuess: ProviderType;
  catalogs: ManifestCatalogEntry[];
}
