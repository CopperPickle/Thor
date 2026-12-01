import type {
  AspectRatioKey,
  AspectRatioSpec,
  CatalogCover,
  CatalogGroup,
  CatalogMediaType,
  FontStyle,
  GenreArtId,
  ProviderType,
  StreamingBrandId,
  ThemeCollection,
} from '../types/cover';

export const ASPECT_RATIOS: Record<AspectRatioKey, AspectRatioSpec> = {
  poster: {
    key: 'poster',
    label: 'Poster',
    ratioText: '2:3',
    width: 1000,
    height: 1500,
    usage: 'Stremio · Plex · Jellyfin · AIOMetadata',
  },
  landscape: {
    key: 'landscape',
    label: 'Landscape',
    ratioText: '16:9',
    width: 1600,
    height: 900,
    usage: 'Omni · Fusion · Catalog Rows',
  },
  square: {
    key: 'square',
    label: 'Square',
    ratioText: '1:1',
    width: 1200,
    height: 1200,
    usage: 'Addon Icons · Playlists · Letterboxd',
  },
  banner: {
    key: 'banner',
    label: 'Banner',
    ratioText: '16:5',
    width: 1600,
    height: 500,
    usage: 'Collection Headers · Library Shelves',
  },
};

export const THEME_COLLECTIONS: ThemeCollection[] = [
  {
    id: 'oled-black',
    name: 'OLED Black',
    description: 'Pure #000000 pitch-black OLED canvas with crisp white typography and zero clutter.',
    defaultLayout: 'minimal',
    defaultFont: 'display',
    defaultGrain: 8,
    defaultGrainStyle: 'fine',
    defaultGradientMode: 'spotlight',
    showFrame: false,
    defaultShowMetadata: false,
    defaultShowSubtitle: false,
    defaultEmblem: 'none',
    palettes: [{ colors: ['#000000', '#000000', '#000000'], textColor: '#FFFFFF' }],
  },
];

const NOW = '2026-11-30T14:15:00.000Z';

export const GENRE_CHARACTER_ART: Array<{
  id: GenreArtId;
  label: string;
  characterLabel: string;
  imageUrl: string;
}> = [
  {
    id: 'action',
    label: 'Action',
    characterLabel: 'John Wick',
    imageUrl: '/src/assets/images/genre_action_wick_oled_1796077714412.jpg',
  },
  {
    id: 'adventure',
    label: 'Adventure',
    characterLabel: 'Indiana Jones',
    imageUrl: '/src/assets/images/genre_adventure_oled_1796076987387.jpg',
  },
  {
    id: 'animation',
    label: 'Animation',
    characterLabel: 'Homer Simpson (The Simpsons)',
    imageUrl: '/src/assets/images/genre_animation_simpsons_oled.jpg',
  },
  {
    id: 'comedy',
    label: 'Comedy',
    characterLabel: 'Chris Rock',
    imageUrl: '/src/assets/images/genre_comedy_chrisrock_oled_1796079515297.jpg',
  },
  {
    id: 'crime',
    label: 'Crime',
    characterLabel: 'Jules & Vincent (Pulp Fiction)',
    imageUrl: '/src/assets/images/genre_crime_pulpfiction_oled_1796078944109.jpg',
  },
  {
    id: 'drama',
    label: 'Drama',
    characterLabel: 'Walter White (Heisenberg)',
    imageUrl: '/src/assets/images/genre_drama_oled_1796077271296.jpg',
  },
  {
    id: 'documentary',
    label: 'Documentary',
    characterLabel: 'Expedition Cameraman',
    imageUrl: '/src/assets/images/genre_doc_cameraman_oled_1796078945470.jpg',
  },
  {
    id: 'fantasy',
    label: 'Fantasy',
    characterLabel: 'Gandalf the Grey',
    imageUrl: '/src/assets/images/genre_fantasy_wizard_oled_1796076984869.jpg',
  },
  {
    id: 'historical',
    label: 'Historical',
    characterLabel: 'King Leonidas (300)',
    imageUrl: '/src/assets/images/genre_historical_300_oled_1796079036860.jpg',
  },
  {
    id: 'mystery',
    label: 'Mystery',
    characterLabel: 'Sherlock Holmes (BBC)',
    imageUrl: '/src/assets/images/genre_mystery_sherlock_oled_1796077717430.jpg',
  },
  {
    id: 'musicals',
    label: 'Musicals',
    characterLabel: 'Dorothy Gale (Wizard of Oz)',
    imageUrl: '/src/assets/images/genre_musicals_oz_oled_1796077712898.jpg',
  },
  {
    id: 'romance',
    label: 'Romance',
    characterLabel: 'Rom-Com Couple',
    imageUrl: '/src/assets/images/genre_romance_romcom_oled_1796077720226.jpg',
  },
  {
    id: 'scifi',
    label: 'Sci-Fi',
    characterLabel: 'Deep-Space Astronaut',
    imageUrl: '/src/assets/images/genre_scifi_oled_bright.jpg',
  },
  {
    id: 'thriller',
    label: 'Thriller',
    characterLabel: 'Patrick Bateman (American Psycho)',
    imageUrl: '/src/assets/images/genre_thriller_bateman_oled_1796077968467.jpg',
  },
  {
    id: 'realitytv',
    label: 'Reality TV',
    characterLabel: 'Love Is Blind / Love Island',
    imageUrl: '/src/assets/images/genre_realitytv_dating_oled_1796078362173.jpg',
  },
  {
    id: 'horror',
    label: 'Horror',
    characterLabel: 'Ghostface (Scream)',
    imageUrl: '/src/assets/images/genre_horror_scream_oled_1796078360277.jpg',
  },
  {
    id: 'western',
    label: 'Western',
    characterLabel: 'Django Freeman (Django Unchained)',
    imageUrl: '/src/assets/images/genre_western_django_oled_studio.jpg',
  },
];

