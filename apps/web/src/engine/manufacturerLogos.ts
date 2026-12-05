import type { ManufacturerId } from '@trikot-bee/shared';

/**
 * Generates clean, vector-sharp inline SVG brand marks for major kit manufacturers.
 * Returns null for 'none' (no mark) and 'custom' (user-uploaded HST logo).
 */
export function getManufacturerSvg(
  id: ManufacturerId,
  color: string
): string | null {
  const raw = buildRawManufacturerSvg(id, color);
  if (!raw) return null;
  // Explicit width/height ensures Chromium Image() reports non-zero naturalWidth/Height
  return raw.replace(
    /viewBox="0 0 (\d+) (\d+)"/,
    (_m, w, h) => `width="${Number(w) * 2}" height="${Number(h) * 2}" viewBox="0 0 ${w} ${h}"`
  );
}

function buildRawManufacturerSvg(
  id: ManufacturerId,
  color: string
): string | null {
  const c = /^#[0-9A-Fa-f]{6}$/.test(color) ? color : '#111111';

  switch (id) {
    case 'none':
    case 'custom':
      return null;

    case 'adidas':
      // Classic 3-bar mountain mark
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 84" fill="${c}">
        <polygon points="10,72 28,72 20,52 2,52"/>
        <polygon points="39,72 57,72 41,30 23,30"/>
        <polygon points="68,72 86,72 62,8 44,8"/>
      </svg>`;

    case 'adidas-originals':
      // Geometric Trefoil heritage petals + 3 base bars
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 96" fill="${c}">
        <path d="M60 10 C49 26 49 46 60 60 C71 46 71 26 60 10 Z"/>
        <path d="M22 30 C27 48 40 58 56 61 C48 44 36 33 22 30 Z"/>
        <path d="M98 30 C93 48 80 58 64 61 C72 44 84 33 98 30 Z"/>
        <rect x="20" y="65" width="80" height="5" rx="1"/>
        <rect x="24" y="73" width="72" height="5" rx="1"/>
        <rect x="28" y="81" width="64" height="5" rx="1"/>
      </svg>`;

    case 'nike':
      // Sleek curved checkmark swoosh
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 140 60" fill="${c}">
        <path d="M24 10 C12 24 8 42 22 49 C36 56 64 44 132 14 C82 32 45 40 31 35 C22 31 21 20 24 10 Z"/>
      </svg>`;

    case 'puma':
      // Dynamic leaping cat silhouette
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 80" fill="${c}">
        <path d="M14 60 C24 58 34 50 42 40 C48 33 56 30 68 29 L82 14 L89 19 L95 15 L97 22 L106 24 L103 31 L93 33 C84 38 78 46 80 56 L72 60 C68 50 67 43 58 43 C48 43 40 52 34 64 L26 62 C30 53 33 48 22 57 Z"/>
      </svg>`;

    case 'umbro':
      // Signature double diamond
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 140 72" fill="none" stroke="${c}" stroke-linejoin="miter">
        <polygon points="70,8 130,36 70,64 10,36" stroke-width="8"/>
        <polygon points="70,19 106,36 70,53 34,36" stroke-width="7"/>
      </svg>`;

    case 'new-balance':
      // Dynamic striped NB emblem
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 130 72" fill="${c}">
        <polygon points="10,60 22,60 36,14 24,14"/>
        <polygon points="30,60 44,60 56,14 42,14"/>
        <polygon points="24,14 38,14 54,60 40,60"/>
        <path d="M62 14 H102 C114 14 118 24 114 32 C110 38 104 40 100 41 C107 43 110 51 105 58 C100 63 92 60 80 60 H52 Z M73 24 L70 33 H92 C98 33 100 24 94 24 Z M67 42 L64 51 H88 C94 51 96 42 90 42 Z"/>
      </svg>`;

    case 'kappa':
      // Symmetric back-to-back seated figures silhouette
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 90" fill="${c}">
        <circle cx="48" cy="22" r="7"/>
        <circle cx="72" cy="22" r="7"/>
        <path d="M56 32 L38 56 L18 76 L28 78 L46 62 L57 44 Z"/>
        <path d="M64 32 L82 56 L102 76 L92 78 L74 62 L63 44 Z"/>
        <path d="M56 32 L44 58 L55 76 L58 58 Z"/>
        <path d="M64 32 L76 58 L65 76 L62 58 Z"/>
      </svg>`;

    case 'hummel':
      // Bumblebee wing emblem + twin chevrons
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 84" fill="${c}">
        <ellipse cx="60" cy="48" rx="14" ry="20"/>
        <path d="M56 32 C34 16 14 22 18 38 C22 50 42 46 52 42 Z"/>
        <path d="M64 32 C86 16 106 22 102 38 C98 50 78 46 68 42 Z"/>
        <polygon points="48,14 60,24 72,14 72,21 60,31 48,21"/>
      </svg>`;

    case 'macron':
      // Macron Hero geometric figure
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 96" fill="${c}">
        <circle cx="50" cy="18" r="9"/>
        <path d="M20 34 L50 48 L80 34 L74 44 L50 58 L26 44 Z"/>
        <path d="M40 54 L26 84 L38 84 L50 62 L62 84 L74 84 L60 54 Z"/>
      </svg>`;

    case 'joma':
      // Stylized J-wing mark
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 80" fill="${c}">
        <path d="M18 52 C28 66 56 68 74 52 L104 14 L84 14 L60 44 C50 56 34 56 26 44 Z"/>
        <polygon points="42,20 72,20 62,34 32,34"/>
      </svg>`;

    case 'jako':
      // Geometric double-dot river mark
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 130 70" fill="${c}">
        <circle cx="24" cy="20" r="8"/>
        <circle cx="48" cy="20" r="8"/>
        <path d="M14 38 C32 30 56 50 78 38 C96 28 108 34 118 42 L112 52 C100 44 88 42 74 50 C54 62 30 42 18 50 Z"/>
      </svg>`;

    case 'erima':
      // Three-wing dynamic crest
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 80" fill="${c}">
        <polygon points="16,58 70,16 86,16 32,58"/>
        <polygon points="42,58 84,26 100,26 58,58"/>
        <polygon points="68,58 98,36 112,36 82,58"/>
      </svg>`;

    case 'under-armour':
      // Interlocking UA arches
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 84" fill="none" stroke="${c}" stroke-width="11" stroke-linecap="round">
        <path d="M26 18 V40 C26 58 94 58 94 40 V18"/>
        <path d="M26 66 V44 C26 26 94 26 94 44 V66"/>
      </svg>`;

    case 'castore':
      // Twin precision wings
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 130 76" fill="${c}">
        <polygon points="10,20 58,36 52,44 16,32"/>
        <polygon points="22,38 56,46 50,54 28,48"/>
        <polygon points="120,20 72,36 78,44 114,32"/>
        <polygon points="108,38 74,46 80,54 102,48"/>
        <polygon points="65,16 71,36 65,58 59,36"/>
      </svg>`;
  }
}

export function getManufacturerDataUrl(
  id: ManufacturerId,
  color: string
): string | null {
  const svg = getManufacturerSvg(id, color);
  if (!svg) return null;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}
