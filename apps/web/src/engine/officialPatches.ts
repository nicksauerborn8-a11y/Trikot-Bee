import type { LogoZoneId } from '@trikot-bee/shared';

export type PatchCategory = 'league' | 'europe' | 'fifa' | 'stars';

export interface OfficialPatch {
  id: string;
  name: string;
  category: PatchCategory;
  assetUrl: string;
  defaultZone: LogoZoneId;
  defaultScale: number;
  defaultOffsetY?: number;
}

export const PATCH_CATEGORIES: readonly { id: 'all' | PatchCategory; label: string }[] = [
  { id: 'all', label: 'Alle' },
  { id: 'league', label: 'Liga' },
  { id: 'europe', label: 'Europa' },
  { id: 'fifa', label: 'FIFA' },
  { id: 'stars', label: 'Sterne' },
];

export const OFFICIAL_PATCHES: readonly OfficialPatch[] = [
  {
    id: 'bundesliga',
    name: 'Bundesliga',
    category: 'league',
    assetUrl: '/patches/bundesliga.svg',
    defaultZone: 'sleeve_right',
    defaultScale: 0.85,
  },
  {
    id: 'bundesliga-2',
    name: '2. Bundesliga',
    category: 'league',
    assetUrl: '/patches/bundesliga-2.svg',
    defaultZone: 'sleeve_right',
    defaultScale: 0.85,
  },
  {
    id: 'dfb-pokal',
    name: 'DFB-Pokal',
    category: 'league',
    assetUrl: '/patches/dfb-pokal.svg',
    defaultZone: 'sleeve_right',
    defaultScale: 0.85,
  },
  {
    id: 'premier-league',
    name: 'Premier League',
    category: 'league',
    assetUrl: '/patches/premier-league.svg',
    defaultZone: 'sleeve_right',
    defaultScale: 0.85,
  },
  {
    id: 'laliga',
    name: 'LaLiga',
    category: 'league',
    assetUrl: '/patches/laliga.svg',
    defaultZone: 'sleeve_right',
    defaultScale: 0.85,
  },
  {
    id: 'serie-a',
    name: 'Serie A',
    category: 'league',
    assetUrl: '/patches/serie-a.svg',
    defaultZone: 'sleeve_right',
    defaultScale: 0.85,
  },
  {
    id: 'ligue-1',
    name: 'Ligue 1',
    category: 'league',
    assetUrl: '/patches/ligue-1.svg',
    defaultZone: 'sleeve_right',
    defaultScale: 0.85,
  },
  {
    id: 'ucl-starball',
    name: 'Champions League',
    category: 'europe',
    assetUrl: '/patches/ucl-starball.svg',
    defaultZone: 'sleeve_right',
    defaultScale: 0.88,
  },
  {
    id: 'uefa-respect',
    name: 'UEFA Respect',
    category: 'europe',
    assetUrl: '/patches/uefa-respect.svg',
    defaultZone: 'sleeve_left',
    defaultScale: 0.85,
  },
  {
    id: 'uel',
    name: 'Europa League',
    category: 'europe',
    assetUrl: '/patches/uel.svg',
    defaultZone: 'sleeve_right',
    defaultScale: 0.85,
  },
  {
    id: 'fifa-world-champions',
    name: 'FIFA Weltmeister',
    category: 'fifa',
    assetUrl: '/patches/fifa-world-champions.svg',
    defaultZone: 'chest_center',
    defaultScale: 0.52,
    defaultOffsetY: -0.45,
  },
  {
    id: 'fifa-club-wc',
    name: 'FIFA Klub-WM',
    category: 'fifa',
    assetUrl: '/patches/fifa-club-wc.svg',
    defaultZone: 'chest_center',
    defaultScale: 0.52,
    defaultOffsetY: -0.45,
  },
  {
    id: 'stars-1',
    name: '1 Meisterstern',
    category: 'stars',
    assetUrl: '/patches/stars-1.svg',
    defaultZone: 'chest_left',
    defaultScale: 0.72,
    defaultOffsetY: -0.58,
  },
  {
    id: 'stars-2',
    name: '2 Meistersterne',
    category: 'stars',
    assetUrl: '/patches/stars-2.svg',
    defaultZone: 'chest_left',
    defaultScale: 0.72,
    defaultOffsetY: -0.58,
  },
  {
    id: 'stars-3',
    name: '3 Meistersterne',
    category: 'stars',
    assetUrl: '/patches/stars-3.svg',
    defaultZone: 'chest_left',
    defaultScale: 0.72,
    defaultOffsetY: -0.58,
  },
  {
    id: 'stars-4',
    name: '4 Meistersterne',
    category: 'stars',
    assetUrl: '/patches/stars-4.svg',
    defaultZone: 'chest_left',
    defaultScale: 0.72,
    defaultOffsetY: -0.58,
  },
  {
    id: 'stars-5',
    name: '5 Meistersterne',
    category: 'stars',
    assetUrl: '/patches/stars-5.svg',
    defaultZone: 'chest_left',
    defaultScale: 0.72,
    defaultOffsetY: -0.58,
  },
];