function makeGenrePoster(cfg: {
  id: string;
  catalogId: string;
  title: string;
  genreArtId: GenreArtId;
  imageUrl: string;
  mediaType?: CatalogMediaType;
  sourceTag?: string;
  fontStyle?: FontStyle;
  seed: number;
}): CatalogCover {
  return {
    id: cfg.id,
    catalogId: cfg.catalogId,
    title: cfg.title,
    subtitle: '',
    provider: 'AIOMetadata',
    mediaType: cfg.mediaType ?? 'movie',
    group: 'Genres',
    sourceTag: cfg.sourceTag ?? 'TMDB',
    aspectRatio: 'poster',
    updatedAt: NOW,
    design: {
      colors: ['#000000', '#000000', '#000000'],
      textColor: '#FFFFFF',
      gradientMode: 'spotlight',
      angle: 135,
      focalX: 50,
      focalY: 42,
      grainIntensity: 10,
      grainStyle: 'fine',
      layout: 'minimal',
      fontStyle: cfg.fontStyle ?? 'display',
      titleScale: 1.06,
      uppercaseTitle: false,
      showFrame: false,
      showMetadata: false,
      showSubtitle: false,
      vignette: 12,
      emblem: 'none',
      seed: cfg.seed,
      customImageUrl: cfg.imageUrl,
      customImageOpacity: 100,
      customImageBlend: 'oled-poster',
      genreArtId: cfg.genreArtId,
    },
  };
}

