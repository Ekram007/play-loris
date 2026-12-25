import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Bot,
  Check,
  Copy,
  Eye,
  LogOut,
  MessageSquare,
  RotateCcw,
  Send,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { SUIT_META, getTeamForSeat } from '../../shared/engine';
import type { ClientMessage, PublicRoomState, Suit, TrumpChoice } from '../../shared/types';
import { PlayingCard, SuitIcon } from './PlayingCard';
import { PlayerAvatar } from './PlayerAvatar';
import { HowToPlay } from './HowToPlay';
import { sound } from '../lib/audio';

const QUICK_CHATS = ['Nice!', 'Well played', 'Watch the Joker', 'Good hand', 'GG'];

// Seats perched right onto the padded wooden rail around the oval table
const SEAT_POSITIONS: Record<number, string> = {
  3: '-top-5 sm:-top-6 left-1/2 -translate-x-1/2',
  4: 'top-[11%] -left-1.5 sm:-left-6',
  2: 'top-[11%] -right-1.5 sm:-right-6',
  5: 'bottom-[11%] -left-1.5 sm:-left-6',
  1: 'bottom-[11%] -right-1.5 sm:-right-6',
};

// Center felt trick positions with generous vertical breathing room
const TRICK_POSITIONS: Record<number, string> = {
  3: 'top-0 left-1/2 -translate-x-1/2',
  4: 'top-3 left-0 sm:left-8',
  2: 'top-3 right-0 sm:right-8',
  5: 'bottom-3 left-0 sm:left-8',
  1: 'bottom-3 right-0 sm:right-8',
  0: 'bottom-0 left-1/2 -translate-x-1/2',
};

const SWEEP_FALLBACK: Record<number, { dx: number; dy: number }> = {
  0: { dx: 0, dy: 210 },
  1: { dx: 260, dy: 110 },
  2: { dx: 260, dy: -110 },
  3: { dx: 0, dy: -195 },
  4: { dx: -260, dy: -110 },
  5: { dx: -260, dy: 110 },
};

interface GameTableProps {
  state: PublicRoomState;
  playerId: string;
  onSend: (msg: ClientMessage) => void;
  onLeave: () => void;
}

