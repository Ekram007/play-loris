import React, { useId } from 'react';
import type { Card, Suit, TrumpChoice } from '../../shared/types';

// Glossy 3D-shaded vector suit icons (matching classic high-clarity card games)
export const SuitIcon: React.FC<{ suit: Suit; className?: string; glossy?: boolean }> = ({
  suit,
  className = 'w-5 h-5',
  glossy = true,
}) => {
  const uid = useId().replace(/:/g, '');
  const isRed = suit === 'hearts' || suit === 'diamonds';
  const gradId = `sg-${suit}-${uid}`;
  const shineId = `sh-${suit}-${uid}`;

  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      {glossy && (
        <defs>
          {isRed ? (
            <linearGradient id={gradId} x1="0.15" y1="0" x2="0.85" y2="1">
              <stop offset="0%" stopColor="#ff3b4e" />
              <stop offset="48%" stopColor="#dc1428" />
              <stop offset="100%" stopColor="#990a18" />
            </linearGradient>
          ) : (
            <linearGradient id={gradId} x1="0.15" y1="0" x2="0.85" y2="1">
              <stop offset="0%" stopColor="#3a3f4b" />
              <stop offset="48%" stopColor="#14171f" />
              <stop offset="100%" stopColor="#050608" />
            </linearGradient>
          )}
          <linearGradient id={shineId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.48" />
            <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
          </linearGradient>
        </defs>
      )}

      {suit === 'spades' && (
        <>
          <path
            fill={glossy ? `url(#${gradId})` : 'currentColor'}
            d="M16 2.5C12.2 7.8 4.5 13.4 4.5 19.1c0 3.5 2.7 6 6 6 2 0 3.5-.9 4.3-2.1-.1 2.2-1 4.4-3.1 5.8h8.6c-2.1-1.4-3-3.6-3.1-5.8.8 1.2 2.3 2.1 4.3 2.1 3.3 0 6-2.5 6-6C27.5 13.4 19.8 7.8 16 2.5z"
          />
          {glossy && (
            <path
              fill={`url(#${shineId})`}
              d="M16 5.2C13.2 9.4 7.5 14 7.5 18.2c0 1.4.7 2.5 1.9 3.1 1.8-4.8 4.5-8.4 6.6-16.1z"
            />
          )}
        </>
      )}

      {suit === 'hearts' && (
        <>
          <path
            fill={glossy ? `url(#${gradId})` : 'currentColor'}
            d="M16 29l-2-1.8C7 20.8 2.5 16.6 2.5 11.4 2.5 7.2 5.8 4 10 4c2.6 0 5 1.3 6 3.3C17 5.3 19.4 4 22 4c4.2 0 7.5 3.2 7.5 7.4 0 5.2-4.5 9.4-11.5 15.8L16 29z"
          />
          {glossy && (
            <ellipse
              cx="10.2"
              cy="9.8"
              rx="3.4"
              ry="2.2"
              transform="rotate(-28 10.2 9.8)"
              fill={`url(#${shineId})`}
            />
          )}
        </>
      )}

      {suit === 'diamonds' && (
        <>
          <path
            fill={glossy ? `url(#${gradId})` : 'currentColor'}
            d="M16 2.2L4.8 16 16 29.8 27.2 16 16 2.2z"
          />
          {glossy && (
            <path
              fill={`url(#${shineId})`}
              d="M16 4.5L7.4 15.5H16V4.5z"
            />
          )}
        </>
      )}

      {suit === 'clubs' && (
        <>
          <path
            fill={glossy ? `url(#${gradId})` : 'currentColor'}
            d="M16 3.2a5.6 5.6 0 0 0-5.6 5.6c0 1.9.9 3.5 2.3 4.5-.6-.2-1.2-.3-1.9-.3a5.8 5.8 0 1 0 4.4 9.5c-.2 2.2-1 4.2-3 5.7h7.6c-2-1.5-2.8-3.5-3-5.7a5.8 5.8 0 1 0 4.4-9.5c-.7 0-1.3.1-1.9.3 1.4-1 2.3-2.6 2.3-4.5A5.6 5.6 0 0 0 16 3.2z"
          />
          {glossy && (
            <circle cx="14.5" cy="7.5" r="2.2" fill={`url(#${shineId})`} />
          )}
        </>
      )}
    </svg>
  );
};