export const GENRE_OLED_POSTERS: CatalogCover[] = [
  makeGenrePoster({
    id: 'genre-oled-action',
    catalogId: 'tmdb.genre.action',
    title: 'Action',
    genreArtId: 'action',
    imageUrl: '/src/assets/images/genre_action_wick_oled_1796077714412.jpg',
    fontStyle: 'display',
    seed: 701,
  }),
  makeGenrePoster({
    id: 'genre-oled-adventure',
    catalogId: 'tmdb.genre.adventure',
    title: 'Adventure',
    genreArtId: 'adventure',
    imageUrl: '/src/assets/images/genre_adventure_oled_1796076987387.jpg',
    fontStyle: 'display',
    seed: 702,
  }),
  makeGenrePoster({
    id: 'genre-oled-animation',
    catalogId: 'tmdb.genre.animation',
    title: 'Animation',
    genreArtId: 'animation',
    imageUrl: '/src/assets/images/genre_animation_simpsons_oled.jpg',
    mediaType: 'movie',
    fontStyle: 'display',
    seed: 703,
  }),
  makeGenrePoster({
    id: 'genre-oled-comedy',
    catalogId: 'tmdb.genre.comedy',
    title: 'Comedy',
    genreArtId: 'comedy',
    imageUrl: '/src/assets/images/genre_comedy_chrisrock_oled_1796079515297.jpg',
    fontStyle: 'display',
    seed: 704,
  }),
  makeGenrePoster({
    id: 'genre-oled-crime',
    catalogId: 'tmdb.genre.crime',
    title: 'Crime',
    genreArtId: 'crime',
    imageUrl: '/src/assets/images/genre_crime_pulpfiction_oled_1796078944109.jpg',
    fontStyle: 'serif',
    seed: 705,
  }),
  makeGenrePoster({
    id: 'genre-oled-drama',
    catalogId: 'tmdb.genre.drama',
    title: 'Drama',
    genreArtId: 'drama',
    imageUrl: '/src/assets/images/genre_drama_oled_1796077271296.jpg',
    fontStyle: 'serif',
    seed: 706,
  }),
  makeGenrePoster({
    id: 'genre-oled-documentary',
    catalogId: 'tmdb.genre.documentary',
    title: 'Documentary',
    genreArtId: 'documentary',
    imageUrl: '/src/assets/images/genre_doc_cameraman_oled_1796078945470.jpg',
    mediaType: 'series',
    fontStyle: 'serif',
    seed: 707,
  }),
  makeGenrePoster({
    id: 'genre-oled-fantasy',
    catalogId: 'tmdb.genre.fantasy',
    title: 'Fantasy',
    genreArtId: 'fantasy',
    imageUrl: '/src/assets/images/genre_fantasy_wizard_oled_1796076984869.jpg',
    fontStyle: 'serif',
    seed: 708,
  }),
  makeGenrePoster({
    id: 'genre-oled-historical',
    catalogId: 'tmdb.genre.history',
    title: 'Historical',
    genreArtId: 'historical',
    imageUrl: '/src/assets/images/genre_historical_300_oled_1796079036860.jpg',
    fontStyle: 'serif',
    seed: 709,
  }),
  makeGenrePoster({
    id: 'genre-oled-mystery',
    catalogId: 'tmdb.genre.mystery',
    title: 'Mystery',
    genreArtId: 'mystery',
    imageUrl: '/src/assets/images/genre_mystery_sherlock_oled_1796077717430.jpg',
    fontStyle: 'serif',
    seed: 710,
  }),
  makeGenrePoster({
    id: 'genre-oled-musicals',
    catalogId: 'tmdb.genre.music',
    title: 'Musicals',
    genreArtId: 'musicals',
    imageUrl: '/src/assets/images/genre_musicals_oz_oled_1796077712898.jpg',
    fontStyle: 'serif',
    seed: 711,
  }),
  makeGenrePoster({
    id: 'genre-oled-romance',
    catalogId: 'tmdb.genre.romance',
    title: 'Romance',
    genreArtId: 'romance',
    imageUrl: '/src/assets/images/genre_romance_romcom_oled_1796077720226.jpg',
    fontStyle: 'serif',
    seed: 712,
  }),
  makeGenrePoster({
    id: 'genre-oled-scifi',
    catalogId: 'tmdb.genre.scifi',
    title: 'Sci-Fi',
    genreArtId: 'scifi',
    imageUrl: '/src/assets/images/genre_scifi_oled_bright.jpg',
    fontStyle: 'display',
    seed: 713,
  }),
  makeGenrePoster({
    id: 'genre-oled-thriller',
    catalogId: 'tmdb.genre.thriller',
    title: 'Thriller',
    genreArtId: 'thriller',
    imageUrl: '/src/assets/images/genre_thriller_bateman_oled_1796077968467.jpg',
    fontStyle: 'display',
    seed: 714,
  }),
  makeGenrePoster({
    id: 'genre-oled-realitytv',
    catalogId: 'tmdb.genre.reality',
    title: 'Reality TV',
    genreArtId: 'realitytv',
    imageUrl: '/src/assets/images/genre_realitytv_dating_oled_1796078362173.jpg',
    mediaType: 'series',
    fontStyle: 'display',
    seed: 715,
  }),
  makeGenrePoster({
    id: 'genre-oled-horror',
    catalogId: 'tmdb.genre.horror',
    title: 'Horror',
    genreArtId: 'horror',
    imageUrl: '/src/assets/images/genre_horror_scream_oled_1796078360277.jpg',
    fontStyle: 'serif',
    seed: 716,
  }),
  makeGenrePoster({
    id: 'genre-oled-western',
    catalogId: 'tmdb.genre.western',
    title: 'Western',
    genreArtId: 'western',
    imageUrl: '/src/assets/images/genre_western_django_oled_studio.jpg',
    fontStyle: 'serif',
    seed: 717,
  }),
];

