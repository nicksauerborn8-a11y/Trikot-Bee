import type {
  CollarTrim,
  CuffTrim,
  DesignConfig,
  JerseyCut,
  ManufacturerId,
  ShoulderTrim,
  SidePanel,
} from './designSchema.js';

export interface ManufacturerTemplate {
  id: ManufacturerId;
  name: string;
  tagline: string;
  defaults: {
    cut?: JerseyCut;
    shoulderTrim: ShoulderTrim;
    sidePanel: SidePanel;
    collarTrim: CollarTrim;
    cuffTrim: CuffTrim;
  };
}

export const MANUFACTURER_TEMPLATES: readonly ManufacturerTemplate[] = [
  {
    id: 'none',
    name: 'Blank / Neutral',
    tagline: 'Puristisch ohne Hersteller-Branding',
    defaults: {
      shoulderTrim: 'none',
      sidePanel: 'none',
      collarTrim: 'solid',
      cuffTrim: 'solid',
    },
  },
  {
    id: 'adidas',
    name: 'Adidas',
    tagline: '3 Schulter-Streifen & geschwungene Seitenbahn',
    defaults: {
      shoulderTrim: 'three-stripes',
      sidePanel: 'curved',
      collarTrim: 'tipped',
      cuffTrim: 'solid',
    },
  },
  {
    id: 'adidas-originals',
    name: 'Adidas Originals',
    tagline: 'Trefoil-Retro, 3 Streifen & gestreifte Bündchen',
    defaults: {
      cut: 'polo',
      shoulderTrim: 'three-stripes',
      sidePanel: 'none',
      collarTrim: 'tipped',
      cuffTrim: 'striped',
    },
  },
  {
    id: 'nike',
    name: 'Nike',
    tagline: 'Clean-Raglan-Look & atmungsaktives Seiten-Mesh',
    defaults: {
      cut: 'raglan',
      shoulderTrim: 'piping',
      sidePanel: 'mesh-vent',
      collarTrim: 'solid',
      cuffTrim: 'solid',
    },
  },
  {
    id: 'jordan',
    name: 'Jordan',
    tagline: 'Jumpman-Branding & moderner V-Ausschnitt',
    defaults: {
      cut: 'v-neck',
      shoulderTrim: 'piping',
      sidePanel: 'solid',
      collarTrim: 'tipped',
      cuffTrim: 'striped',
    },
  },
  {
    id: 'puma',
    name: 'Puma',
    tagline: 'Dynamischer Formstrip & sportliche Kontrastbündchen',
    defaults: {
      shoulderTrim: 'formstrip',
      sidePanel: 'solid',
      collarTrim: 'solid',
      cuffTrim: 'striped',
    },
  },
  {
    id: 'umbro',
    name: 'Umbro',
    tagline: 'Britisches Heritage mit Rauten-Bündchenband',
    defaults: {
      shoulderTrim: 'none',
      sidePanel: 'none',
      collarTrim: 'tipped',
      cuffTrim: 'diamond-tape',
    },
  },
  {
    id: 'new-balance',
    name: 'New Balance',
    tagline: 'Technisches Seiten-Mesh & zweigeteilter Kragen',
    defaults: {
      shoulderTrim: 'piping',
      sidePanel: 'mesh-vent',
      collarTrim: 'half-split',
      cuffTrim: 'solid',
    },
  },
  {
    id: 'kappa',
    name: 'Kappa',
    tagline: 'Italienisches Banda-Schulterband & Slim-Linie',
    defaults: {
      shoulderTrim: 'banda',
      sidePanel: 'solid',
      collarTrim: 'solid',
      cuffTrim: 'solid',
    },
  },
  {
    id: 'hummel',
    name: 'Hummel',
    tagline: 'Dänische Signature-Chevrons auf Schulter & Ärmel',
    defaults: {
      shoulderTrim: 'chevrons',
      sidePanel: 'none',
      collarTrim: 'tipped',
      cuffTrim: 'striped',
    },
  },
  {
    id: 'macron',
    name: 'Macron',
    tagline: 'Italienisches Teamwear-Cut mit geteiltem Kragen',
    defaults: {
      shoulderTrim: 'piping',
      sidePanel: 'curved',
      collarTrim: 'half-split',
      cuffTrim: 'striped',
    },
  },
  {
    id: 'joma',
    name: 'Joma',
    tagline: 'Doppel-Schulterstreifen & klassische Seitenbahn',
    defaults: {
      shoulderTrim: 'two-stripes',
      sidePanel: 'solid',
      collarTrim: 'solid',
      cuffTrim: 'striped',
    },
  },
  {
    id: 'jako',
    name: 'Jako',
    tagline: 'Signature-Schulterpunkte & Team-Seitenbahn',
    defaults: {
      shoulderTrim: 'dots',
      sidePanel: 'solid',
      collarTrim: 'solid',
      cuffTrim: 'solid',
    },
  },
  {
    id: 'erima',
    name: 'Erima',
    tagline: 'Doppel-Streifen & geschwungener Team-Schnitt',
    defaults: {
      shoulderTrim: 'two-stripes',
      sidePanel: 'curved',
      collarTrim: 'solid',
      cuffTrim: 'solid',
    },
  },
  {
    id: 'under-armour',
    name: 'Under Armour',
    tagline: 'Performance-Paspel & belüftete Seitenpanels',
    defaults: {
      shoulderTrim: 'piping',
      sidePanel: 'mesh-vent',
      collarTrim: 'solid',
      cuffTrim: 'solid',
    },
  },
  {
    id: 'castore',
    name: 'Castore',
    tagline: 'Moderne Flügel-Ästhetik mit Kontrastkragen',
    defaults: {
      cut: 'v-neck',
      shoulderTrim: 'piping',
      sidePanel: 'none',
      collarTrim: 'tipped',
      cuffTrim: 'striped',
    },
  },
  {
    id: 'reebok',
    name: 'Reebok',
    tagline: 'Klassischer Vector-Look & doppelter Schulterstreifen',
    defaults: {
      shoulderTrim: 'two-stripes',
      sidePanel: 'curved',
      collarTrim: 'tipped',
      cuffTrim: 'striped',
    },
  },
  {
    id: 'fila',
    name: 'Fila',
    tagline: 'Italienischer Heritage-Stil mit Paspel & Retro-Kragen',
    defaults: {
      cut: 'polo',
      shoulderTrim: 'piping',
      sidePanel: 'solid',
      collarTrim: 'tipped',
      cuffTrim: 'striped',
    },
  },
  {
    id: 'custom',
    name: 'Eigenes HST-Logo',
    tagline: 'Eigenes Hersteller-Logo hochladen & frei kombinieren',
    defaults: {
      shoulderTrim: 'none',
      sidePanel: 'none',
      collarTrim: 'solid',
      cuffTrim: 'solid',
    },
  },
] as const;

