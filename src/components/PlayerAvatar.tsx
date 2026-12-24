import React from 'react';

export interface AvatarOption {
  id: string;
  label: string;
}

export const AVATAR_OPTIONS: AvatarOption[] = [
  { id: 'ace',     label: 'Maverick'  },
  { id: 'queen',   label: 'Vesper'    },
  { id: 'phantom', label: 'Kairo'     },
  { id: 'baron',   label: 'Baron'     },
  { id: 'fox',     label: 'Kitsune'   },
  { id: 'wolf',    label: 'Dante'     },
  { id: 'crown',   label: 'Sovereign' },
  { id: 'knight',  label: 'Vanguard'  },
  { id: 'jester',  label: 'Gambit'    },
  { id: 'cat',     label: 'Shadow'    },
];

const VALID_IDS = new Set(AVATAR_OPTIONS.map((a) => a.id));

export function normalizeAvatarId(raw: string | null | undefined): string {
  if (raw && VALID_IDS.has(raw)) return raw;
  return 'ace';
}

interface PlayerAvatarProps {
  avatar: string;
  team?: 'A' | 'B';
  className?: string;
}

/**
 * Crisp, custom-illustrated vector gaming portraits — zero blurry OS emojis.
 * When `team` is provided on the table/lobby, unifies the portrait backdrop into
 * Team A (Emerald) vs Team B (Crimson) studio lighting for instant team recognition.
 */