function makeStreamingOledCover(cfg: {
  id: string;
  catalogId: string;
  title: string;
  brandLogo: StreamingBrandId;
  mediaType?: CatalogMediaType;
  sourceTag?: string;
  seed: number;
}): CatalogCover {
  return {
    id: cfg.id,
    catalogId: cfg.catalogId,
    title: cfg.title,
    subtitle: '',
    provider: 'AIOMetadata',
    mediaType: cfg.mediaType ?? 'series',
    group: 'Streaming',
    sourceTag: cfg.sourceTag ?? 'TMDB',
    aspectRatio: 'poster',
    updatedAt: NOW,
    design: {
      colors: ['#000000', '#000000', '#000000'],
      textColor: '#FFFFFF',
      gradientMode: 'spotlight',
      angle: 135,
      focalX: 50,
      focalY: 50,
      grainIntensity: 0,
      grainStyle: 'fine',
      layout: 'minimal',
      fontStyle: 'display',
      titleScale: 1,
      uppercaseTitle: false,
      showFrame: false,
      showMetadata: false,
      showSubtitle: false,
      vignette: 0,
      emblem: 'none',
      brandLogo: cfg.brandLogo,
      seed: cfg.seed,
    },
  };
}

export const STREAMING_OLED_COVERS: CatalogCover[] = [
  makeStreamingOledCover({
    id: 'aio-netflix',
    catalogId: 'tmdb.network.netflix',
    title: 'Netflix',
    brandLogo: 'netflix',
    seed: 201,
  }),
  makeStreamingOledCover({
    id: 'aio-appletv',
    catalogId: 'tmdb.network.appletv',
    title: 'Apple TV+',
    brandLogo: 'appletv',
    seed: 202,
  }),
  makeStreamingOledCover({
    id: 'aio-hbo',
    catalogId: 'tmdb.network.max',
    title: 'Max',
    brandLogo: 'max',
    seed: 203,
  }),
  makeStreamingOledCover({
    id: 'aio-disney-pixar',
    catalogId: 'tmdb.network.disney',
    title: 'Disney+',
    brandLogo: 'disney',
    mediaType: 'collection',
    seed: 206,
  }),
  makeStreamingOledCover({
    id: 'aio-prime-video',
    catalogId: 'tmdb.network.prime',
    title: 'Prime Video',
    brandLogo: 'prime',
    seed: 207,
  }),
  makeStreamingOledCover({
    id: 'aio-hulu',
    catalogId: 'tmdb.network.hulu',
    title: 'Hulu',
    brandLogo: 'hulu',
    seed: 208,
  }),
  makeStreamingOledCover({
    id: 'aio-paramount',
    catalogId: 'tmdb.network.paramount',
    title: 'Paramount+',
    brandLogo: 'paramount',
    seed: 209,
  }),
  makeStreamingOledCover({
    id: 'aio-peacock',
    catalogId: 'tmdb.network.peacock',
    title: 'Peacock',
    brandLogo: 'peacock',
    seed: 210,
  }),
  makeStreamingOledCover({
    id: 'aio-discovery-plus',
    catalogId: 'tmdb.network.discoveryplus',
    title: 'discovery+',
    brandLogo: 'discovery',
    seed: 213,
  }),
  makeStreamingOledCover({
    id: 'aio-crunchyroll',
    catalogId: 'mal.network.crunchyroll',
    title: 'Crunchyroll',
    brandLogo: 'crunchyroll',
    mediaType: 'anime',
    sourceTag: 'MAL',
    seed: 211,
  }),
  makeStreamingOledCover({
    id: 'aio-a24',
    catalogId: 'mdblist.studio.a24',
    title: 'A24',
    brandLogo: 'a24',
    mediaType: 'movie',
    sourceTag: 'MDBList',
    seed: 204,
  }),
  makeStreamingOledCover({
    id: 'aio-criterion',
    catalogId: 'mdblist.criterion',
    title: 'Criterion',
    brandLogo: 'criterion',
    mediaType: 'movie',
    sourceTag: 'MDBList',
    seed: 205,
  }),
  makeStreamingOledCover({
    id: 'aio-mubi',
    catalogId: 'mdblist.network.mubi',
    title: 'MUBI',
    brandLogo: 'mubi',
    mediaType: 'movie',
    sourceTag: 'MDBList',
    seed: 212,
  }),
];

