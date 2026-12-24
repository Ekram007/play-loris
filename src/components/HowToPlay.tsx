import React, { useEffect } from 'react';
import { X } from 'lucide-react';
import { PlayingCard } from './PlayingCard';
import type { Card } from '../../shared/types';

interface HowToPlayProps {
  open: boolean;
  onClose: () => void;
}

const DEMO_CARDS: Card[] = [
  { id: 'A_spades', suit: 'spades', rank: 'A', value: 14, isJoker: false },
  { id: '3_hearts', suit: 'hearts', rank: '3', value: 3, isJoker: false },
  { id: 'JOKER', suit: 'joker', rank: 'JOKER', value: 99, isJoker: true },
];

const SEATS_DEMO: ('A' | 'B')[] = ['A', 'B', 'A', 'B', 'A', 'B'];

export const HowToPlay: React.FC<HowToPlayProps> = ({ open, onClose }) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl max-h-[88dvh] rounded-3xl p-[3px] table-outer-rail flex flex-col"
      >
        <div className="rounded-[21px] bg-[#0b1612] border border-amber-300/25 flex flex-col overflow-hidden h-full">
          {/* Header */}
          <div className="flex items-center justify-between px-5 py-3.5 border-b border-white/10 shrink-0">
            <h2 className="font-display text-base font-extrabold tracking-wider text-amber-300">
              How to Play
            </h2>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="p-1.5 rounded-lg hover:bg-white/10 text-stone-400 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Scrollable 10-Step Guide */}
          <div className="overflow-y-auto p-5 space-y-3">
            {/* 1. Teams */}
            <div className="rounded-2xl bg-black/30 border border-white/10 p-3.5">
              <div className="flex items-center gap-2.5 mb-1.5">
                <span className="w-6 h-6 rounded-full bg-amber-400/20 border border-amber-300/50 text-amber-200 text-xs font-black flex items-center justify-center shrink-0">
                  1
                </span>
                <h3 className="text-sm font-bold text-white">Teams</h3>
              </div>
              <p className="text-xs text-stone-300 leading-relaxed">
                6 players split into 3 vs 3. Teammates sit every other seat around the table. Empty seats are filled automatically by AI.
              </p>
              <div className="flex items-center gap-2 mt-2.5">
                {SEATS_DEMO.map((team, idx) => (
                  <span
                    key={idx}
                    className={`w-7 h-7 rounded-full text-[11px] font-black flex items-center justify-center border ${
                      team === 'A'
                        ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200'
                        : 'bg-rose-500/25 border-rose-400 text-rose-200'
                    }`}
                  >
                    {team}
                  </span>
                ))}
              </div>
            </div>

            {/* 2. The Deck */}
            <div className="rounded-2xl bg-black/30 border border-white/10 p-3.5">
              <div className="flex items-center gap-2.5 mb-1.5">
                <span className="w-6 h-6 rounded-full bg-amber-400/20 border border-amber-300/50 text-amber-200 text-xs font-black flex items-center justify-center shrink-0">
                  2
                </span>
                <h3 className="text-sm font-bold text-white">The Deck</h3>
              </div>
              <p className="text-xs text-stone-300 leading-relaxed">
                48 cards: 3 to Ace across all 4 suits (all 2s removed), with 3♣ replaced by 1 Supreme Joker. Everyone receives 8 cards. Ace is high, 3 is low.
              </p>
              <div className="flex items-center gap-3 mt-3">
                {DEMO_CARDS.map((card) => (
                  <PlayingCard key={card.id} card={card} trumpSuit={null} size="mini" />
                ))}
              </div>
            </div>

            {/* 3. Dealing */}
            <div className="rounded-2xl bg-black/30 border border-white/10 p-3.5">
              <div className="flex items-center gap-2.5 mb-1.5">
                <span className="w-6 h-6 rounded-full bg-amber-400/20 border border-amber-300/50 text-amber-200 text-xs font-black flex items-center justify-center shrink-0">
                  3
                </span>
                <h3 className="text-sm font-bold text-white">Dealing</h3>
              </div>
              <p className="text-xs text-stone-300 leading-relaxed">
                The first deal starts from the player on the host&apos;s right. When tied at 0, dealing rotates serially around the table. When a team is in minus (&lt; 0), only the trailing team deals (Penalty Deal) until scores tie again.
              </p>
            </div>

            {/* 4. Calling (Bidding) */}
            <div className="rounded-2xl bg-black/30 border border-white/10 p-3.5">
              <div className="flex items-center gap-2.5 mb-1.5">
                <span className="w-6 h-6 rounded-full bg-amber-400/20 border border-amber-300/50 text-amber-200 text-xs font-black flex items-center justify-center shrink-0">
                  4
                </span>
                <h3 className="text-sm font-bold text-white">Calling (Bidding)</h3>
              </div>
              <p className="text-xs text-stone-300 leading-relaxed">
                Starts from the player after the dealer. One turn each: Pass or call higher, from 4 to 8. If everyone passes, the dealer must call at least 4. Calling 8 is an immediate Full Sweep (±16) call and ends bidding right away.
              </p>
            </div>

            {/* 5. Trump */}
            <div className="rounded-2xl bg-black/30 border border-white/10 p-3.5">
              <div className="flex items-center gap-2.5 mb-1.5">
                <span className="w-6 h-6 rounded-full bg-amber-400/20 border border-amber-300/50 text-amber-200 text-xs font-black flex items-center justify-center shrink-0">
                  5
                </span>
                <h3 className="text-sm font-bold text-white">Trump &amp; Double</h3>
              </div>
              <p className="text-xs text-stone-300 leading-relaxed">
                The highest caller chooses the trump suit (or No Trump). They may also choose <strong>7th Card Trump</strong>: draw 1 blind card from a teammate&apos;s shuffled hand — valid if holding 1+ honor (10/J/Q/K/A) or 2+ cards (3–9) of that suit (Joker = No Trump); otherwise the round cancels with no penalty and the deal passes to the next eligible dealer. On bids 4–7, the opposing team may Double (+2×Call if made, −2×Call if broken). The first caller (right after the dealer) leads Trick 1.
              </p>
            </div>

            {/* 6. Playing Tricks */}
            <div className="rounded-2xl bg-black/30 border border-white/10 p-3.5">
              <div className="flex items-center gap-2.5 mb-1.5">
                <span className="w-6 h-6 rounded-full bg-amber-400/20 border border-amber-300/50 text-amber-200 text-xs font-black flex items-center justify-center shrink-0">
                  6
                </span>
                <h3 className="text-sm font-bold text-white">Playing Tricks</h3>
              </div>
              <p className="text-xs text-stone-300 leading-relaxed">
                Follow the led suit if you can; otherwise play a trump or discard any card. When trump is led, you must play a higher trump if you hold one; otherwise play a lower trump. Highest trump wins, else highest card of the led suit. The winner leads next.
              </p>
            </div>

            {/* 7. The Joker */}
            <div className="rounded-2xl bg-black/30 border border-white/10 p-3.5">
              <div className="flex items-center gap-2.5 mb-1.5">
                <span className="w-6 h-6 rounded-full bg-amber-400/20 border border-amber-300/50 text-amber-200 text-xs font-black flex items-center justify-center shrink-0">
                  7
                </span>
                <h3 className="text-sm font-bold text-white">The Joker</h3>
              </div>
              <p className="text-xs text-stone-300 leading-relaxed">
                Beats every card, including trumps. Leading the Joker forces everyone to play a trump card if they have one. Cannot be played on Trick 1 or Trick 8 — if you still hold it on Trick 7, you must play it.
              </p>
            </div>

            {/* 8. Early Finish */}
            <div className="rounded-2xl bg-black/30 border border-white/10 p-3.5">
              <div className="flex items-center gap-2.5 mb-1.5">
                <span className="w-6 h-6 rounded-full bg-amber-400/20 border border-amber-300/50 text-amber-200 text-xs font-black flex items-center justify-center shrink-0">
                  8
                </span>
                <h3 className="text-sm font-bold text-white">Early Finish</h3>
              </div>
              <p className="text-xs text-stone-300 leading-relaxed">
                The round stops as soon as the outcome is decided (for example, call 6 and opponents win 3 tricks).
              </p>
            </div>

            {/* 9. Full Sweep (±16) */}
            <div className="rounded-2xl bg-black/30 border border-white/10 p-3.5">
              <div className="flex items-center gap-2.5 mb-1.5">
                <span className="w-6 h-6 rounded-full bg-amber-400/20 border border-amber-300/50 text-amber-200 text-xs font-black flex items-center justify-center shrink-0">
                  9
                </span>
                <h3 className="text-sm font-bold text-white">Full Sweep (±16)</h3>
              </div>
              <p className="text-xs text-stone-300 leading-relaxed">
                Either by calling 8 during bidding, or at 6–0 with 2 tricks left, the caller may go for Full Sweep: win all 8 tricks for +16, or lose even one for −16 — or at 6–0 bank the call safely. Full Sweep is always ±16 (never doubled).
              </p>
            </div>

            {/* 10. Scoring & Winning */}
            <div className="rounded-2xl bg-black/30 border border-white/10 p-3.5">
              <div className="flex items-center gap-2.5 mb-2">
                <span className="w-6 h-6 rounded-full bg-amber-400/20 border border-amber-300/50 text-amber-200 text-xs font-black flex items-center justify-center shrink-0">
                  10
                </span>
                <h3 className="text-sm font-bold text-white">Scoring &amp; Winning</h3>
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs font-bold mb-2.5">
                <div className="px-3 py-1.5 rounded-xl bg-emerald-950/60 border border-emerald-400/35 text-emerald-300">
                  Call made → +Call
                </div>
                <div className="px-3 py-1.5 rounded-xl bg-rose-950/60 border border-rose-400/35 text-rose-300">
                  Call missed → −Call
                </div>
                <div className="px-3 py-1.5 rounded-xl bg-emerald-950/60 border border-emerald-400/35 text-emerald-300">
                  Full Sweep won → +16
                </div>
                <div className="px-3 py-1.5 rounded-xl bg-rose-950/60 border border-rose-400/35 text-rose-300">
                  Full Sweep lost → −16
                </div>
                <div className="px-3 py-1.5 rounded-xl bg-emerald-950/60 border border-emerald-400/35 text-emerald-300">
                  Doubled made → +2×Call
                </div>
                <div className="px-3 py-1.5 rounded-xl bg-rose-950/60 border border-rose-400/35 text-rose-300">
                  Doubled missed → −2×Call
                </div>
              </div>
              <p className="text-xs text-amber-200/90 font-semibold">
                Scores move on a zero-sum number line (Team A +6 = Team B −6). Reach +32 to win — hitting −32 loses.
              </p>
            </div>
          </div>

          {/* Footer */}
          <div className="p-4 border-t border-white/10 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="w-full btn-gold-game py-2.5 rounded-xl font-extrabold text-sm cursor-pointer"
            >
              Got it
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