const fmtSigned = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${Math.abs(n)}` : '0');

export const GameTable: React.FC<GameTableProps> = ({ state, playerId, onSend, onLeave }) => {
  const [soundOn, setSoundOn] = useState(sound.enabled);
  const [copiedCode, setCopiedCode] = useState(false);
  const [showLastTrick, setShowLastTrick] = useState(false);
  const [showRules, setShowRules] = useState(false);
  const [showChat, setShowChat] = useState(false);
  const [chatInput, setChatInput] = useState('');
  const arenaRef = useRef<HTMLDivElement | null>(null);
  const seatRefs = useRef<Record<number, HTMLDivElement | null>>({});
  const trickCardRefs = useRef<Record<number, HTMLDivElement | null>>({});
  const [sweepState, setSweepState] = useState<{
    stage: 'gather' | 'fly';
    gather: Record<number, { dx: number; dy: number; rot: number }>;
    fly: Record<number, { dx: number; dy: number; rot: number }>;
  } | null>(null);
  const [winnerCatching, setWinnerCatching] = useState(false);
  const [speechNow, setSpeechNow] = useState(() => Date.now());
  const [pendingPlayId, setPendingPlayId] = useState<string | null>(null);

  const isHost = state.hostPlayerId === playerId;
  const anchorSeat = state.mySeat ?? 0;
  const myTeam = state.mySeat !== null ? getTeamForSeat(state.mySeat) : 'A';
  const legalSet = useMemo(() => new Set(state.legalCardIds), [state.legalCardIds]);

  const toRel = (seatIndex: number) => (seatIndex - anchorSeat + 6) % 6;

  const isMyBidTurn =
    state.phase === 'bidding' &&
    state.mySeat !== null &&
    state.bidOrder[state.bidCursor] === state.mySeat;
  const isForcedDealer = isMyBidTurn && state.bidCursor === 5 && state.highBid === null;
  const isMyPenaltyDealTurn =
    state.phase === 'penalty_deal' && state.mySeat !== null && state.dealerSeat === state.mySeat;
  const isMyTrumpTurn =
    state.phase === 'trump' && state.mySeat !== null && state.highBidderSeat === state.mySeat;
  const isMyPartnerOfferTurn =
    state.phase === 'partner_trump' &&
    state.partnerTrump?.stage === 'offer' &&
    state.mySeat !== null &&
    state.partnerTrump.eligiblePartners.includes(state.mySeat);
  const isMyPartnerPickTurn =
    state.phase === 'partner_trump' &&
    state.partnerTrump?.stage === 'pick' &&
    state.mySeat !== null &&
    state.partnerTrump.callerSeat === state.mySeat;
  const isMyDoubleTurn =
    state.phase === 'double_call' &&
    state.mySeat !== null &&
    state.doubleOrder[state.doubleCursor] === state.mySeat;
  const isMyFullCallTurn =
    state.phase === 'full_call' && state.mySeat !== null && state.highBidderSeat === state.mySeat;
  const isMyPlayTurn =
    state.phase === 'playing' && state.mySeat !== null && state.currentTurn === state.mySeat;
  const isTrickPause = state.phase === 'trick_pause';
  const trickWinnerSeat = isTrickPause
    ? (state.lastTrickWinnerSeat ?? state.currentTrickWinnerSeat)
    : null;

  useEffect(() => {
    if (!isTrickPause || trickWinnerSeat === null) {
      setSweepState(null);
      setWinnerCatching(false);
      return;
    }

    const holdMs =
      state.settings.aiSpeed === 'fast'
        ? 200
        : state.settings.aiSpeed === 'relaxed'
          ? 620
          : 340;
    const gatherMs =
      state.settings.aiSpeed === 'fast'
        ? 110
        : state.settings.aiSpeed === 'relaxed'
          ? 180
          : 140;

    let flyTimer: number | undefined;
    let catchTimer: number | undefined;
    let rafId: number | undefined;

    const holdTimer = window.setTimeout(() => {
      rafId = window.requestAnimationFrame(() => {
        const arenaRect = arenaRef.current?.getBoundingClientRect();
        const ax = arenaRect ? arenaRect.left + arenaRect.width / 2 : 0;
        const ay = arenaRect ? arenaRect.top + arenaRect.height / 2 : 0;
        const winnerRel = (trickWinnerSeat - anchorSeat + 6) % 6;
        const targetRect = seatRefs.current[winnerRel]?.getBoundingClientRect();
        const tx = targetRect ? targetRect.left + targetRect.width / 2 : 0;
        const ty = targetRect ? targetRect.top + targetRect.height / 2 : 0;

        const gather: Record<number, { dx: number; dy: number; rot: number }> = {};
        const fly: Record<number, { dx: number; dy: number; rot: number }> = {};

        state.currentTrick.forEach((entry, idx) => {
          const rel = (entry.seatIndex - anchorSeat + 6) % 6;
          const cardRect = trickCardRefs.current[rel]?.getBoundingClientRect();
          const stackRot = (idx - 2.5) * 3.2;

          if (arenaRect && cardRect) {
            const cx = cardRect.left + cardRect.width / 2;
            const cy = cardRect.top + cardRect.height / 2;
            gather[rel] = {
              dx: Math.round(ax - cx),
              dy: Math.round(ay - cy),
              rot: stackRot,
            };
          } else {
            gather[rel] = { dx: 0, dy: 0, rot: stackRot };
          }

          if (targetRect && cardRect) {
            const cx = cardRect.left + cardRect.width / 2;
            const cy = cardRect.top + cardRect.height / 2;
            fly[rel] = {
              dx: Math.round(tx - cx),
              dy: Math.round(ty - cy),
              rot: stackRot * 0.4,
            };
          } else {
            fly[rel] = {
              dx: SWEEP_FALLBACK[winnerRel].dx,
              dy: SWEEP_FALLBACK[winnerRel].dy,
              rot: 0,
            };
          }
        });

        setSweepState({ stage: 'gather', gather, fly });

        flyTimer = window.setTimeout(() => {
          setSweepState((prev) => (prev ? { ...prev, stage: 'fly' } : null));
        }, gatherMs);

        catchTimer = window.setTimeout(() => {
          setWinnerCatching(true);
        }, gatherMs + 220);
      });
    }, holdMs);

    return () => {
      window.clearTimeout(holdTimer);
      if (rafId !== undefined) window.cancelAnimationFrame(rafId);
      if (flyTimer !== undefined) window.clearTimeout(flyTimer);
      if (catchTimer !== undefined) window.clearTimeout(catchTimer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.phase, state.trickNumber, trickWinnerSeat, state.settings.aiSpeed, anchorSeat]);

  useEffect(() => {
    const now = Date.now();
    setSpeechNow(now);
    let nextExpiry = Infinity;
    for (const s of state.seats) {
      if (!s.speech) continue;
      const ttl = s.speech.isJoker ? 4500 : 3500;
      const exp = s.speech.ts + ttl;
      if (exp > now && exp < nextExpiry) nextExpiry = exp;
    }
    if (!Number.isFinite(nextExpiry)) return;
    const timer = window.setTimeout(() => setSpeechNow(Date.now()), nextExpiry - now + 30);
    return () => window.clearTimeout(timer);
  }, [state.seats]);

  useEffect(() => {
    setPendingPlayId(null);
  }, [state.currentTurn, state.phase, state.myHand.length]);

  const toggleSound = () => {
    const next = !soundOn;
    sound.enabled = next;
    setSoundOn(next);
  };

  const copyRoomCode = () => {
    const inviteUrl = `${window.location.origin}/?room=${encodeURIComponent(state.roomCode)}`;
    navigator.clipboard?.writeText(inviteUrl).catch(() => {});
    setCopiedCode(true);
    window.setTimeout(() => setCopiedCode(false), 1500);
  };

  const sendChat = (text: string) => {
    const clean = text.trim();
    if (!clean) return;
    onSend({ type: 'chat', text: clean });
    setChatInput('');
  };

  const callingTeam = state.highBidderSeat !== null ? getTeamForSeat(state.highBidderSeat) : null;
  const trumpMeta = state.trumpSuit ? SUIT_META[state.trumpSuit] : null;
  const iHaveJoker = state.myHand.some((c) => c.isJoker);
  const target = state.settings.targetScore;
  const clampedRatio = Math.max(-1, Math.min(1, state.scoreA / target));
  // Left = Team A (+target at 0%), Center = 0 (50%), Right = Team B (+target at 100%)
  const markerLeftPct = 50 - clampedRatio * 50;
  const fillWidthPct = Math.abs(clampedRatio) * 50;
  const showTricks =
    state.phase === 'playing' ||
    state.phase === 'full_call' ||
    state.phase === 'trick_pause' ||
    state.phase === 'round_over' ||
    state.phase === 'match_over';
  const callTarget =
    state.highBid !== null ? (state.fullSweepCalled ? 8 : state.highBid) : null;
  const breakTarget = callTarget !== null ? Math.max(1, 9 - callTarget) : null;
  const targetA =
    callTarget !== null && callingTeam !== null
      ? callingTeam === 'A'
        ? callTarget
        : breakTarget
      : null;
  const targetB =
    callTarget !== null && callingTeam !== null
      ? callingTeam === 'B'
        ? callTarget
        : breakTarget
      : null;
  const aMade = targetA !== null && state.tricksA >= targetA;
  const bMade = targetB !== null && state.tricksB >= targetB;

  const statusPrompt = (() => {
    if (state.mySeat === null) return 'Spectating';
    if (state.phase === 'penalty_deal') {
      return isMyPenaltyDealTurn
        ? 'Penalty Deal — shuffle & deal cards'
        : `${state.seats[state.dealerSeat].name} dealing (Penalty)…`;
    }
    if (state.phase === 'bidding') {
      if (isMyBidTurn) return isForcedDealer ? 'Dealer must bid 4–8' : 'Your call';
      const cur = state.bidOrder[state.bidCursor];
      return cur !== undefined ? `${state.seats[cur].name} calling…` : 'Calling';
    }
    if (state.phase === 'trump') {
      if (isMyTrumpTurn) return 'Choose trump';
      const bidder = state.highBidderSeat !== null ? state.seats[state.highBidderSeat].name : '';
      return `${bidder} picking trump…`;
    }
    if (state.phase === 'partner_trump' && state.partnerTrump) {
      const pt = state.partnerTrump;
      if (pt.stage === 'offer') {
        return isMyPartnerOfferTurn ? 'Offer your hand for blind trump?' : '7th Card Trump — teammate offering…';
      }
      if (pt.stage === 'shuffle') {
        const shuf = pt.shufflerSeat !== null ? state.seats[pt.shufflerSeat].name : 'Opponent';
        return `${shuf} shuffling…`;
      }
      if (pt.stage === 'pick') {
        return isMyPartnerPickTurn
          ? 'Pick 1 blind card'
          : `${state.seats[pt.callerSeat].name} picking blind card…`;
      }
      return pt.reason ?? 'Revealing…';
    }
    if (state.phase === 'double_call') {
      if (isMyDoubleTurn) return `Double Bid ${state.highBid} (±${(state.highBid ?? 4) * 2})?`;
      const cur = state.doubleOrder[state.doubleCursor];
      return cur !== undefined ? `${state.seats[cur].name} checking Double…` : 'Double check';
    }
    if (state.phase === 'full_call') {
      if (isMyFullCallTurn) return '6–0! Call Full Sweep (±16) or bank points';
      const bidder = state.highBidderSeat !== null ? state.seats[state.highBidderSeat].name : '';
      return `${bidder} deciding Full Sweep (±16)…`;
    }
    if (state.phase === 'playing') {
      if (isMyPlayTurn) {
        if (state.trickNumber === 7 && iHaveJoker) return 'Play Joker now (locked on Trick 8)';
        if (state.currentTrick.length === 0) return `Your lead · Trick ${state.trickNumber}/8`;
        const lead = state.currentTrick[0].card;
        const hasTrump = state.trumpSuit !== null && state.trumpSuit !== 'notrump';
        if (lead.isJoker) {
          if (hasTrump && state.myHand.some((c) => !c.isJoker && c.suit === state.trumpSuit)) {
            return `Your turn · Must play ${trumpMeta!.symbol} trump`;
          }
          return 'Your turn · Play any card';
        }
        if (hasTrump && lead.suit === state.trumpSuit) {
          const jokerInTrick = state.currentTrick.some((e) => e.card.isJoker);
          const myTrumps = state.myHand.filter((c) => !c.isJoker && c.suit === state.trumpSuit);
          if (!jokerInTrick && myTrumps.length > 0) {
            const highestTrumpCard = state.currentTrick
              .filter((e) => !e.card.isJoker && e.card.suit === state.trumpSuit)
              .reduce((best, cur) => (cur.card.value > best.card.value ? cur : best));
            const canBeat = myTrumps.some((c) => c.value > highestTrumpCard.card.value);
            if (canBeat) {
              return `Your turn · Beat ${highestTrumpCard.card.rank}${trumpMeta!.symbol}`;
            }
          }
          return myTrumps.length > 0 ? `Your turn · Follow ${trumpMeta!.symbol}` : 'Your turn';
        }
        const m = SUIT_META[lead.suit as Exclude<TrumpChoice, 'notrump'>];
        const hasSuit = state.myHand.some((c) => !c.isJoker && c.suit === lead.suit);
        return hasSuit ? `Your turn · Follow ${m.symbol}` : 'Your turn';
      }
      return `${state.seats[state.currentTurn].name}'s turn`;
    }
    if (state.phase === 'trick_pause') {
      const winName =
        trickWinnerSeat === state.mySeat
          ? 'You'
          : trickWinnerSeat !== null
            ? state.seats[trickWinnerSeat].name
            : '';
      return winName
        ? `👑 ${winName} won Trick ${state.trickNumber}`
        : (state.banner ?? `Trick ${state.trickNumber}`);
    }
    return `Round ${state.roundNumber}`;
  })();

  return (
    <div className="h-dvh w-screen lounge-bg flex flex-col overflow-hidden relative">
      {/* Floating Top Game HUD (Stacks cleanly on mobile, 1 row on desktop) */}
      <header className="flex flex-wrap lg:flex-nowrap items-center justify-between gap-1.5 sm:gap-2 px-2 sm:px-5 pt-1.5 sm:pt-2 pb-0.5 sm:pb-1 z-30 shrink-0 pointer-events-none">
        {/* Top-Left: Compact Brand + Room Code */}
        <div className="pointer-events-auto order-1 flex items-center gap-2">
          <button
            type="button"
            onClick={copyRoomCode}
            title="Copy invite link"
            className="flex items-center gap-1.5 sm:gap-2 px-2 sm:px-3 py-1 sm:py-2 rounded-xl bg-[#0b1511]/90 hover:bg-[#13241d] border border-amber-300/28 shadow-lg cursor-pointer transition-colors"
          >
            <span className="font-display text-[11px] sm:text-xs font-extrabold tracking-[0.14em] text-amber-300">
              LORIS
            </span>
            <span className="w-px h-3 bg-white/15" />
            <span className="text-[10.5px] sm:text-[11px] font-extrabold tracking-widest text-stone-200">
              {state.roomCode}
            </span>
            {copiedCode ? (
              <Check className="w-3 h-3 text-emerald-400" />
            ) : (
              <Copy className="w-3 h-3 text-amber-300/70" />
            )}
          </button>
        </div>

        {/* Top-Center: Luxury Unified Scoreboard & Trick (Pitha) Tracker */}
        <div className="pointer-events-auto order-3 lg:order-2 w-full lg:w-auto flex justify-center">
          <div className="w-full sm:w-auto rounded-2xl p-[1.5px] bg-gradient-to-b from-amber-300/45 via-amber-500/20 to-amber-900/35 shadow-[0_14px_34px_rgba(0,0,0,0.65)] max-w-full">
            <div className="flex flex-col px-2 sm:px-4 pt-1 sm:pt-1.5 pb-1.5 sm:pb-2 rounded-[15px] bg-gradient-to-b from-[#101f19] to-[#08110e]">
              <div className="flex items-center justify-between sm:justify-start gap-1.5 sm:gap-4">
              {/* TEAM A WING */}
              <div className="flex items-center gap-1.5 sm:gap-3 min-w-0 flex-1 sm:flex-none sm:min-w-[152px]">
                {/* Team A Match Score Badge */}
                <div
                  className={`flex flex-col items-center justify-center min-w-[40px] sm:min-w-[48px] px-1.5 sm:px-2 py-0.5 sm:py-1 rounded-xl border shrink-0 ${
                    callingTeam === 'A'
                      ? 'bg-emerald-500/18 border-emerald-400/55 shadow-[0_0_12px_rgba(52,211,153,0.22)]'
                      : 'bg-black/40 border-emerald-400/25'
                  }`}
                >
                  <span className="text-[8px] sm:text-[9px] font-extrabold uppercase tracking-wider text-emerald-300 whitespace-nowrap">
                    {myTeam === 'A' ? 'You' : 'Team A'}
                  </span>
                  <span
                    className={`text-sm sm:text-lg font-black leading-none tabular-nums mt-0.5 ${
                      state.scoreA > 0
                        ? 'text-emerald-300'
                        : state.scoreA < 0
                          ? 'text-rose-300'
                          : 'text-white'
                    }`}
                  >
                    {fmtSigned(state.scoreA)}
                  </span>
                </div>

                {/* Team A Tricks (shown only once play starts) or Live Bid chip */}
                {showTricks ? (
                  <div className="flex flex-col min-w-0">
                    <div className="flex items-baseline gap-0.5 sm:gap-1 whitespace-nowrap">
                      <span className="text-sm sm:text-lg font-black leading-none text-emerald-300 tabular-nums">
                        {state.tricksA}
                      </span>
                      {targetA !== null && (
                        <span className="text-[10px] sm:text-[11px] font-bold text-amber-200/80 tabular-nums">
                          /{targetA}
                        </span>
                      )}
                      <span className="hidden sm:inline text-[9.5px] font-bold uppercase tracking-wider text-stone-400 ml-0.5">
                        {aMade ? '✓' : 'tricks'}
                      </span>
                    </div>
                    {targetA !== null && (
                      <div className="flex items-center gap-0.5 sm:gap-1 mt-1 sm:mt-1.5 flex-wrap">
                        {Array.from({ length: Math.max(targetA, state.tricksA) }).map((_, i) => {
                          const won = i < state.tricksA;
                          return (
                            <span
                              key={i}
                              className={`w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full transition-transform duration-150 ${
                                won
                                  ? 'bg-emerald-400 sm:shadow-[0_0_6px_#34d399] scale-110'
                                  : callingTeam === 'A'
                                    ? 'bg-amber-300/25 border border-amber-300/55'
                                    : 'bg-white/10 border border-white/20'
                              }`}
                            />
                          );
                        })}
                      </div>
                    )}
                  </div>
                ) : callingTeam === 'A' && state.highBid !== null ? (
                  <span className="px-1.5 sm:px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/40 text-emerald-200 text-[9.5px] sm:text-[10px] font-extrabold whitespace-nowrap">
                    Bid {state.highBid}
                  </span>
                ) : null}
              </div>

              {/* CENTER TRUMP MEDALLION & 32-DIFF METER */}
              <div className="flex flex-col items-center px-1.5 sm:px-3.5 border-x border-amber-200/15 shrink-0">
                {state.phase === 'penalty_deal' ? (
                  <span className="font-display text-[10px] sm:text-[11px] font-extrabold tracking-[0.14em] sm:tracking-[0.16em] text-rose-300 py-0.5">
                    PENALTY DEAL
                  </span>
                ) : state.phase === 'bidding' ? (
                  <div className="flex items-center gap-1 sm:gap-1.5 py-0.5">
                    <span className="font-display text-[10px] sm:text-[11px] font-extrabold tracking-[0.14em] sm:tracking-[0.16em] text-amber-300">
                      BIDDING
                    </span>
                    {state.highBid !== null && (
                      <span className="px-1.5 py-px rounded-full bg-amber-400/20 text-amber-200 text-[11px] sm:text-xs font-black">
                        {state.highBid}
                      </span>
                    )}
                  </div>
                ) : state.phase === 'trump' || state.phase === 'partner_trump' ? (
                  <div className="flex flex-col items-center leading-tight whitespace-nowrap py-0.5">
                    <span className="font-display text-[10px] sm:text-[11px] font-extrabold tracking-[0.12em] sm:tracking-[0.16em] text-amber-300">
                      BID {state.highBid} · TRUMP?
                    </span>
                    {state.highBidderSeat !== null && (
                      <span className="text-[9px] sm:text-[10px] font-bold text-stone-300 mt-0.5">
                        by{' '}
                        <span
                          className={
                            callingTeam === 'A' ? 'text-emerald-300' : 'text-rose-300'
                          }
                        >
                          {state.highBidderSeat === state.mySeat
                            ? 'You'
                            : state.seats[state.highBidderSeat].name}
                        </span>
                      </span>
                    )}
                  </div>
                ) : (
                  <div className="flex items-center gap-1.5 sm:gap-2">
                    {state.trumpSuit && state.trumpSuit !== 'notrump' ? (
                      <div
                        className={`w-7 h-7 sm:w-9 sm:h-9 rounded-full bg-gradient-to-b from-white to-amber-50 flex items-center justify-center shadow-[0_0_14px_rgba(251,191,36,0.45)] border-2 border-amber-300 shrink-0 ${
                          trumpMeta?.color === 'red' ? 'text-[#c91d2d]' : 'text-[#14171f]'
                        }`}
                      >
                        <SuitIcon suit={state.trumpSuit as Suit} className="w-4 h-4 sm:w-5 sm:h-5" />
                      </div>
                    ) : (
                      <div className="w-7 h-7 sm:w-9 sm:h-9 rounded-full bg-purple-950 border-2 border-amber-300 flex items-center justify-center text-sm sm:text-lg shadow shrink-0">
                        🃏
                      </div>
                    )}
                    <div className="flex flex-col leading-tight whitespace-nowrap">
                      <span className="text-[10px] sm:text-xs font-black tracking-wide text-amber-200 flex items-center gap-1">
                        <span>
                          {state.fullSweepCalled
                            ? 'SWEEP · ±16'
                            : `${trumpMeta ? trumpMeta.name.toUpperCase() : 'TRUMP'} · ${state.highBid}`}
                        </span>
                        {state.doubled && !state.fullSweepCalled && (
                          <span className="px-1 sm:px-1.5 py-px rounded bg-rose-500/30 border border-rose-400/70 text-rose-200 text-[9px] sm:text-[10px] font-black leading-tight">
                            2× ±{(state.highBid ?? 4) * 2}
                          </span>
                        )}
                      </span>
                      {state.highBidderSeat !== null && (
                        <span className="text-[9px] sm:text-[10px] font-bold text-stone-300">
                          by{' '}
                          <span
                            className={
                              callingTeam === 'A' ? 'text-emerald-300' : 'text-rose-300'
                            }
                          >
                            {state.highBidderSeat === state.mySeat
                              ? 'You'
                              : state.seats[state.highBidderSeat].name}
                          </span>
                        </span>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* TEAM B WING */}
              <div className="flex items-center justify-end gap-1.5 sm:gap-3 min-w-0 flex-1 sm:flex-none sm:min-w-[152px]">
                {/* Team B Tricks (shown only once play starts) or Live Bid chip */}
                {showTricks ? (
                  <div className="flex flex-col items-end min-w-0">
                    <div className="flex items-baseline gap-0.5 sm:gap-1 whitespace-nowrap">
                      <span className="hidden sm:inline text-[9.5px] font-bold uppercase tracking-wider text-stone-400 mr-0.5">
                        {bMade ? '✓' : 'tricks'}
                      </span>
                      <span className="text-sm sm:text-lg font-black leading-none text-rose-300 tabular-nums">
                        {state.tricksB}
                      </span>
                      {targetB !== null && (
                        <span className="text-[10px] sm:text-[11px] font-bold text-amber-200/80 tabular-nums">
                          /{targetB}
                        </span>
                      )}
                    </div>
                    {targetB !== null && (
                      <div className="flex items-center justify-end gap-0.5 sm:gap-1 mt-1 sm:mt-1.5 flex-wrap">
                        {Array.from({ length: Math.max(targetB, state.tricksB) }).map((_, i) => {
                          const won = i < state.tricksB;
                          return (
                            <span
                              key={i}
                              className={`w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full transition-transform duration-150 ${
                                won
                                  ? 'bg-rose-400 sm:shadow-[0_0_6px_#fb7185] scale-110'
                                  : callingTeam === 'B'
                                    ? 'bg-amber-300/25 border border-amber-300/55'
                                    : 'bg-white/10 border border-white/20'
                              }`}
                            />
                          );
                        })}
                      </div>
                    )}
                  </div>
                ) : callingTeam === 'B' && state.highBid !== null ? (
                  <span className="px-1.5 sm:px-2 py-0.5 rounded-full bg-rose-500/15 border border-rose-400/40 text-rose-200 text-[9.5px] sm:text-[10px] font-extrabold whitespace-nowrap">
                    Bid {state.highBid}
                  </span>
                ) : null}

                {/* Team B Match Score Badge */}
                <div
                  className={`flex flex-col items-center justify-center min-w-[40px] sm:min-w-[48px] px-1.5 sm:px-2 py-0.5 sm:py-1 rounded-xl border shrink-0 ${
                    callingTeam === 'B'
                      ? 'bg-rose-500/18 border-rose-400/55 shadow-[0_0_12px_rgba(251,113,133,0.22)]'
                      : 'bg-black/40 border-rose-400/25'
                  }`}
                >
                  <span className="text-[8px] sm:text-[9px] font-extrabold uppercase tracking-wider text-rose-300 whitespace-nowrap">
                    {myTeam === 'B' ? 'You' : 'Team B'}
                  </span>
                  <span
                    className={`text-sm sm:text-lg font-black leading-none tabular-nums mt-0.5 ${
                      state.scoreB > 0
                        ? 'text-rose-300'
                        : state.scoreB < 0
                          ? 'text-emerald-300'
                          : 'text-white'
                    }`}
                  >
                    {fmtSigned(state.scoreB)}
                  </span>
                </div>
              </div>
              </div>

              {/* Row 2: Zero-Sum Number Line (সংখ্যা রেখা) */}
              <div className="flex items-center gap-2 w-full mt-1.5 pt-1.5 border-t border-white/[0.07]">
                <span className="text-[10px] font-black text-emerald-300 tabular-nums shrink-0">
                  +{target}
                </span>
                <div className="relative flex-1 h-2.5 rounded-full bg-black/65 border border-white/10">
                  {/* Center 0 tick */}
                  <span className="absolute -top-0.5 -bottom-0.5 left-1/2 -translate-x-1/2 w-[2px] bg-amber-300/75 rounded-full z-10" />

                  {/* Active Tug-of-War Fill from Center 0 */}
                  {state.scoreA > 0 && (
                    <div
                      className="absolute top-0 bottom-0 right-1/2 rounded-l-full bg-gradient-to-l from-emerald-500 to-emerald-300 sm:shadow-[0_0_10px_rgba(52,211,153,0.55)] transition-[width] duration-250"
                      style={{ width: `${fillWidthPct}%` }}
                    />
                  )}
                  {state.scoreB > 0 && (
                    <div
                      className="absolute top-0 bottom-0 left-1/2 rounded-r-full bg-gradient-to-r from-rose-500 to-rose-300 sm:shadow-[0_0_10px_rgba(251,113,133,0.55)] transition-[width] duration-250"
                      style={{ width: `${fillWidthPct}%` }}
                    />
                  )}

                  {/* Glowing Sliding Marker */}
                  <span
                    className={`absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3.5 h-3.5 rounded-full border-2 border-[#08110e] shadow-md z-20 transition-[left] duration-300 ${
                      state.scoreA > 0
                        ? 'bg-emerald-300 shadow-[0_0_10px_#34d399]'
                        : state.scoreB > 0
                          ? 'bg-rose-300 shadow-[0_0_10px_#fb7185]'
                          : 'bg-amber-300 shadow-[0_0_8px_#fbbf24]'
                    }`}
                    style={{ left: `${markerLeftPct}%` }}
                  />
                </div>
                <span className="text-[10px] font-black text-rose-300 tabular-nums shrink-0">
                  +{target}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Top-Right: Floating Game Controls */}
        <div className="pointer-events-auto order-2 lg:order-3 flex items-center gap-1">
          <div className="flex items-center gap-0.5 p-0.5 sm:p-1 rounded-xl bg-[#0b1511]/90 border border-white/12 shadow-lg">
            <button
              type="button"
              disabled={!state.lastTrick}
              onClick={() => setShowLastTrick(true)}
              title="Last trick"
              className="p-1.5 sm:p-2 rounded-lg text-stone-200 hover:bg-white/10 disabled:opacity-25 cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </button>
            <button
              type="button"
              onClick={() => setShowChat((v) => !v)}
              title="Table chat"
              className={`p-1.5 sm:p-2 rounded-lg cursor-pointer relative ${
                showChat ? 'bg-amber-400/20 text-amber-200' : 'text-stone-200 hover:bg-white/10'
              }`}
            >
              <MessageSquare className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              {state.chat.length > 0 && !showChat && (
                <span className="absolute top-1 right-1 sm:top-1.5 sm:right-1.5 w-2 h-2 rounded-full bg-emerald-400" />
              )}
            </button>
            <button
              type="button"
              onClick={toggleSound}
              title="Sound"
              className="p-1.5 sm:p-2 rounded-lg text-stone-200 hover:bg-white/10 cursor-pointer"
            >
              {soundOn ? (
                <Volume2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              ) : (
                <VolumeX className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-stone-500" />
              )}
            </button>
            <button
              type="button"
              onClick={() => setShowRules(true)}
              title="Rules"
              className="p-1.5 sm:p-2 rounded-lg text-stone-200 hover:bg-white/10 cursor-pointer"
            >
              <BookOpen className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </button>
            {isHost && (
              <button
                type="button"
                onClick={() => onSend({ type: 'return_lobby' })}
                title="Lobby"
                className="p-1.5 sm:p-2 rounded-lg text-stone-200 hover:text-amber-300 hover:bg-white/10 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={onLeave}
              title="Leave"
              className="p-1.5 sm:p-2 rounded-lg text-stone-300 hover:text-rose-300 hover:bg-rose-500/20 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Sculpted Casino Table Stage */}
      <main className="flex-1 flex flex-col px-2.5 sm:px-10 pt-4 sm:pt-7 pb-[max(0.25rem,env(safe-area-inset-bottom))] sm:pb-2 gap-1 sm:gap-1.5 min-h-0 relative">
        {/* Outer Carved Walnut Rail */}
        <div className="flex-1 relative min-h-0 rounded-[46px] sm:rounded-[168px/116px] p-[6px] sm:p-[13px] table-outer-rail">
          {/* Stitched Espresso Leather Cushion */}
          <div className="w-full h-full rounded-[40px] sm:rounded-[155px/104px] p-[5px] sm:p-[10px] table-leather-cushion relative">
            {/* Sublimated Emerald Speed-Cloth Felt */}
            <div className="w-full h-full rounded-[35px] sm:rounded-[144px/94px] felt-speedcloth relative">
              {/* Fine Gold Racetrack Betting Line */}
              <div className="pointer-events-none absolute inset-2.5 sm:inset-6 rounded-[28px] sm:rounded-[126px/80px] border border-amber-300/22" />

              {/* Tone-on-Tone In-Felt Table Crest / Active Trump Emblem */}
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                {state.trumpSuit && state.trumpSuit !== 'notrump' ? (
                  <div className="flex flex-col items-center opacity-[0.14]">
                    <SuitIcon
                      suit={state.trumpSuit as Suit}
                      className={`w-24 h-24 sm:w-32 sm:h-32 ${
                        trumpMeta?.color === 'red' ? 'text-rose-300' : 'text-amber-200'
                      }`}
                    />
                    <span className="font-display text-xs sm:text-sm font-extrabold tracking-[0.34em] text-amber-200 mt-1">
                      TRUMP · {trumpMeta?.name.toUpperCase()}
                    </span>
                  </div>
                ) : (
                  <div className="flex flex-col items-center opacity-[0.11]">
                    <span className="font-display text-4xl sm:text-5xl font-extrabold tracking-[0.28em] text-amber-200">
                      LORIS
                    </span>
                    <span className="text-[10px] font-bold tracking-[0.35em] text-emerald-100 mt-1">
                      ROYAL 3v3 TABLE
                    </span>
                  </div>
                )}
              </div>

              {/* Center Felt Trick Arena */}
              <div
                ref={arenaRef}
                className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[212px] h-[196px] sm:w-[468px] sm:h-[300px] z-10"
              >
                {state.currentTrick.map((entry, idx) => {
                  const rel = toRel(entry.seatIndex);
                  const isWinning = state.currentTrickWinnerSeat === entry.seatIndex;
                  const pName =
                    entry.seatIndex === state.mySeat ? 'You' : state.seats[entry.seatIndex].name;
                  const entryTeam = state.seats[entry.seatIndex].team;
                  const isGathering = sweepState?.stage === 'gather';
                  const isFlying = sweepState?.stage === 'fly';
                  const vec = isFlying
                    ? sweepState.fly[rel]
                    : isGathering
                      ? sweepState.gather[rel]
                      : null;

                  return (
                    <div
                      key={`${entry.seatIndex}_${entry.card.id}`}
                      className={`absolute flex flex-col items-center ${TRICK_POSITIONS[rel]} ${
                        isWinning && isTrickPause ? 'z-20' : 'z-10'
                      }`}
                    >
                      <div
                        ref={(el) => {
                          trickCardRefs.current[rel] = el;
                        }}
                        className={`trick-card-mover ${
                          isFlying ? 'sweep-fly' : isGathering ? 'sweep-gather' : ''
                        }`}
                        style={
                          isGathering && vec
                            ? {
                                transform: `translate3d(${vec.dx}px, ${vec.dy}px, 0) scale(0.92) rotate(${vec.rot}deg)`,
                                opacity: 1,
                                transitionDelay: `${idx * 12}ms`,
                              }
                            : isFlying && vec
                              ? {
                                  transform: `translate3d(${vec.dx}px, ${vec.dy}px, 0) scale(0.28) rotate(${vec.rot}deg)`,
                                  opacity: 0,
                                  transitionDelay: `${isWinning ? 45 : idx * 10}ms`,
                                }
                              : undefined
                        }
                      >
                        <div
                          className={`relative fly-${rel} transition-opacity duration-200 ${
                            isTrickPause && !isWinning && !sweepState ? 'opacity-72' : 'opacity-100'
                          }`}
                        >
                          {isTrickPause && isWinning && (
                            <span
                              className={`absolute -top-4 left-1/2 -translate-x-1/2 z-10 text-[9px] font-black tracking-wider px-2 py-0.5 rounded-full bg-gradient-to-r from-amber-300 to-amber-500 text-black border border-amber-100/80 shadow-[0_0_12px_rgba(251,191,36,0.7)] whitespace-nowrap transition-opacity duration-150 ${
                                sweepState ? 'opacity-0' : 'opacity-100'
                              }`}
                            >
                              👑 WON
                            </span>
                          )}
                          <PlayingCard
                            card={entry.card}
                            trumpSuit={state.trumpSuit}
                            size="table"
                            highlightWin={isWinning}
                          />
                          <span
                            className={`absolute -bottom-3.5 sm:-bottom-4 left-1/2 -translate-x-1/2 text-[9px] sm:text-[10px] font-bold px-1.5 sm:px-2.5 py-px rounded-full whitespace-nowrap shadow border transition-opacity duration-150 ${
                              sweepState ? 'opacity-0' : 'opacity-100'
                            } ${
                              entryTeam === 'A'
                                ? 'bg-emerald-950/95 border-emerald-400/60 text-emerald-100'
                                : 'bg-rose-950/95 border-rose-400/55 text-rose-100'
                            }`}
                          >
                            {pName}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Floating Casino Bidding Tray — appears ONLY when it's your turn to call */}
              {isMyBidTurn && (
                <div className="animate-panel fixed sm:absolute top-[43%] sm:top-1/2 left-1/2 z-40 sm:z-30 w-[min(420px,93vw)] sm:w-[min(420px,93%)] max-h-[60dvh] sm:max-h-none overflow-y-auto rounded-3xl p-[2px] table-outer-rail">
                  <div className="rounded-[22px] bg-gradient-to-b from-[#0f221b]/98 to-[#07120e]/98 border border-amber-300/35 p-3.5 sm:p-5 shadow-[0_24px_60px_rgba(0,0,0,0.85)]">
                    {/* Header + High Bid Pill */}
                    <div className="flex items-center justify-between gap-2 mb-3">
                      <span className="font-display text-[11px] sm:text-xs font-extrabold tracking-[0.18em] sm:tracking-[0.2em] text-amber-300">
                        {isForcedDealer ? 'DEALER CALL' : 'PLACE YOUR CALL'}
                      </span>
                      {state.highBid !== null && state.highBidderSeat !== null ? (
                        <div className="px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-full bg-black/50 border border-amber-300/30 text-[10.5px] sm:text-[11px] font-bold flex items-center gap-1.5 whitespace-nowrap">
                          <span className="text-amber-300 font-black tabular-nums">
                            {state.highBid}
                          </span>
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              state.seats[state.highBidderSeat].team === 'A'
                                ? 'bg-emerald-400'
                                : 'bg-rose-400'
                            }`}
                          />
                          <span className="text-stone-200">
                            {state.seats[state.highBidderSeat].name}
                          </span>
                          <span className="text-[9px] sm:text-[9.5px] font-extrabold text-stone-400">
                            {state.seats[state.highBidderSeat].team === myTeam ? 'Partner' : 'Opp'}
                          </span>
                        </div>
                      ) : (
                        <span className="px-2.5 py-0.5 sm:py-1 rounded-full bg-black/40 border border-white/10 text-[10px] sm:text-[10.5px] font-semibold text-stone-300 whitespace-nowrap">
                          Opening Call
                        </span>
                      )}
                    </div>

                    {/* Team-Tinted 6-Seat Call Timeline Strip (2x3 on mobile, 1x6 on desktop) */}
                    <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5 mb-3 sm:mb-4">
                      {state.bidOrder.map((seatIdx, idx) => {
                        const s = state.seats[seatIdx];
                        const val = state.bidsMade[seatIdx];
                        const isCurrent = idx === state.bidCursor;
                        const isHigh = state.highBidderSeat === seatIdx && state.highBid !== null;
                        const isTeamA = s.team === 'A';
                        const isPassed = val === 'pass';
                        return (
                          <div
                            key={seatIdx}
                            className={`rounded-xl py-1.5 px-1 border flex flex-col items-center justify-center relative overflow-hidden transition-transform min-w-0 ${
                              isTeamA
                                ? 'bg-emerald-950/85 border-emerald-400/60'
                                : 'bg-rose-950/85 border-rose-400/60'
                            } ${
                              isCurrent
                                ? 'ring-2 ring-amber-300 scale-[1.05] z-10'
                                : isHigh
                                  ? 'ring-1 ring-amber-300/80'
                                  : isPassed
                                    ? 'opacity-55'
                                    : ''
                            }`}
                          >
                            {/* Top Team Color Bar */}
                            <div
                              className={`absolute top-0 inset-x-0 h-[3px] ${
                                isTeamA ? 'bg-emerald-400' : 'bg-rose-400'
                              }`}
                            />
                            <span
                              className={`text-[10px] font-bold truncate max-w-full mt-0.5 ${
                                isTeamA ? 'text-emerald-100' : 'text-rose-100'
                              }`}
                            >
                              {seatIdx === state.mySeat ? 'You' : s.name}
                            </span>
                            <div className="mt-0.5 h-4 flex items-center justify-center">
                              {isCurrent ? (
                                <span className="w-1.5 h-1.5 rounded-full bg-amber-300 animate-pulse" />
                              ) : isPassed ? (
                                <span className="text-[11px] font-bold text-white/45">—</span>
                              ) : typeof val === 'number' ? (
                                <span
                                  className={`text-xs font-black tabular-nums leading-none whitespace-nowrap ${
                                    isHigh ? 'text-amber-300' : 'text-white'
                                  }`}
                                >
                                  {isHigh ? `👑${val}` : val}
                                </span>
                              ) : (
                                <span className="text-[11px] text-white/35">·</span>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* 5 Sculpted Bid Tiles (4–8) */}
                    <div className="grid grid-cols-5 gap-2 mb-2.5">
                      {[4, 5, 6, 7, 8].map((num) => {
                        const disabled =
                          !isMyBidTurn || (state.highBid !== null && num <= state.highBid);
                        return (
                          <button
                            key={num}
                            type="button"
                            disabled={disabled}
                            title={num === 8 ? 'Bid 8 = Full Sweep (±16)' : undefined}
                            onClick={() => onSend({ type: 'bid', choice: num })}
                            className={
                              disabled
                                ? 'h-11 sm:h-14 rounded-2xl bg-white/[0.035] border border-white/[0.07] text-stone-600 font-black flex flex-col items-center justify-center cursor-not-allowed'
                                : 'h-11 sm:h-14 rounded-2xl chip-btn font-black flex flex-col items-center justify-center hover:-translate-y-0.5 active:translate-y-0.5 transition-transform cursor-pointer'
                            }
                          >
                            <span className="text-lg leading-none tabular-nums">{num}</span>
                            {num === 8 && (
                              <span className="text-[9px] font-extrabold tracking-wider opacity-85 mt-0.5">
                                ±16
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>

                    {/* Full-Width Pass Bar (prevents misclicks) */}
                    <button
                      type="button"
                      disabled={!isMyBidTurn || isForcedDealer}
                      onClick={() => onSend({ type: 'bid', choice: 'pass' })}
                      className={`w-full py-2.5 rounded-xl text-xs font-bold tracking-wide transition-colors ${
                        !isMyBidTurn || isForcedDealer
                          ? 'bg-black/30 border border-white/8 text-stone-500 cursor-not-allowed'
                          : 'bg-black/45 hover:bg-rose-950/65 border border-white/15 hover:border-rose-400/55 text-stone-200 hover:text-rose-100 cursor-pointer'
                      }`}
                    >
                      {isForcedDealer ? 'Dealer must call 4–8' : 'Pass'}
                    </button>
                  </div>
                </div>
              )}

              {/* Penalty Deal Plaque (Trailing Minus Team Must Shuffle & Deal) */}
              {state.phase === 'penalty_deal' && (
                <div className="animate-panel fixed sm:absolute top-[44%] sm:top-1/2 left-1/2 z-40 sm:z-30 w-[min(390px,92vw)] sm:w-[min(390px,92%)] rounded-3xl p-[2px] table-outer-rail">
                  <div className="rounded-[22px] bg-[#0b1713]/96 border border-rose-400/45 p-4 sm:p-5 text-center">
                    <div className="font-display text-xs font-extrabold tracking-[0.22em] text-rose-300 mb-2">
                      PENALTY DEAL
                    </div>
                    <div className="flex items-center justify-center my-3.5">
                      {Array.from({ length: 5 }).map((_, i) => (
                        <span
                          key={i}
                          className={`w-10 h-14 rounded-lg card-back-mini shuffle-wobble shadow-xl ${
                            i > 0 ? '-ml-5' : ''
                          }`}
                          style={
                            {
                              '--r': `${(i - 2) * 5}deg`,
                              animationDelay: `${i * 75}ms`,
                            } as React.CSSProperties
                          }
                        />
                      ))}
                    </div>
                    {isMyPenaltyDealTurn ? (
                      <>
                        <p className="text-xs text-stone-300 mb-4">
                          Your team is trailing (
                          <strong className="text-rose-300 tabular-nums">
                            {fmtSigned(myTeam === 'A' ? state.scoreA : state.scoreB)}
                          </strong>
                          ). Shuffle &amp; deal the next hand!
                        </p>
                        <button
                          type="button"
                          onClick={() => onSend({ type: 'execute_penalty_deal' })}
                          className="w-full py-3 rounded-xl btn-gold-game font-extrabold text-sm cursor-pointer"
                        >
                          🃏 Shuffle &amp; Deal Cards
                        </button>
                      </>
                    ) : (
                      <p className="text-xs text-stone-300 py-1">
                        <strong className="text-rose-300">
                          {state.seats[state.dealerSeat].name}
                        </strong>{' '}
                        is shuffling the Penalty Deal…
                      </p>
                    )}
                  </div>
                </div>
              )}

              {/* Embossed Trump Suit Medallion Picker */}
              {isMyTrumpTurn && (
                <div className="animate-panel fixed sm:absolute top-[43%] sm:top-1/2 left-1/2 z-40 sm:z-30 w-[min(390px,92vw)] sm:w-[min(390px,92%)] max-h-[60dvh] sm:max-h-none overflow-y-auto rounded-3xl p-[2px] table-outer-rail">
                  <div className="rounded-[22px] bg-[#0b1713]/96 border border-amber-300/25 p-4 sm:p-5 text-center">
                    <div className="font-display text-xs font-extrabold tracking-[0.22em] text-amber-300 mb-3">
                      CHOOSE TRUMP · BID {state.highBid}
                    </div>
                    <div className="grid grid-cols-4 gap-2 sm:gap-2.5 mb-2.5 sm:mb-3">
                      {(['spades', 'hearts', 'diamonds', 'clubs'] as const).map((suit) => {
                        const isRed = suit === 'hearts' || suit === 'diamonds';
                        return (
                          <button
                            key={suit}
                            type="button"
                            onClick={() => onSend({ type: 'select_trump', suit })}
                            className={`flex flex-col items-center py-2.5 sm:py-3.5 rounded-2xl card-paper border border-amber-300/60 shadow-lg hover:-translate-y-1 transition-transform cursor-pointer ${
                              isRed ? 'text-[#c91d2d]' : 'text-[#14171f]'
                            }`}
                          >
                            <SuitIcon suit={suit} className="w-6 h-6 sm:w-7 sm:h-7" />
                            <span className="text-[10px] sm:text-[11px] font-extrabold mt-1 sm:mt-1.5 capitalize">
                              {suit}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                    <button
                      type="button"
                      onClick={() => onSend({ type: 'select_trump', suit: 'notrump' })}
                      className="w-full py-2 rounded-xl bg-purple-950/60 hover:bg-purple-900/70 border border-amber-300/35 text-amber-200 text-xs font-bold cursor-pointer transition-colors"
                    >
                      🃏 No Trump (Joker Only)
                    </button>
                    <button
                      type="button"
                      onClick={() => onSend({ type: 'start_partner_trump' })}
                      className="w-full mt-2 py-2.5 px-3 rounded-xl bg-emerald-950/80 hover:bg-emerald-900/80 border border-amber-300/45 text-amber-200 text-xs font-extrabold cursor-pointer transition-colors"
                    >
                      <div>🎴 7th Card Trump (Partner Blind Draw)</div>
                      <div className="text-[10px] font-medium text-emerald-100/70 mt-0.5">
                        Pick 1 face-down card from a teammate&apos;s shuffled hand
                      </div>
                    </button>
                  </div>
                </div>
              )}

              {/* 7th Card Trump (Partner Blind Draw) Plaque */}
              {state.phase === 'partner_trump' && state.partnerTrump && (() => {
                const pt = state.partnerTrump;
                const partnerName = pt.partnerSeat !== null ? state.seats[pt.partnerSeat].name : '';
                const shufflerName = pt.shufflerSeat !== null ? state.seats[pt.shufflerSeat].name : '';
                const callerName =
                  pt.callerSeat === state.mySeat ? 'You' : state.seats[pt.callerSeat].name;
                const isCancelled = pt.stage === 'reveal' && pt.valid === false;
                const nextDealerName =
                  pt.nextDealerSeat !== null && pt.nextDealerSeat !== undefined
                    ? pt.nextDealerSeat === state.mySeat
                      ? 'You'
                      : state.seats[pt.nextDealerSeat].name
                    : 'next player';
                return (
                  <div className="animate-panel fixed sm:absolute top-[43%] sm:top-1/2 left-1/2 z-40 sm:z-30 w-[min(450px,94vw)] sm:w-[min(450px,94%)] max-h-[62dvh] sm:max-h-none overflow-y-auto rounded-3xl p-[2px] table-outer-rail">
                    <div
                      className={`rounded-[22px] bg-[#0b1713]/96 border p-4 sm:p-5 text-center ${
                        isCancelled ? 'border-rose-400/55' : 'border-amber-300/40'
                      }`}
                    >
                      <div
                        className={`font-display text-xs font-extrabold tracking-[0.22em] mb-2 ${
                          isCancelled ? 'text-rose-300' : 'text-amber-300'
                        }`}
                      >
                        {isCancelled ? '7TH CARD TRUMP · ROUND CANCELLED' : '7TH CARD TRUMP'}
                      </div>

                      {pt.stage === 'offer' && (
                        isMyPartnerOfferTurn ? (
                          <>
                            <p className="text-xs text-stone-300 mb-4">
                              <strong className="text-amber-200">{callerName}</strong> requested a blind draw. Offer your 8 cards face-down?
                            </p>
                            <div className="grid grid-cols-2 gap-2.5">
                              <button
                                type="button"
                                onClick={() => onSend({ type: 'offer_partner_hand', deferToOther: true })}
                                className="py-2.5 px-3 rounded-xl bg-black/50 hover:bg-white/10 border border-white/20 text-stone-200 font-bold text-xs cursor-pointer transition-colors"
                              >
                                Let Partner Offer
                              </button>
                              <button
                                type="button"
                                onClick={() => onSend({ type: 'offer_partner_hand', deferToOther: false })}
                                className="py-2.5 px-3 rounded-xl btn-gold-game font-extrabold text-xs cursor-pointer"
                              >
                                Offer My Hand
                              </button>
                            </div>
                          </>
                        ) : (
                          <p className="text-xs text-stone-300 py-3">
                            Waiting for{' '}
                            <strong className="text-emerald-200">
                              {pt.eligiblePartners.map((s) => state.seats[s].name).join(' or ')}
                            </strong>{' '}
                            to offer their hand…
                          </p>
                        )
                      )}

                      {pt.stage === 'shuffle' && (
                        <div className="py-2">
                          <div className="flex items-center justify-center my-3">
                            {Array.from({ length: 8 }).map((_, i) => (
                              <span
                                key={i}
                                className={`w-9 h-13 rounded-lg card-back-mini shuffle-wobble shadow-xl ${
                                  i > 0 ? '-ml-4' : ''
                                }`}
                                style={
                                  {
                                    '--r': `${(i - 3.5) * 3.5}deg`,
                                    animationDelay: `${i * 55}ms`,
                                  } as React.CSSProperties
                                }
                              />
                            ))}
                          </div>
                          <p className="text-xs text-amber-100/85 font-semibold">
                            {shufflerName} shuffling {partnerName}&apos;s 8 cards…
                          </p>
                        </div>
                      )}

                      {pt.stage === 'pick' && (
                        <div>
                          <p className="text-xs text-stone-300 mb-3">
                            {isMyPartnerPickTurn
                              ? `Pick 1 face-down card from ${partnerName}'s shuffled hand`
                              : `${callerName} is picking a blind card from ${partnerName}…`}
                          </p>
                          <div className="grid grid-cols-4 sm:flex sm:items-center sm:justify-center gap-2 py-2 justify-items-center">
                            {Array.from({ length: 8 }).map((_, i) =>
                              isMyPartnerPickTurn ? (
                                <button
                                  key={i}
                                  type="button"
                                  aria-label={`Pick card ${i + 1}`}
                                  onClick={() => onSend({ type: 'pick_partner_card', index: i })}
                                  className="w-10 h-14 sm:w-11 sm:h-16 rounded-lg card-back-mini shadow-xl border border-amber-300/40 hover:-translate-y-2.5 hover:ring-2 hover:ring-amber-300 transition-transform duration-150 cursor-pointer"
                                />
                              ) : (
                                <span
                                  key={i}
                                  className="w-9 h-13 sm:w-10 sm:h-14 rounded-lg card-back-mini shadow-lg border border-amber-300/25 opacity-85"
                                />
                              )
                            )}
                          </div>
                        </div>
                      )}

                      {pt.stage === 'reveal' && pt.revealedCard && (
                        <div className="flex flex-col items-center py-1">
                          <div className="text-[11px] text-stone-300 font-semibold mb-1">
                            Drawn from {partnerName}&apos;s hand
                          </div>
                          <div className="my-2">
                            <PlayingCard
                              card={pt.revealedCard}
                              trumpSuit={
                                pt.valid
                                  ? pt.revealedCard.isJoker
                                    ? 'notrump'
                                    : (pt.revealedCard.suit as Suit)
                                  : null
                              }
                              size="table"
                              highlightWin={Boolean(pt.valid)}
                            />
                          </div>
                          <div
                            className={`mt-2 px-3.5 py-1.5 rounded-full text-xs font-extrabold border ${
                              pt.valid
                                ? 'bg-emerald-950/90 border-emerald-400/70 text-emerald-200'
                                : 'bg-rose-950/90 border-rose-400/70 text-rose-200'
                            }`}
                          >
                            {pt.valid ? '✓ ' : '✕ '}
                            {pt.reason}
                          </div>
                          {pt.valid === false && (
                            <>
                              <p className="text-xs text-stone-300 mt-2.5">
                                Round cancelled · 0 points lost · Next deal:{' '}
                                <strong className="text-amber-200">{nextDealerName}</strong>
                              </p>
                              {isHost || pt.callerSeat === state.mySeat ? (
                                <button
                                  type="button"
                                  onClick={() => onSend({ type: 'confirm_partner_redeal' })}
                                  className="mt-3.5 w-full py-2.5 rounded-xl btn-gold-game font-extrabold text-xs cursor-pointer"
                                >
                                  Deal Next Hand
                                </button>
                              ) : (
                                <p className="text-[11px] text-stone-400 mt-3">
                                  Waiting to deal next hand…
                                </p>
                              )}
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })()}

              {/* Opponent Double Decision Plaque — appears ONLY on your defender turn */}
              {isMyDoubleTurn && (
                <div className="animate-panel fixed sm:absolute top-[44%] sm:top-1/2 left-1/2 z-40 sm:z-30 w-[min(410px,92vw)] sm:w-[min(410px,92%)] rounded-3xl p-[2px] table-outer-rail">
                  <div className="rounded-[22px] bg-[#0b1713]/96 border border-amber-300/40 p-4 sm:p-5 text-center">
                    <div className="font-display text-xs font-extrabold tracking-[0.22em] text-amber-300 mb-1">
                      DOUBLE THIS CALL?
                    </div>
                    {state.highBidderSeat !== null && (
                      <h2 className="text-base font-extrabold text-white mb-1 flex items-center justify-center gap-1.5 flex-wrap">
                        <span
                          className={
                            state.seats[state.highBidderSeat].team === 'A'
                              ? 'text-emerald-300'
                              : 'text-rose-300'
                          }
                        >
                          {state.seats[state.highBidderSeat].name}
                        </span>
                        <span className="text-stone-300 font-semibold">called</span>
                        <span className="text-amber-200">{state.highBid}</span>
                        <span className="text-stone-400">·</span>
                        <span className="text-white">
                          {trumpMeta ? `${trumpMeta.symbol} ${trumpMeta.name}` : 'Trump'}
                        </span>
                      </h2>
                    )}
                    <p className="text-xs text-emerald-100/75 mb-4">
                      Double raises stakes to{' '}
                      <strong className="text-emerald-300">+{(state.highBid ?? 4) * 2}</strong> /{' '}
                      <strong className="text-rose-400">−{(state.highBid ?? 4) * 2}</strong>.
                    </p>
                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => onSend({ type: 'double_decision', double: false })}
                        className="py-3 px-3 rounded-xl bg-black/50 hover:bg-white/10 border border-white/20 text-stone-200 font-bold text-xs cursor-pointer transition-colors"
                      >
                        No Double (±{state.highBid})
                      </button>
                      <button
                        type="button"
                        onClick={() => onSend({ type: 'double_decision', double: true })}
                        className="py-3 px-3 rounded-xl btn-gold-game font-extrabold text-xs cursor-pointer"
                      >
                        Double! (±{(state.highBid ?? 4) * 2})
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Full Sweep (±16) 2-Trick-Early Call Plaque */}
              {state.phase === 'full_call' && (
                <div className="animate-panel fixed sm:absolute top-[44%] sm:top-1/2 left-1/2 z-40 sm:z-30 w-[min(410px,92vw)] sm:w-[min(410px,92%)] rounded-3xl p-[2px] table-outer-rail">
                  <div className="rounded-[22px] bg-[#0b1713]/96 border border-amber-300/40 p-4 sm:p-5 text-center">
                    <div className="font-display text-xs font-extrabold tracking-[0.22em] text-amber-300 mb-1">
                      6–0 UNDEFEATED · 2 TRICKS LEFT
                    </div>
                    <h2 className="text-lg font-extrabold text-white mb-1.5">
                      Call Full Sweep?
                    </h2>
                    <p className="text-xs text-emerald-100/75 mb-4">
                      Win both remaining tricks for <strong className="text-emerald-300">+16</strong> — lose even one for <strong className="text-rose-400">−16</strong>.
                    </p>

                    {isMyFullCallTurn ? (
                      <div className="grid grid-cols-2 gap-2.5">
                        <button
                          type="button"
                          onClick={() => onSend({ type: 'full_sweep_decision', callFull: false })}
                          className="py-3 px-3 rounded-xl bg-black/50 hover:bg-white/10 border border-white/20 text-stone-200 font-bold text-xs cursor-pointer transition-colors"
                        >
                          Bank +{state.doubled ? (state.highBid ?? 4) * 2 : state.highBid} (Safe)
                        </button>
                        <button
                          type="button"
                          onClick={() => onSend({ type: 'full_sweep_decision', callFull: true })}
                          className="py-3 px-3 rounded-xl btn-gold-game font-extrabold text-xs cursor-pointer"
                        >
                          Call Full Sweep (±16)
                        </button>
                      </div>
                    ) : (
                      <div className="py-2.5 rounded-xl bg-black/40 border border-amber-300/20 text-xs font-semibold text-amber-200">
                        {state.highBidderSeat !== null
                          ? `${state.seats[state.highBidderSeat].name} is deciding…`
                          : 'Deciding…'}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Round / Match Result Plaque */}
              {(state.phase === 'round_over' || state.phase === 'match_over') && state.roundResult && (
                <div className="animate-panel fixed sm:absolute top-[46%] sm:top-1/2 left-1/2 z-40 sm:z-30 w-[min(410px,92vw)] sm:w-[min(410px,92%)] max-h-[75dvh] sm:max-h-none overflow-y-auto rounded-3xl p-[2px] table-outer-rail">
                  <div className="rounded-[22px] bg-[#0b1713]/96 border border-amber-300/30 p-4 sm:p-5 text-center">
                    <div className="font-display text-[11px] font-extrabold tracking-[0.24em] text-amber-300 mb-1">
                      {state.phase === 'match_over' ? 'MATCH COMPLETE' : `ROUND ${state.roundNumber}`}
                    </div>
                    <h2 className="text-xl font-extrabold text-white mb-1">
                      {state.phase === 'match_over'
                        ? state.roundResult.matchWinner === myTeam
                          ? 'Victory!'
                          : `Team ${state.roundResult.matchWinner} Wins`
                        : state.roundResult.fullSweepCalled
                          ? state.roundResult.cleanSweep
                            ? 'Full Sweep Won! (+16)'
                            : 'Full Sweep Failed! (−16)'
                          : state.roundResult.doubled
                            ? state.roundResult.madeBid
                              ? `Doubled Bid ${state.highBid} Made (+${(state.highBid ?? 4) * 2})`
                              : `Doubled Bid ${state.highBid} Broken (−${(state.highBid ?? 4) * 2})`
                            : state.roundResult.madeBid
                              ? `Bid ${state.highBid} Made (+${state.highBid})`
                              : `Bid ${state.highBid} Broken (−${state.highBid})`}
                    </h2>
                    <p className="text-xs text-emerald-100/70 mb-4">{state.roundResult.summary}</p>

                    <div className="grid grid-cols-2 gap-3 mb-3">
                      <div className="rounded-2xl p-3 bg-emerald-950/50 border border-emerald-400/25">
                        <div className="text-xs font-bold text-emerald-300">Team A</div>
                        <div className="text-2xl font-black text-white mt-0.5 tabular-nums">
                          {fmtSigned(state.scoreA)}
                          <span className="text-xs font-bold text-amber-200 ml-1.5">
                            ({fmtSigned(state.roundResult.deltaA)})
                          </span>
                        </div>
                        <div className="text-[11px] text-emerald-200/60">{state.tricksA} tricks</div>
                      </div>

                      <div className="rounded-2xl p-3 bg-rose-950/40 border border-rose-400/25">
                        <div className="text-xs font-bold text-rose-300">Team B</div>
                        <div className="text-2xl font-black text-white mt-0.5 tabular-nums">
                          {fmtSigned(state.scoreB)}
                          <span className="text-xs font-bold text-amber-200 ml-1.5">
                            ({fmtSigned(state.roundResult.deltaB)})
                          </span>
                        </div>
                        <div className="text-[11px] text-rose-200/60">{state.tricksB} tricks</div>
                      </div>
                    </div>

                    <div className="text-[11px] font-semibold text-amber-200/80 mb-4 tabular-nums">
                      {state.scoreA === 0
                        ? `Tied at 0  (±${target} to win)`
                        : `Team A: ${fmtSigned(state.scoreA)}  |  Team B: ${fmtSigned(state.scoreB)}  (±${target} to win)`}
                    </div>

                    {isHost ? (
                      <button
                        type="button"
                        onClick={() =>
                          onSend({ type: state.phase === 'match_over' ? 'new_match' : 'next_round' })
                        }
                        className="w-full btn-gold-game py-3 rounded-xl font-extrabold text-sm cursor-pointer"
                      >
                        {state.phase === 'match_over' ? 'Play Again' : 'Deal Next Round'}
                      </button>
                    ) : (
                      <p className="text-xs text-stone-400">Waiting for host…</p>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* 5 Player Medallion Seats Perched Directly On the Rail */}
            {state.seats.map((seat) => {
              const rel = toRel(seat.seatIndex);
              if (rel === 0) return null;

              const isActive =
                (state.phase === 'penalty_deal' && state.dealerSeat === seat.seatIndex) ||
                (state.phase === 'bidding' && state.bidOrder[state.bidCursor] === seat.seatIndex) ||
                (state.phase === 'trump' && state.highBidderSeat === seat.seatIndex) ||
                (state.phase === 'partner_trump' &&
                  state.partnerTrump &&
                  ((state.partnerTrump.stage === 'offer' &&
                    state.partnerTrump.eligiblePartners.includes(seat.seatIndex)) ||
                    (state.partnerTrump.stage === 'shuffle' &&
                      state.partnerTrump.shufflerSeat === seat.seatIndex) ||
                    (state.partnerTrump.stage === 'pick' &&
                      state.partnerTrump.callerSeat === seat.seatIndex))) ||
                (state.phase === 'double_call' &&
                  state.doubleOrder[state.doubleCursor] === seat.seatIndex) ||
                (state.phase === 'full_call' && state.highBidderSeat === seat.seatIndex) ||
                (state.phase === 'playing' && state.currentTurn === seat.seatIndex);

              const isDealer = state.dealerSeat === seat.seatIndex;
              const isPenaltyDealer =
                isDealer &&
                ((seat.team === 'A' && state.scoreA < 0) ||
                  (seat.team === 'B' && state.scoreB < 0));
              const isBidder = state.highBidderSeat === seat.seatIndex && state.highBid !== null;
              const isTrickWinner = isTrickPause && trickWinnerSeat === seat.seatIndex;
              const isRightSide = rel === 1 || rel === 2;

              return (
                <div
                  key={seat.seatIndex}
                  className={`absolute flex items-center gap-2 transition-transform duration-200 ${
                    isActive || isTrickWinner ? 'z-30 scale-[1.12] sm:scale-[1.22]' : 'z-20 scale-100'
                  } ${
                    isRightSide ? 'flex-row-reverse' : 'flex-row'
                  } ${SEAT_POSITIONS[rel]}`}
                >
                  {/* Circular Metallic Portrait Medallion */}
                  <div className="relative flex flex-col items-center">
                    {isTrickWinner && (
                      <div
                        className={`trick-win-pop absolute left-1/2 px-2.5 py-0.5 rounded-full text-[11px] font-black whitespace-nowrap shadow-[0_0_16px_rgba(251,191,36,0.75)] z-30 bg-gradient-to-r from-amber-300 to-amber-500 text-black border border-amber-100 ${
                          rel === 3 ? '-bottom-7' : '-top-8'
                        }`}
                      >
                        👑 +1
                      </div>
                    )}
                    {seat.speech &&
                      !isTrickWinner &&
                      speechNow - seat.speech.ts < (seat.speech.isJoker ? 4500 : 3500) && (
                      <div
                        className={`animate-bubble absolute left-1/2 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold whitespace-nowrap shadow-lg z-30 ${
                          rel === 3 ? '-bottom-7' : '-top-8'
                        } ${
                          seat.speech.isJoker
                            ? 'bg-gradient-to-r from-amber-300 to-amber-500 text-black'
                            : 'bg-[#fffdf7] text-stone-900'
                        }`}
                      >
                        {seat.speech.text}
                      </div>
                    )}

                    <div
                      ref={(el) => {
                        seatRefs.current[rel] = el;
                      }}
                      className={`w-10 h-10 sm:w-14 sm:h-14 rounded-full border-[2.5px] relative ${
                        isTrickWinner && winnerCatching ? 'winner-catch' : ''
                      } ${
                        isActive || isTrickWinner
                          ? 'border-amber-300 turn-halo'
                          : seat.team === 'A'
                            ? 'border-emerald-400 shadow-md sm:shadow-[0_0_20px_rgba(16,185,129,0.38),0_8px_18px_rgba(0,0,0,0.68)]'
                            : 'border-rose-400 shadow-md sm:shadow-[0_0_20px_rgba(244,63,94,0.34),0_8px_18px_rgba(0,0,0,0.68)]'
                      }`}
                    >
                      <div className="w-full h-full rounded-full overflow-hidden">
                        <PlayerAvatar avatar={seat.avatar} team={seat.team} />
                      </div>

                      {/* Dealer Coin */}
                      {isDealer && (
                        <span
                          title={isPenaltyDealer ? 'Penalty Dealer (Trailing Team)' : 'Dealer'}
                          className={`absolute -top-1 -left-1 w-5 h-5 rounded-full text-[10px] font-black flex items-center justify-center border shadow ${
                            isPenaltyDealer
                              ? 'bg-gradient-to-b from-rose-400 to-rose-600 text-white border-rose-200'
                              : 'bg-gradient-to-b from-stone-100 to-stone-300 text-stone-900 border-stone-500'
                          }`}
                        >
                          D
                        </span>
                      )}

                      {/* Active Bid & Trump Caller Brass Chip */}
                      {isBidder && (
                        <span
                          title={`Trump Caller · Bid ${state.highBid}`}
                          className="absolute -top-1.5 -right-2 px-1.5 h-5 rounded-full bg-gradient-to-b from-amber-200 to-amber-500 text-black text-[10px] font-black flex items-center justify-center gap-0.5 border border-amber-800 shadow-md"
                        >
                          <span>{state.highBid}</span>
                          {trumpMeta && (
                            <span
                              className={
                                trumpMeta.color === 'red' ? 'text-[#b91c1c]' : 'text-black'
                              }
                            >
                              {trumpMeta.symbol}
                            </span>
                          )}
                        </span>
                      )}

                      {!seat.isBot && !seat.connected && (
                        <span
                          title="Disconnected"
                          className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-rose-500 ring-2 ring-[#0b110e]"
                        />
                      )}
                    </div>

                    {/* Team-Toned Name Ribbon tucked cleanly under portrait */}
                    <div
                      className={`-mt-1.5 px-1.5 sm:px-2.5 py-0.5 rounded-full shadow-md flex items-center gap-1 sm:gap-1.5 max-w-[74px] sm:max-w-[104px] relative z-10 border ${
                        seat.team === 'A'
                          ? 'bg-emerald-950/95 border-emerald-400/65 text-emerald-100'
                          : 'bg-rose-950/95 border-rose-400/60 text-rose-100'
                      }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                          seat.team === 'A' ? 'bg-emerald-400' : 'bg-rose-400'
                        }`}
                      />
                      <span className="text-[10px] sm:text-[11px] font-bold truncate">{seat.name}</span>
                      {!seat.isBot && !seat.connected && isHost && (
                        <button
                          type="button"
                          onClick={() =>
                            onSend({ type: 'toggle_bot_takeover', seatIndex: seat.seatIndex })
                          }
                          title="Toggle AI takeover"
                          className={`p-0.5 rounded-full cursor-pointer ${
                            seat.botTakeover ? 'bg-amber-300 text-black' : 'text-amber-200'
                          }`}
                        >
                          <Bot className="w-2.5 h-2.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Mini Physical Royal Card-Back Fan (Shows Remaining Hand Visually!) */}
                  {seat.cardCount > 0 && (
                    <div className="hidden sm:flex items-center -mt-2">
                      {Array.from({ length: seat.cardCount }).map((_, idx) => (
                        <span
                          key={idx}
                          className={`w-3.5 h-5 rounded-[3px] card-back-mini ${
                            idx > 0 ? '-ml-2' : ''
                          }`}
                          style={{
                            transform: `rotate(${(idx - (seat.cardCount - 1) / 2) * 3}deg)`,
                          }}
                        />
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Bottom Player Dock: Status Pill + Luxury Fanned Hand */}
        <section className="flex flex-col items-center gap-1 shrink-0 z-20 -mt-1">
          <div
            ref={(el) => {
              seatRefs.current[0] = el;
            }}
            className={`flex items-center gap-2.5 px-4 py-1 rounded-full bg-[#0b1511]/95 shadow-lg text-xs transition-transform duration-200 ${
              isTrickPause && trickWinnerSeat === state.mySeat && winnerCatching
                ? 'winner-catch'
                : ''
            } ${
              isTrickPause && trickWinnerSeat === state.mySeat
                ? 'border-2 border-amber-300 scale-105 shadow-[0_0_22px_rgba(245,201,105,0.45)]'
                : isMyPenaltyDealTurn ||
                    isMyBidTurn ||
                    isMyTrumpTurn ||
                    isMyPartnerOfferTurn ||
                    isMyPartnerPickTurn ||
                    isMyDoubleTurn ||
                    isMyFullCallTurn ||
                    isMyPlayTurn
                  ? 'border-2 border-amber-300 scale-105 shadow-[0_0_18px_rgba(245,201,105,0.35)]'
                  : 'border border-amber-300/30'
            }`}
          >
            {state.mySeat !== null && state.dealerSeat === state.mySeat && (() => {
              const iAmPenaltyDealer =
                (myTeam === 'A' && state.scoreA < 0) || (myTeam === 'B' && state.scoreB < 0);
              return (
                <span
                  title={iAmPenaltyDealer ? 'Penalty Dealer (Trailing Team)' : 'You are the Dealer'}
                  className={`w-4 h-4 rounded-full text-[9px] font-black flex items-center justify-center border shadow shrink-0 ${
                    iAmPenaltyDealer
                      ? 'bg-gradient-to-b from-rose-400 to-rose-600 text-white border-rose-200'
                      : 'bg-gradient-to-b from-stone-100 to-stone-300 text-stone-900 border-stone-500'
                  }`}
                >
                  D
                </span>
              );
            })()}
            <span className="font-bold text-amber-200">{statusPrompt}</span>
            {isTrickPause && trickWinnerSeat === state.mySeat && (
              <span className="px-1.5 py-px rounded-full bg-gradient-to-r from-amber-300 to-amber-500 text-black text-[10px] font-black shadow">
                +1
              </span>
            )}
            {state.jokerPlayedBySeat === null && state.phase === 'playing' && (
              <>
                <span className="w-1 h-1 rounded-full bg-amber-300/40" />
                <span className="text-stone-300 font-semibold">
                  {state.trickNumber === 1 || state.trickNumber === 8
                    ? '🃏 Locked'
                    : iHaveJoker
                      ? '🃏 In hand'
                      : '🃏 Live'}
                </span>
              </>
            )}
          </div>

          <div className="flex justify-center items-end min-h-[112px] sm:min-h-[154px] pt-1 sm:pt-2 pb-0.5 px-1 max-w-full">
            {state.myHand.map((card, idx) => {
              const playable = isMyPlayTurn && legalSet.has(card.id);
              const blocked = isMyPlayTurn && !playable;
              const total = state.myHand.length;
              const center = (total - 1) / 2;
              const offset = idx - center;
              const angle = offset * 1.3;
              const lift = Math.abs(offset) * 1.25;
              const mobileOverlap =
                idx === 0
                  ? ''
                  : total >= 7
                    ? '-ml-[28px] sm:ml-1.5'
                    : total >= 5
                      ? '-ml-[18px] sm:ml-1.5'
                      : 'ml-1 sm:ml-1.5';

              const leadCard = state.currentTrick[0]?.card;
              const hasTrump = state.trumpSuit !== null && state.trumpSuit !== 'notrump';
              const tooltip = blocked
                ? card.isJoker && (state.trickNumber === 1 || state.trickNumber === 8)
                  ? 'Joker cannot be played on Trick 1 or Trick 8'
                  : state.trickNumber === 7 && iHaveJoker
                    ? 'Must play Joker on Trick 7'
                    : leadCard?.isJoker && hasTrump
                      ? 'Joker led — must play a trump card'
                      : leadCard &&
                          hasTrump &&
                          leadCard.suit === state.trumpSuit &&
                          !card.isJoker &&
                          card.suit === state.trumpSuit
                        ? 'Must play a higher trump card'
                        : 'Must follow led suit'
                : undefined;

              const isPendingThis = pendingPlayId === card.id;
              return (
                <button
                  key={card.id}
                  type="button"
                  title={tooltip}
                  disabled={!playable || pendingPlayId !== null}
                  onClick={() => {
                    if (!playable || pendingPlayId !== null) return;
                    sound.unlock();
                    setPendingPlayId(card.id);
                    onSend({ type: 'play_card', cardId: card.id });
                  }}
                  style={{
                    transform: isPendingThis
                      ? 'translate3d(0, -34px, 0) scale(0.92)'
                      : blocked
                        ? `translateY(${lift + 12}px) rotate(${angle}deg)`
                        : `translateY(${lift}px) rotate(${angle}deg)`,
                  }}
                  className={`hand-card-slot relative bg-transparent border-0 p-0 shrink-0 ${mobileOverlap} ${
                    isPendingThis
                      ? 'opacity-30 pointer-events-none'
                      : playable
                        ? 'is-playable cursor-pointer opacity-100'
                        : blocked
                          ? 'cursor-not-allowed opacity-45'
                          : 'cursor-default opacity-100'
                  }`}
                >
                  <PlayingCard card={card} trumpSuit={state.trumpSuit} size="hand" />
                </button>
              );
            })}
          </div>
        </section>

        {/* Table Chat Drawer */}
        {showChat && (
          <aside className="absolute top-2 right-4 bottom-40 w-[min(280px,88vw)] z-40 bg-[#0b1511]/97 border border-amber-300/30 rounded-2xl shadow-2xl sm:backdrop-blur-md flex flex-col overflow-hidden">
            <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-white/10">
              <span className="text-xs font-bold text-amber-200">Table Chat</span>
              <button
                type="button"
                onClick={() => setShowChat(false)}
                className="p-1 rounded hover:bg-white/10 text-stone-400 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-2 text-xs">
              {state.chat.length === 0 ? (
                <p className="text-stone-500 text-center py-8">Say hi to the table</p>
              ) : (
                state.chat.map((m) => (
                  <div key={m.id} className="bg-black/35 rounded-xl px-2.5 py-1.5">
                    <span
                      className={`font-bold mr-1.5 ${
                        m.senderTeam === 'A' ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {m.senderName}
                    </span>
                    <span className="text-stone-200">{m.text}</span>
                  </div>
                ))
              )}
            </div>

            <div className="px-2.5 py-1.5 flex flex-wrap gap-1 border-t border-white/10">
              {QUICK_CHATS.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => sendChat(q)}
                  className="text-[10.5px] font-semibold px-2 py-0.5 rounded-full bg-white/8 hover:bg-amber-400/20 text-amber-100 cursor-pointer"
                >
                  {q}
                </button>
              ))}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                sendChat(chatInput);
              }}
              className="p-2 border-t border-white/10 flex gap-1.5"
            >
              <input
                type="text"
                maxLength={120}
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder="Message…"
                className="flex-1 bg-black/45 border border-white/12 rounded-lg px-2.5 py-1.5 text-xs text-white placeholder:text-stone-500 focus:outline-none focus:border-amber-300/60"
              />
              <button
                type="submit"
                className="p-2 rounded-lg btn-gold-game cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </form>
          </aside>
        )}
      </main>

      {/* Last Trick Modal */}
      {showLastTrick && state.lastTrick && (
        <div
          onClick={() => setShowLastTrick(false)}
          className="fixed inset-0 z-50 bg-black/80 sm:backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-[#0b1612] border border-amber-300/35 rounded-2xl overflow-hidden shadow-2xl"
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-white/10">
              <h3 className="text-sm font-bold text-amber-200">Last Trick</h3>
              <button
                type="button"
                onClick={() => setShowLastTrick(false)}
                className="p-1 rounded hover:bg-white/10 text-stone-400 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 grid grid-cols-3 gap-3 justify-items-center">
              {state.lastTrick.map((entry) => {
                const isWin = entry.seatIndex === state.lastTrickWinnerSeat;
                return (
                  <div key={entry.seatIndex} className="flex flex-col items-center gap-1.5">
                    <PlayingCard
                      card={entry.card}
                      trumpSuit={state.trumpSuit}
                      size="mini"
                      highlightWin={isWin}
                    />
                    <span className={`text-[11px] font-bold ${isWin ? 'text-amber-300' : 'text-stone-400'}`}>
                      {state.seats[entry.seatIndex].name}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Shared How to Play / Rules Modal */}
      <HowToPlay open={showRules} onClose={() => setShowRules(false)} />
    </div>
  );
};