function makeOledTextCover(cfg: {
  id: string;
  catalogId: string;
  title: string;
  provider?: ProviderType;
  mediaType?: CatalogMediaType;
  group: CatalogGroup;
  sourceTag?: string;
  fontStyle?: FontStyle;
  uppercaseTitle?: boolean;
  seed: number;
}): CatalogCover {
  return {
    id: cfg.id,
    catalogId: cfg.catalogId,
    title: cfg.title,
    subtitle: '',
    provider: cfg.provider ?? 'AIOMetadata',
    mediaType: cfg.mediaType ?? 'movie',
    group: cfg.group,
    sourceTag: cfg.sourceTag ?? 'TMDB',
    aspectRatio: 'poster',
    updatedAt: NOW,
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
      fontStyle: cfg.fontStyle ?? 'display',
      titleScale: 1.06,
      uppercaseTitle: cfg.uppercaseTitle ?? false,
      showFrame: false,
      showMetadata: false,
      showSubtitle: false,
      vignette: 0,
      emblem: 'none',
      seed: cfg.seed,
    },
  };
}

export const OLED_MINIMAL_COVERS: CatalogCover[] = [
  makeOledTextCover({
    id: 'oled-movies',
    catalogId: 'tmdb.movies.oled',
    title: 'Movies',
    group: 'OLED Black',
    seed: 901,
  }),
  makeOledTextCover({
    id: 'oled-series',
    catalogId: 'tvdb.series.oled',
    title: 'Series',
    mediaType: 'series',
    group: 'OLED Black',
    sourceTag: 'TVDB',
    seed: 902,
  }),
  makeOledTextCover({
    id: 'oled-anime',
    catalogId: 'mal.anime.oled',
    title: 'Anime',
    mediaType: 'anime',
    group: 'OLED Black',
    sourceTag: 'MAL',
    seed: 903,
  }),
  makeOledTextCover({
    id: 'oled-4k-uhd',
    catalogId: 'aiostreams.uhd.oled',
    title: '4K UHD',
    provider: 'AIOStreams',
    group: 'OLED Black',
    sourceTag: 'Debrid',
    seed: 904,
  }),
  makeOledTextCover({
    id: 'oled-trending',
    catalogId: 'tmdb.trending.oled',
    title: 'Trending',
    group: 'OLED Black',
    seed: 905,
  }),
  makeOledTextCover({
    id: 'oled-watchlist',
    catalogId: 'trakt.watchlist.oled',
    title: 'Watchlist',
    mediaType: 'collection',
    group: 'OLED Black',
    sourceTag: 'Trakt',
    fontStyle: 'serif',
    seed: 906,
  }),
];