// Classic Colorful Illustrated Royal Character Portraits (K, Q, J)
const RoyalPortrait: React.FC<{ rank: 'K' | 'Q' | 'J'; suit: Suit; compact: boolean }> = ({
  rank,
  suit,
  compact,
}) => {
  const isRed = suit === 'hearts' || suit === 'diamonds';
  const robeMain = isRed ? '#c81e2b' : '#1d3557';
  const robeTrim = '#f5b82e';
  const robeAccent = isRed ? '#1d4ed8' : '#b91c1c';

  return (
    <svg
      viewBox="0 0 90 105"
      className={
        compact
          ? 'w-[40px] h-[48px] sm:w-[56px] sm:h-[68px]'
          : 'w-[56px] h-[66px] sm:w-[76px] sm:h-[90px]'
      }
      aria-hidden="true"
    >
      {/* Royal Tunic / Shoulders */}
      <path
        d="M8 103C10 74 22 65 45 65C68 65 80 74 82 103Z"
        fill={robeMain}
        stroke="#1c1917"
        strokeWidth="2.2"
      />
      {/* Ornate Diagonal Gold Sash & Geometric Collar */}
      <path d="M16 103L34 68L45 77L56 68L74 103Z" fill={robeAccent} stroke={robeTrim} strokeWidth="2" />
      <path d="M31 68L45 84L59 68" fill="none" stroke={robeTrim} strokeWidth="3.5" strokeLinejoin="round" />
      {/* Gold Tunic Medallion on Chest */}
      <circle cx="45" cy="89" r="9.5" fill="#fffbeb" stroke={robeTrim} strokeWidth="2.2" />
      {suit === 'hearts' && (
        <path d="M45 94.5l-.8-.7C41 91 39 89.2 39 87c0-1.7 1.3-3 3-3 1 0 2 .5 3 1.4 1-.9 2-1.4 3-1.4 1.7 0 3 1.3 3 3 0 2.2-2 4-5.2 6.8l-.8.7z" fill="#dc1428" />
      )}
      {suit === 'diamonds' && (
        <path d="M45 82.5L40 89l5 6.5 5-6.5-5-6.5z" fill="#dc1428" />
      )}
      {suit === 'spades' && (
        <path d="M45 83c-1.8 2.6-5 5-5 7.4 0 1.5 1.1 2.6 2.5 2.6.9 0 1.6-.4 2-1-.1 1-.4 1.9-1.2 2.5h3.4c-.8-.6-1.1-1.5-1.2-2.5.4.6 1.1 1 2 1 1.4 0 2.5-1.1 2.5-2.6 0-2.4-3.2-4.8-5-7.4z" fill="#14171f" />
      )}
      {suit === 'clubs' && (
        <path d="M45 83.2a2.4 2.4 0 0 0-2.4 2.4c0 .8.4 1.5 1 1.9-.3-.1-.5-.1-.8-.1a2.5 2.5 0 1 0 1.9 4.1c-.1.9-.4 1.8-1.2 2.4h3c-.8-.6-1.1-1.5-1.2-2.4a2.5 2.5 0 1 0 1.9-4.1c-.3 0-.5 0-.8.1.6-.4 1-1.1 1-1.9a2.4 2.4 0 0 0-2.4-2.4z" fill="#14171f" />
      )}

      {/* Neck */}
      <rect x="39" y="56" width="12" height="11" rx="4" fill="#f3c69f" />

      {/* Hair behind head */}
      {rank === 'Q' && (
        <path
          d="M23 42C22 25 32 18 45 18C58 18 68 25 67 42L69 65C63 62 59 60 57 58V44H33V58C31 60 27 62 21 65Z"
          fill="#2c1810"
          stroke="#1c1917"
          strokeWidth="1.8"
        />
      )}
      {rank === 'K' && (
        <path
          d="M25 40C25 27 33 22 45 22C57 22 65 27 65 40V54H25Z"
          fill="#d6d3d1"
          stroke="#44403c"
          strokeWidth="1.6"
        />
      )}
      {rank === 'J' && (
        <path
          d="M26 41C26 28 34 22 45 22C56 22 64 28 64 41V52H26Z"
          fill="#451a03"
          stroke="#1c1917"
          strokeWidth="1.6"
        />
      )}

      {/* Face */}
      <ellipse cx="45" cy="43" rx="15" ry="16" fill="#f8d2b0" stroke="#44403c" strokeWidth="1.6" />

      {/* Facial Features */}
      <circle cx="39" cy="41" r="1.9" fill="#1c1917" />
      <circle cx="51" cy="41" r="1.9" fill="#1c1917" />
      <path d="M35.5 37.5L42 38" stroke="#44403c" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M54.5 37.5L48 38" stroke="#44403c" strokeWidth="1.6" strokeLinecap="round" />

      {rank === 'K' && (
        <>
          {/* Regal White Beard & Mustache */}
          <path
            d="M31 46C32 58 38 64 45 64C52 64 58 58 59 46C55 50 50 51 45 51C40 51 35 50 31 46Z"
            fill="#e7e5e4"
            stroke="#57534e"
            strokeWidth="1.5"
          />
          <path
            d="M36 49C39 46.5 42 47 45 49C48 47 51 46.5 54 49"
            fill="none"
            stroke="#57534e"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          {/* Grand Golden King's Crown */}
          <path
            d="M25 29L27 11L37 20L45 7L53 20L63 11L65 29Z"
            fill="#fbbf24"
            stroke="#78350f"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <rect x="25" y="27" width="40" height="5.5" rx="2" fill={robeMain} stroke="#78350f" strokeWidth="1.5" />
          <circle cx="45" cy="5.5" r="2.6" fill="#fef08a" stroke="#78350f" strokeWidth="1.2" />
          <circle cx="36" cy="29.7" r="1.5" fill="#fef08a" />
          <circle cx="45" cy="29.7" r="1.8" fill="#34d399" />
          <circle cx="54" cy="29.7" r="1.5" fill="#fef08a" />
        </>
      )}

      {rank === 'Q' && (
        <>
          {/* Ruby Lips & Blush */}
          <circle cx="35.5" cy="46" r="2.3" fill="#fda4af" opacity="0.55" />
          <circle cx="54.5" cy="46" r="2.3" fill="#fda4af" opacity="0.55" />
          <path d="M41 50.5C43.5 52.5 46.5 52.5 49 50.5" fill="none" stroke="#be123c" strokeWidth="2.2" strokeLinecap="round" />
          {/* Golden Queen's Tiara */}
          <path
            d="M27 28C29 17 34 15 38 21C41 14 43 10 45 8C47 10 49 14 52 21C56 15 61 17 63 28Z"
            fill="#fbbf24"
            stroke="#78350f"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <circle cx="45" cy="21" r="2.8" fill="#e11d48" stroke="#fef08a" strokeWidth="1" />
        </>
      )}

      {rank === 'J' && (
        <>
          {/* Confident Smile */}
          <path d="M40 50C43 52 47 52 50 49.5" fill="none" stroke="#7c2d12" strokeWidth="2" strokeLinecap="round" />
          {/* Royal Knight/Page Cap with Gold Feather */}
          <path
            d="M23 30C24 18 35 12 52 14C62 15 67 21 67 29Z"
            fill={robeMain}
            stroke="#1c1917"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path d="M23 29H67" stroke="#fbbf24" strokeWidth="3.5" strokeLinecap="round" />
          <path d="M58 18C65 11 73 10 77 14C71 17 66 20 60 22Z" fill="#fbbf24" stroke="#78350f" strokeWidth="1.3" />
        </>
      )}
    </svg>
  );
};