export const PlayerAvatar: React.FC<PlayerAvatarProps> = React.memo(({
  avatar,
  team,
  className = 'w-full h-full',
}) => {
  const id = normalizeAvatarId(avatar);

  // Team-unified backdrop override when seated at a table
  const bgTop =
    team === 'A' ? '#0f7655' : team === 'B' ? '#9f1239' : null;
  const bgBot =
    team === 'A' ? '#04261b' : team === 'B' ? '#2b0713' : null;
  const gId = `av-${id}-${team ?? 'def'}`;

  switch (id) {
    // 1. Maverick — Gold Aviators & Crimson Collar
    case 'ace':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <defs>
            <linearGradient id={gId} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor={bgTop ?? '#1e3a5f'} />
              <stop offset="100%" stopColor={bgBot ?? '#0f172a'} />
            </linearGradient>
          </defs>
          <rect width="64" height="64" rx="32" fill={`url(#${gId})`} />
          {/* Shoulders / Jacket */}
          <path d="M10 62C12 49 20 44 32 44C44 44 52 49 54 62Z" fill="#7f1d1d" />
          <path d="M25 45L32 56L39 45Z" fill="#fef3c7" />
          {/* Head */}
          <circle cx="32" cy="28" r="13" fill="#f3c69f" />
          {/* Slick Hair */}
          <path d="M19 25C19 16 25 12 34 12C41 12 45 16 45 24C42 19 36 18 28 19C23 20 21 22 19 25Z" fill="#18181b" />
          {/* Gold Aviator Shades */}
          <rect x="20" y="25" width="11" height="7" rx="3" fill="#09090b" stroke="#f5c969" strokeWidth="1.6" />
          <rect x="33" y="25" width="11" height="7" rx="3" fill="#09090b" stroke="#f5c969" strokeWidth="1.6" />
          <line x1="31" y1="27.5" x2="33" y2="27.5" stroke="#f5c969" strokeWidth="1.6" />
          <path d="M22 27L25 27" stroke="#fde68a" strokeWidth="1.2" strokeLinecap="round" opacity="0.7" />
          <path d="M35 27L38 27" stroke="#fde68a" strokeWidth="1.2" strokeLinecap="round" opacity="0.7" />
          {/* Confident smirk */}
          <path d="M28 35.5C30.5 37 33.5 37 36 35" stroke="#7c2d12" strokeWidth="1.6" strokeLinecap="round" fill="none" />
        </svg>
      );

    // 2. Vesper — Emerald Hooded Strategist & Gold Diadem
    case 'queen':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <defs>
            <linearGradient id={gId} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor={bgTop ?? '#065f46'} />
              <stop offset="100%" stopColor={bgBot ?? '#042f2e'} />
            </linearGradient>
          </defs>
          <rect width="64" height="64" rx="32" fill={`url(#${gId})`} />
          {/* Cloak & Hood */}
          <path d="M12 62C13 44 19 14 32 12C45 14 51 44 52 62Z" fill="#0f766e" stroke="#2dd4bf" strokeWidth="1.2" />
          {/* Face */}
          <ellipse cx="32" cy="31" rx="11" ry="12.5" fill="#f7d5ba" />
          {/* Dark hair framing */}
          <path d="M21 28C22 20 26 18 32 18C38 18 42 20 43 28C40 23 36 22 32 22C28 22 24 23 21 28Z" fill="#1c1917" />
          {/* Gold Tiara Jewel */}
          <path d="M24 21L32 15L40 21L32 23Z" fill="#f5c969" stroke="#78350f" strokeWidth="1" />
          <circle cx="32" cy="19.5" r="1.8" fill="#10b981" />
          {/* Sharp Eyes */}
          <path d="M25.5 30.5L29.5 31" stroke="#18181b" strokeWidth="2" strokeLinecap="round" />
          <path d="M38.5 30.5L34.5 31" stroke="#18181b" strokeWidth="2" strokeLinecap="round" />
          {/* Ruby lips */}
          <path d="M29 37C31 38.4 33 38.4 35 37" stroke="#be123c" strokeWidth="1.8" strokeLinecap="round" fill="none" />
        </svg>
      );

    // 3. Kairo — Cyber-Noir Masked Card Sharp
    case 'phantom':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <defs>
            <linearGradient id={gId} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor={bgTop ?? '#1e1b4b'} />
              <stop offset="100%" stopColor={bgBot ?? '#09090b'} />
            </linearGradient>
          </defs>
          <rect width="64" height="64" rx="32" fill={`url(#${gId})`} />
          <path d="M11 62C14 48 21 44 32 44C43 44 50 48 53 62Z" fill="#1e293b" />
          {/* High Tech Collar */}
          <path d="M19 46L32 54L45 46L42 40H22Z" fill="#0f172a" stroke="#38bdf8" strokeWidth="1.2" />
          {/* Helmet / Mask */}
          <path d="M19 29C19 19 24.5 14 32 14C39.5 14 45 19 45 29C45 38 39.5 43 32 43C24.5 43 19 38 19 29Z" fill="#27272a" stroke="#52525b" strokeWidth="1.2" />
          {/* Glowing Neon Cyan/Gold Visor */}
          <path d="M20 26H44L41 32H23Z" fill="#0ea5e9" />
          <path d="M23 28H41" stroke="#e0f2fe" strokeWidth="1.8" strokeLinecap="round" />
          {/* Gold Spade emblem on forehead */}
          <path d="M32 17L29.5 21.5H34.5Z" fill="#f5c969" />
        </svg>
      );

    // 4. Baron — High-Roller Top Hat & Gold Monocle
    case 'baron':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <defs>
            <linearGradient id={gId} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor={bgTop ?? '#451a03'} />
              <stop offset="100%" stopColor={bgBot ?? '#1c0f08'} />
            </linearGradient>
          </defs>
          <rect width="64" height="64" rx="32" fill={`url(#${gId})`} />
          {/* Tuxedo */}
          <path d="M10 62C12 49 20 45 32 45C44 45 52 49 54 62Z" fill="#18181b" />
          <path d="M27 46L32 55L37 46Z" fill="#fafaf9" />
          {/* Gold Bowtie */}
          <path d="M27 47L32 49.5L27 52Z M37 47L32 49.5L37 52Z" fill="#f5c969" />
          {/* Face */}
          <circle cx="32" cy="33" r="11.5" fill="#ecc49d" />
          {/* Top Hat */}
          <rect x="21" y="9" width="22" height="14" rx="2" fill="#18181b" stroke="#52525b" strokeWidth="1" />
          <rect x="21" y="19" width="22" height="3.2" fill="#d97706" />
          <rect x="14" y="22" width="36" height="3.2" rx="1.6" fill="#09090b" />
          {/* Monocle & Eyes */}
          <circle cx="27.5" cy="31.5" r="1.4" fill="#18181b" />
          <circle cx="36.5" cy="31.5" r="4.2" fill="rgba(253,230,138,0.22)" stroke="#f5c969" strokeWidth="1.6" />
          <circle cx="36.5" cy="31.5" r="1.3" fill="#18181b" />
          {/* Stylish Mustache */}
          <path d="M25 38C28 36 30.5 36.5 32 38C33.5 36.5 36 36 39 38C37 40 34 40 32 39C30 40 27 40 25 38Z" fill="#27272a" />
        </svg>
      );

    // 5. Kitsune — Crimson & Gold Royal Fox Mask
    case 'fox':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <defs>
            <linearGradient id={gId} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor={bgTop ?? '#7f1d1d'} />
              <stop offset="100%" stopColor={bgBot ?? '#1f0912'} />
            </linearGradient>
          </defs>
          <rect width="64" height="64" rx="32" fill={`url(#${gId})`} />
          {/* Ears */}
          <path d="M16 30L14 11L28 21Z" fill="#fffbeb" stroke="#d97706" strokeWidth="1.4" strokeLinejoin="round" />
          <path d="M48 30L50 11L36 21Z" fill="#fffbeb" stroke="#d97706" strokeWidth="1.4" strokeLinejoin="round" />
          <path d="M17.5 25L16.5 15L24 21Z" fill="#dc2626" />
          <path d="M46.5 25L47.5 15L40 21Z" fill="#dc2626" />
          {/* Geometric Fox Mask */}
          <path d="M15 28C15 21 22 18 32 18C42 18 49 21 49 28L32 52Z" fill="#fffbeb" />
          {/* Crimson Mask Markings */}
          <path d="M20 27L28 31L22 33Z" fill="#dc2626" />
          <path d="M44 27L36 31L42 33Z" fill="#dc2626" />
          <path d="M32 21L35 26L32 29L29 26Z" fill="#f59e0b" />
          {/* Sharp Eyes */}
          <path d="M21 31L28 33.5" stroke="#18181b" strokeWidth="2.4" strokeLinecap="round" />
          <path d="M43 31L36 33.5" stroke="#18181b" strokeWidth="2.4" strokeLinecap="round" />
          {/* Nose */}
          <path d="M29.5 46H34.5L32 50Z" fill="#18181b" />
        </svg>
      );

    // 6. Dante — Silver-Indigo Alpha Wolf Crest
    case 'wolf':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <defs>
            <linearGradient id={gId} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor={bgTop ?? '#312e81'} />
              <stop offset="100%" stopColor={bgBot ?? '#0f172a'} />
            </linearGradient>
          </defs>
          <rect width="64" height="64" rx="32" fill={`url(#${gId})`} />
          {/* Ears */}
          <path d="M17 28L16 11L28 20Z" fill="#64748b" />
          <path d="M47 28L48 11L36 20Z" fill="#64748b" />
          {/* Wolf Head */}
          <path d="M15 28L23 19H41L49 28L45 43L32 53L19 43Z" fill="#94a3b8" />
          <path d="M21 30L32 22L43 30L39 46L32 52L25 46Z" fill="#e2e8f0" />
          {/* Glowing Amber Eyes */}
          <path d="M21.5 31L28 33.5L23.5 35Z" fill="#fbbf24" />
          <path d="M42.5 31L36 33.5L40.5 35Z" fill="#fbbf24" />
          {/* Snout */}
          <path d="M28.5 43H35.5L32 47.5Z" fill="#0f172a" />
        </svg>
      );

    // 7. Sovereign — Royal Gold Crown Emblem
    case 'crown':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <defs>
            <linearGradient id={gId} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor={bgTop ?? '#701a75'} />
              <stop offset="100%" stopColor={bgBot ?? '#1e1b4b'} />
            </linearGradient>
          </defs>
          <rect width="64" height="64" rx="32" fill={`url(#${gId})`} />
          <circle cx="32" cy="32" r="24" fill="none" stroke="rgba(253,224,71,0.3)" strokeWidth="1.2" />
          <path
            d="M14 43L17 22L26 31L32 16L38 31L47 22L50 43Z"
            fill="#f5c969"
            stroke="#fef3c7"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <rect x="15" y="43" width="34" height="6" rx="2.5" fill="#92400e" stroke="#fde68a" strokeWidth="1" />
          <circle cx="32" cy="13.5" r="2.6" fill="#fef08a" />
          <circle cx="24" cy="46" r="1.4" fill="#34d399" />
          <circle cx="32" cy="46" r="1.7" fill="#fb7185" />
          <circle cx="40" cy="46" r="1.4" fill="#34d399" />
        </svg>
      );

    // 8. Vanguard — Obsidian & Gold Knight Helm
    case 'knight':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <defs>
            <linearGradient id={gId} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor={bgTop ?? '#1f2937'} />
              <stop offset="100%" stopColor={bgBot ?? '#090d16'} />
            </linearGradient>
          </defs>
          <rect width="64" height="64" rx="32" fill={`url(#${gId})`} />
          {/* Plume */}
          <path d="M29 10C35 8 42 12 43 18H26C26 14 27 11 29 10Z" fill="#dc2626" />
          {/* Helm */}
          <path d="M18 28C18 19 24 14 32 14C40 14 46 19 46 28V42L32 52L18 42Z" fill="#475569" stroke="#f5c969" strokeWidth="1.6" />
          {/* T-Visor */}
          <path d="M22 28H42V32H34V44H30V32H22Z" fill="#09090b" />
          {/* Glowing eyes inside slit */}
          <rect x="24" y="29.3" width="5" height="1.5" rx="0.7" fill="#fde047" />
          <rect x="35" y="29.3" width="5" height="1.5" rx="0.7" fill="#fde047" />
        </svg>
      );

    // 9. Gambit — Violet & Gold Wild-Card Trickster
    case 'jester':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <defs>
            <linearGradient id={gId} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor={bgTop ?? '#4c1d95'} />
              <stop offset="100%" stopColor={bgBot ?? '#170b2b'} />
            </linearGradient>
          </defs>
          <rect width="64" height="64" rx="32" fill={`url(#${gId})`} />
          {/* Jester Hat */}
          <path d="M16 32C14 20 9 16 13 13C17 10 24 18 27 25C29 16 32 11 32 11C32 11 35 16 37 25C40 18 47 10 51 13C55 16 50 20 48 32Z" fill="#f59e0b" stroke="#fef08a" strokeWidth="1.3" strokeLinejoin="round" />
          <circle cx="12" cy="13" r="2.8" fill="#fef08a" />
          <circle cx="52" cy="13" r="2.8" fill="#fef08a" />
          {/* Masquerade Face */}
          <path d="M19 31H45L42 45L32 51L22 45Z" fill="#faf5ff" />
          <path d="M20 33H44L41 39L32 37L23 39Z" fill="#581c87" />
          <ellipse cx="26.5" cy="36" rx="2.4" ry="1.4" fill="#fde047" />
          <ellipse cx="37.5" cy="36" rx="2.4" ry="1.4" fill="#fde047" />
          <path d="M27 44C30 46.5 34 46.5 37 44" stroke="#581c87" strokeWidth="1.8" strokeLinecap="round" fill="none" />
        </svg>
      );

    // 10. Shadow — Sleek Midnight Panther
    case 'cat':
    default:
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <defs>
            <linearGradient id={gId} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor={bgTop ?? '#064e3b'} />
              <stop offset="100%" stopColor={bgBot ?? '#070d0b'} />
            </linearGradient>
          </defs>
          <rect width="64" height="64" rx="32" fill={`url(#${gId})`} />
          {/* Panther Ears */}
          <path d="M17 29L16 14L28 22Z" fill="#18181b" stroke="#34d399" strokeWidth="1.2" />
          <path d="M47 29L48 14L36 22Z" fill="#18181b" stroke="#34d399" strokeWidth="1.2" />
          {/* Head */}
          <ellipse cx="32" cy="34" rx="16" ry="14" fill="#18181b" stroke="#3f3f46" strokeWidth="1.2" />
          {/* Glowing Emerald Eyes */}
          <path d="M21 31C23 29.5 27 30 29 33C26.5 34.5 23 34 21 31Z" fill="#34d399" />
          <path d="M43 31C41 29.5 37 30 35 33C37.5 34.5 41 34 43 31Z" fill="#34d399" />
          <circle cx="25.5" cy="32" r="1.1" fill="#052e16" />
          <circle cx="38.5" cy="32" r="1.1" fill="#052e16" />
          {/* Gold nose & sleek whiskers */}
          <path d="M30 39H34L32 41.5Z" fill="#f5c969" />
        </svg>
      );
  }
});