export const INITIAL_COVERS: CatalogCover[] = [
  ...GENRE_OLED_POSTERS,
  ...STREAMING_OLED_COVERS,
  ...OLED_MINIMAL_COVERS,
  // Discovery (OLED Black)
  makeOledTextCover({
    id: 'aio-trending-movies',
    catalogId: 'tmdb.trending.movie',
    title: 'Trending Movies',
    group: 'Discovery',
    seed: 101,
  }),
  makeOledTextCover({
    id: 'aio-popular-series',
    catalogId: 'tmdb.popular.series',
    title: 'Popular Series',
    mediaType: 'series',
    group: 'Discovery',
    sourceTag: 'TVDB',
    seed: 102,
  }),
  makeOledTextCover({
    id: 'aio-top-rated',
    catalogId: 'tmdb.top.movie',
    title: 'Top Rated Cinema',
    group: 'Discovery',
    sourceTag: 'IMDb',
    fontStyle: 'serif',
    seed: 103,
  }),
  makeOledTextCover({
    id: 'aio-digital-releases',
    catalogId: 'mdblist.digital.new',
    title: 'New Digital Releases',
    group: 'Discovery',
    sourceTag: 'MDBList',
    seed: 104,
  }),
  makeOledTextCover({
    id: 'aio-box-office',
    catalogId: 'trakt.boxoffice',
    title: 'Box Office Hits',
    group: 'Discovery',
    sourceTag: 'Trakt',
    seed: 105,
  }),
  makeOledTextCover({
    id: 'aio-upcoming',
    catalogId: 'tmdb.upcoming.movie',
    title: 'Coming Soon',
    group: 'Discovery',
    seed: 106,
  }),
  // Anime & Curated (OLED Black)
  makeOledTextCover({
    id: 'aio-seasonal-anime',
    catalogId: 'mal.seasonal.anime',
    title: 'Seasonal Anime',
    mediaType: 'anime',
    group: 'Anime',
    sourceTag: 'MAL',
    seed: 301,
  }),
  makeOledTextCover({
    id: 'aio-ghibli',
    catalogId: 'mdblist.studio.ghibli',
    title: 'Studio Ghibli',
    mediaType: 'anime',
    group: 'Anime',
    sourceTag: 'MAL',
    fontStyle: 'serif',
    seed: 302,
  }),
  makeOledTextCover({
    id: 'aio-mdblist-top100',
    catalogId: 'mdblist.top100.all',
    title: 'MDBList Top 100',
    group: 'Curated',
    sourceTag: 'MDBList',
    fontStyle: 'mono',
    seed: 303,
  }),
  makeOledTextCover({
    id: 'aio-trakt-watchlist',
    catalogId: 'trakt.user.watchlist',
    title: 'Trakt Watchlist',
    mediaType: 'collection',
    group: 'Curated',
    sourceTag: 'Trakt',
    seed: 304,
  }),
  // Quality & Streams (OLED Black)
  makeOledTextCover({
    id: 'aios-4k-remux',
    catalogId: 'aiostreams.quality.remux4k',
    title: '4K HDR Remux',
    provider: 'AIOStreams',
    group: 'Quality & Streams',
    sourceTag: 'Debrid',
    fontStyle: 'mono',
    uppercaseTitle: true,
    seed: 401,
  }),
  makeOledTextCover({
    id: 'aios-dolby-vision',
    catalogId: 'aiostreams.format.dolbyvision',
    title: 'Dolby Vision',
    provider: 'AIOStreams',
    group: 'Quality & Streams',
    sourceTag: 'AIOStreams',
    seed: 402,
  }),
  makeOledTextCover({
    id: 'aios-cached-debrid',
    catalogId: 'aiostreams.debrid.cached',
    title: 'Instant Cached',
    provider: 'AIOStreams',
    mediaType: 'collection',
    group: 'Quality & Streams',
    sourceTag: 'Debrid',
    fontStyle: 'mono',
    seed: 403,
  }),
  makeOledTextCover({
    id: 'aios-live-sports',
    catalogId: 'aiostreams.live.channels',
    title: 'Live & Sports',
    provider: 'AIOStreams',
    mediaType: 'channel',
    group: 'Quality & Streams',
    sourceTag: 'Live',
    seed: 404,
  }),
  makeOledTextCover({
    id: 'aios-foreign-4k',
    catalogId: 'aiostreams.world.uhd',
    title: 'World Cinema 4K',
    provider: 'AIOStreams',
    group: 'Quality & Streams',
    sourceTag: 'AIOStreams',
    fontStyle: 'serif',
    seed: 405,
  }),
  makeOledTextCover({
    id: 'aios-director-cuts',
    catalogId: 'aiostreams.edition.extended',
    title: 'Director Cuts',
    provider: 'AIOStreams',
    group: 'Quality & Streams',
    sourceTag: 'Debrid',
    seed: 406,
  }),
];

export function slugifyFilename(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'catalog-cover';
}

export function getCoverSlug(title: string): string {
  return (
    title
      .toLowerCase()
      .replace(/\+/g, '-plus')
      .replace(/&/g, '-and-')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-+|-+$/g, '') || 'catalog-cover'
  );
}