// Classic Bold Supreme Joker Card (matching the crisp jumbo deck style)
const JokerCardFace: React.FC<{ size: 'hand' | 'table' | 'mini'; winRing: string }> = ({
  size,
  winRing,
}) => {
  const dim =
    size === 'hand'
      ? 'w-[70px] h-[102px] sm:w-[98px] sm:h-[140px]'
      : size === 'table'
        ? 'w-[54px] h-[78px] sm:w-[80px] sm:h-[114px]'
        : 'w-[56px] h-[82px] sm:w-[60px] sm:h-[88px]';

  const compact = size !== 'hand';

  return (
    <div
      className={`relative rounded-[9px] sm:rounded-[11px] border-2 border-amber-400 joker-face text-amber-200 overflow-hidden ${dim} ${winRing}`}
    >
      <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(135deg,rgba(255,255,255,0.22)_0%,transparent_45%,rgba(251,191,36,0.22)_100%)]" />
      <div className="absolute inset-[2px] sm:inset-[3px] rounded-[7px] sm:rounded-[8px] border border-amber-300/45 pointer-events-none" />

      {/* Crisp Vertical JOKER Index */}
      <div
        className={`absolute top-1 sm:top-1.5 left-1 sm:left-1.5 flex flex-col items-center leading-[0.92] sm:leading-[0.95] font-serif font-black text-amber-200 ${
          compact ? 'text-[6.5px] sm:text-[8px]' : 'text-[8px] sm:text-[10px]'
        }`}
      >
        <span>J</span>
        <span>O</span>
        <span>K</span>
        <span>E</span>
        <span>R</span>
      </div>

      {/* Illustrated Royal Jester Bust */}
      <div className="w-full h-full flex items-end justify-end pr-0.5 sm:pr-1 pb-0.5 relative z-10">
        <svg
          viewBox="0 0 84 94"
          className={
            compact
              ? 'w-[40px] h-[48px] sm:w-[54px] sm:h-[64px]'
              : 'w-[56px] h-[64px] sm:w-[74px] sm:h-[86px]'
          }
          aria-hidden="true"
        >
          {/* Colorful Jester Collar */}
          <path d="M10 92C14 68 24 62 44 62C64 62 74 68 78 92Z" fill="#7e22ce" stroke="#fde047" strokeWidth="2" />
          <path d="M18 65L30 78L44 66L58 78L70 65" fill="#fbbf24" stroke="#581c87" strokeWidth="1.8" strokeLinejoin="round" />
          {/* Jester Face */}
          <ellipse cx="44" cy="46" rx="14" ry="15" fill="#fef3c7" stroke="#581c87" strokeWidth="1.8" />
          <path d="M31 41H57L54 48L44 46L34 48Z" fill="#581c87" />
          <circle cx="38.5" cy="44.5" r="1.8" fill="#fde047" />
          <circle cx="49.5" cy="44.5" r="1.8" fill="#fde047" />
          <path d="M38 54C42 57.5 46 57.5 50 54" fill="none" stroke="#dc2626" strokeWidth="2.2" strokeLinecap="round" />
          {/* 3-Prong Gold & Crimson Jester Hat */}
          <path
            d="M22 36C18 22 10 17 14 12C19 8 28 17 33 26C36 16 40 8 44 8C48 8 52 16 55 26C60 17 69 8 74 12C78 17 70 22 66 36Z"
            fill="#f59e0b"
            stroke="#fef08a"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <circle cx="13" cy="12" r="3.5" fill="#fef08a" stroke="#78350f" strokeWidth="1.2" />
          <circle cx="44" cy="7" r="3.8" fill="#fef08a" stroke="#78350f" strokeWidth="1.2" />
          <circle cx="75" cy="12" r="3.5" fill="#fef08a" stroke="#78350f" strokeWidth="1.2" />
        </svg>
      </div>
    </div>
  );
};