export function applyManufacturerTemplate(
  config: DesignConfig,
  manufacturerId: ManufacturerId
): DesignConfig {
  const tpl = MANUFACTURER_TEMPLATES.find((t) => t.id === manufacturerId);
  if (!tpl) return config;

  if (manufacturerId === 'custom') {
    return {
      ...config,
      manufacturer: 'custom',
      manufacturerLogoPosition:
        config.manufacturerLogoPosition === 'hidden'
          ? 'chest_right'
          : config.manufacturerLogoPosition,
    };
  }

  return {
    ...config,
    manufacturer: tpl.id,
    cut: tpl.defaults.cut ?? config.cut,
    shoulderTrim: tpl.defaults.shoulderTrim,
    sidePanel: tpl.defaults.sidePanel,
    collarTrim: tpl.defaults.collarTrim,
    cuffTrim: tpl.defaults.cuffTrim,
    manufacturerLogoPosition:
      tpl.id === 'none'
        ? 'hidden'
        : config.manufacturerLogoPosition === 'hidden'
          ? 'chest_right'
          : config.manufacturerLogoPosition,
  };
}

export interface KitPreset {
  id: string;
  name: string;
  subtitle: string;
  config: Partial<DesignConfig>;
}

export const KIT_PRESETS: readonly KitPreset[] = [
  {
    id: 'adidas-classic-home',
    name: '3-Streifen Klassik',
    subtitle: 'Weiß / Schwarz / Gold',
    config: {
      cut: 'set-in',
      manufacturer: 'adidas',
      baseColor: '#FFFFFF',
      sleeveColor: '#FFFFFF',
      accentColor: '#111111',
      secondaryAccentColor: '#D97706',
      collarColor: '#111111',
      cuffColor: '#111111',
      trimColor: '#111111',
      manufacturerLogoColor: '#111111',
      manufacturerLogoPosition: 'chest_right',
      shoulderTrim: 'three-stripes',
      sidePanel: 'curved',
      collarTrim: 'tipped',
      cuffTrim: 'solid',
      pattern: 'solid',
    },
  },
  {
    id: 'chest-hoop-heritage',
    name: 'Tradition Brustring',
    subtitle: 'Weiß / Rot (Polo)',
    config: {
      cut: 'polo',
      manufacturer: 'adidas-originals',
      baseColor: '#FFFFFF',
      sleeveColor: '#FFFFFF',
      accentColor: '#DC2626',
      secondaryAccentColor: '#111111',
      collarColor: '#FFFFFF',
      cuffColor: '#DC2626',
      trimColor: '#DC2626',
      manufacturerLogoColor: '#DC2626',
      manufacturerLogoPosition: 'chest_right',
      shoulderTrim: 'three-stripes',
      sidePanel: 'none',
      collarTrim: 'tipped',
      cuffTrim: 'striped',
      pattern: 'chest-band',
    },
  },
  {
    id: 'ajax-center-band',
    name: 'Mittelband Pro',
    subtitle: 'Weiß / Rot Mittelbalken',
    config: {
      cut: 'v-neck',
      manufacturer: 'adidas',
      baseColor: '#FFFFFF',
      sleeveColor: '#FFFFFF',
      accentColor: '#DC2626',
      secondaryAccentColor: '#111111',
      collarColor: '#DC2626',
      cuffColor: '#DC2626',
      trimColor: '#DC2626',
      manufacturerLogoColor: '#111111',
      manufacturerLogoPosition: 'chest_right',
      shoulderTrim: 'three-stripes',
      sidePanel: 'none',
      collarTrim: 'solid',
      cuffTrim: 'striped',
      pattern: 'center-band',
    },
  },
  {
    id: 'croatia-checker',
    name: 'Schachbrett',
    subtitle: 'Rot / Weiß / Marine',
    config: {
      cut: 'set-in',
      manufacturer: 'nike',
      baseColor: '#FFFFFF',
      sleeveColor: '#DC2626',
      accentColor: '#DC2626',
      secondaryAccentColor: '#1E3A5F',
      collarColor: '#1E3A5F',
      cuffColor: '#1E3A5F',
      trimColor: '#1E3A5F',
      manufacturerLogoColor: '#1E3A5F',
      manufacturerLogoPosition: 'chest_right',
      shoulderTrim: 'piping',
      sidePanel: 'mesh-vent',
      collarTrim: 'solid',
      cuffTrim: 'solid',
      pattern: 'checkerboard',
      patternScale: 1.0,
    },
  },
  {
    id: 'hummel-chevrons',
    name: 'Retro Chevrons',
    subtitle: 'Dunkelgrün / Gold',
    config: {
      cut: 'v-neck',
      manufacturer: 'hummel',
      baseColor: '#0F766E',
      sleeveColor: '#0F766E',
      accentColor: '#EAB308',
      secondaryAccentColor: '#FFFFFF',
      collarColor: '#111111',
      cuffColor: '#EAB308',
      trimColor: '#EAB308',
      manufacturerLogoColor: '#FFFFFF',
      manufacturerLogoPosition: 'chest_right',
      shoulderTrim: 'chevrons',
      sidePanel: 'none',
      collarTrim: 'tipped',
      cuffTrim: 'striped',
      pattern: 'pinstripes',
    },
  },
  {
    id: 'puma-formstrip-navy',
    name: 'Formstrip Night',
    subtitle: 'Marine / Cyan-Gold',
    config: {
      cut: 'raglan',
      manufacturer: 'puma',
      baseColor: '#1E3A5F',
      sleeveColor: '#111111',
      accentColor: '#D97706',
      secondaryAccentColor: '#FFFFFF',
      collarColor: '#111111',
      cuffColor: '#D97706',
      trimColor: '#D97706',
      manufacturerLogoColor: '#FFFFFF',
      manufacturerLogoPosition: 'chest_right',
      shoulderTrim: 'formstrip',
      sidePanel: 'solid',
      collarTrim: 'solid',
      cuffTrim: 'striped',
      pattern: 'diagonal-stripes',
    },
  },
  {
    id: 'kappa-banda-royal',
    name: 'Banda Azzurro',
    subtitle: 'Royalblau / Weiß',
    config: {
      cut: 'set-in',
      manufacturer: 'kappa',
      baseColor: '#1D4ED8',
      sleeveColor: '#1D4ED8',
      accentColor: '#FFFFFF',
      secondaryAccentColor: '#111111',
      collarColor: '#FFFFFF',
      cuffColor: '#FFFFFF',
      trimColor: '#FFFFFF',
      manufacturerLogoColor: '#FFFFFF',
      manufacturerLogoPosition: 'chest_right',
      shoulderTrim: 'banda',
      sidePanel: 'solid',
      collarTrim: 'solid',
      cuffTrim: 'solid',
      pattern: 'solid',
    },
  },
  {
    id: 'trikot-bee-honeycomb',
    name: 'Trikot-Bee Edition',
    subtitle: 'Anthrazit / Honig-Gold',
    config: {
      cut: 'set-in',
      manufacturer: 'none',
      baseColor: '#111111',
      sleeveColor: '#111111',
      accentColor: '#D97706',
      secondaryAccentColor: '#EAB308',
      collarColor: '#D97706',
      cuffColor: '#D97706',
      trimColor: '#D97706',
      manufacturerLogoColor: '#EAB308',
      manufacturerLogoPosition: 'hidden',
      shoulderTrim: 'piping',
      sidePanel: 'curved',
      collarTrim: 'tipped',
      cuffTrim: 'striped',
      pattern: 'honeycomb',
    },
  },
] as const;