interface PlayingCardProps {
  card: Card;
  trumpSuit: TrumpChoice | null;
  size?: 'hand' | 'table' | 'mini';
  highlightWin?: boolean;
}

export const PlayingCard: React.FC<PlayingCardProps> = React.memo(
  ({ card, trumpSuit, size = 'hand', highlightWin = false }) => {
    const winRing = highlightWin
      ? 'ring-[3px] ring-amber-300 shadow-[0_0_16px_rgba(251,191,36,0.65)] scale-[1.04]'
      : '';

    if (card.isJoker) {
      return <JokerCardFace size={size} winRing={winRing} />;
    }

    const suit = card.suit as Suit;
    const isRed = suit === 'hearts' || suit === 'diamonds';
    const isTrump = trumpSuit !== null && trumpSuit !== 'notrump' && suit === trumpSuit;
    const isCourt = card.rank === 'J' || card.rank === 'Q' || card.rank === 'K';

    const dim =
      size === 'hand'
        ? 'w-[70px] h-[102px] sm:w-[98px] sm:h-[140px]'
        : size === 'table'
          ? 'w-[54px] h-[78px] sm:w-[80px] sm:h-[114px]'
          : 'w-[56px] h-[82px] sm:w-[60px] sm:h-[88px]';

    const compact = size !== 'hand';

    return (
      <div
        className={`relative rounded-[9px] sm:rounded-[11px] bg-gradient-to-b from-white via-[#ffffff] to-[#f4f5f7] border shadow-md sm:shadow-[0_6px_14px_rgba(0,0,0,0.42)] overflow-hidden ${
          isRed ? 'text-[#d91628]' : 'text-[#12151c]'
        } ${
          isTrump
            ? 'border-amber-400 ring-2 ring-amber-400/80'
            : 'border-stone-400/70'
        } ${dim} ${winRing}`}
      >
      {/* Top Trump Gold Shimmer Bar */}
      {isTrump && (
        <div className="pointer-events-none absolute inset-x-0 top-0 h-[3px] sm:h-[4px] bg-gradient-to-r from-amber-300 via-amber-500 to-amber-300 z-30" />
      )}

      {/* JUMBO Classic Serif Top-Left Rank + Glossy Suit (100% readable at a glance!) */}
      <div
        className={`absolute flex flex-col items-center leading-none z-20 ${
          compact ? 'top-1 left-1 sm:left-1.5' : 'top-1 sm:top-1.5 left-1.5 sm:left-2'
        }`}
      >
        <span
          className={`font-serif font-bold tracking-tighter leading-[0.95] ${
            compact
              ? card.rank === '10'
                ? 'text-[14px] sm:text-[19px]'
                : 'text-[16px] sm:text-[22px]'
              : card.rank === '10'
                ? 'text-[19px] sm:text-[26px]'
                : 'text-[22px] sm:text-[31px]'
          }`}
        >
          {card.rank}
        </span>
        <SuitIcon
          suit={suit}
          glossy={false}
          className={
            compact
              ? 'w-3 h-3 sm:w-4 sm:h-4 mt-0.5'
              : 'w-4 h-4 sm:w-[22px] sm:h-[22px] mt-0.5'
          }
        />
      </div>

      {/* Subtle Trump Star in top-right */}
      {isTrump && (
        <span
          className={`absolute z-20 text-amber-500 font-black leading-none ${
            compact ? 'top-1 right-1 sm:top-1.5 sm:right-1.5 text-[9px] sm:text-[11px]' : 'top-1.5 right-1.5 sm:top-2 sm:right-2 text-[11px] sm:text-[13px]'
          }`}
          title="Trump"
        >
          ★
        </span>
      )}

      {/* Lower-Right Hero Art: Illustrated Royal Portrait (K/Q/J) OR Giant Glossy Suit Emblem (3–10, A) */}
      {isCourt ? (
        <div className="pointer-events-none absolute bottom-0 right-0.5 z-10">
          <RoyalPortrait rank={card.rank as 'K' | 'Q' | 'J'} suit={suit} compact={compact} />
        </div>
      ) : (
        <div
          className={`pointer-events-none absolute z-10 ${
            compact ? 'bottom-1 right-1 sm:bottom-1.5 sm:right-1.5' : 'bottom-1.5 right-1.5 sm:bottom-2 sm:right-2'
          }`}
        >
          <SuitIcon
            suit={suit}
            glossy
            className={
              compact
                ? card.rank === 'A'
                  ? 'w-8 h-8 sm:w-11 sm:h-11'
                  : 'w-7 h-7 sm:w-10 sm:h-10'
                : card.rank === 'A'
                  ? 'w-11 h-11 sm:w-[68px] sm:h-[68px]'
                  : 'w-10 h-10 sm:w-[60px] sm:h-[60px]'
            }
          />
        </div>
      )}
    </div>
  );
  },
  (prev, next) =>
    prev.card.id === next.card.id &&
    prev.trumpSuit === next.trumpSuit &&
    prev.size === next.size &&
    prev.highlightWin === next.highlightWin
);
