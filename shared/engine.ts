// Core 6-Player Loris (লরিজ) Rules Engine — Shared by Server (Durable Object) & Client
import type { Card, GameSettings, RoundResult, Suit, Team, TrickEntry, TrumpChoice } from './types';

export const SUITS: Suit[] = ['spades', 'hearts', 'diamonds', 'clubs'];

export const SUIT_META: Record<
  TrumpChoice,
  { symbol: string; name: string; color: 'red' | 'black' | 'gold' }
> = {
  spades:   { symbol: '♠', name: 'Spades',   color: 'black' },
  hearts:   { symbol: '♥', name: 'Hearts',   color: 'red'   },
  diamonds: { symbol: '♦', name: 'Diamonds', color: 'red'   },
  clubs:    { symbol: '♣', name: 'Clubs',    color: 'black' },
  notrump:  { symbol: '🃏', name: 'No Trump', color: 'gold'  },
};

export const RANKS = [
  { rank: '3',  value: 3  },
  { rank: '4',  value: 4  },
  { rank: '5',  value: 5  },
  { rank: '6',  value: 6  },
  { rank: '7',  value: 7  },
  { rank: '8',  value: 8  },
  { rank: '9',  value: 9  },
  { rank: '10', value: 10 },
  { rank: 'J',  value: 11 },
  { rank: 'Q',  value: 12 },
  { rank: 'K',  value: 13 },
  { rank: 'A',  value: 14 },
];

export const BOT_PROFILES = [
  { name: 'Maverick', avatar: 'ace'     },
  { name: 'Vesper',   avatar: 'queen'   },
  { name: 'Kairo',    avatar: 'phantom' },
  { name: 'Baron',    avatar: 'baron'   },
  { name: 'Zara',     avatar: 'fox'     },
  { name: 'Dante',    avatar: 'wolf'    },
];

export const DEFAULT_SETTINGS: GameSettings = {
  targetScore: 32,
  winMode: 'diff',
  failScoring: 'penalty',
  jokerPlayRule: 'anytime',
  direction: 'ccw',
  aiSpeed: 'normal',
};

export function getTeamForSeat(seatIndex: number): Team {
  return seatIndex % 2 === 0 ? 'A' : 'B';
}

/** 48-card deck: 3..A across 4 suits, replacing 3♣ with the single Supreme Joker */
export function createDeck(): Card[] {
  const deck: Card[] = [];
  for (const suit of SUITS) {
    for (const r of RANKS) {
      if (suit === 'clubs' && r.rank === '3') continue;
      deck.push({
        id: `${r.rank}_${suit}`,
        suit,
        rank: r.rank,
        value: r.value,
        isJoker: false,
      });
    }
  }
  deck.push({
    id: 'JOKER',
    suit: 'joker',
    rank: 'JOKER',
    value: 99,
    isJoker: true,
  });
  return deck;
}

export function shuffle(deck: Card[]): Card[] {
  const arr = [...deck];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function sortHand(hand: Card[], trumpSuit: TrumpChoice | null = null): Card[] {
  const suitOrder: Record<Suit, number> = { spades: 0, hearts: 1, clubs: 2, diamonds: 3 };
  return [...hand].sort((a, b) => {
    if (a.isJoker) return 1;
    if (b.isJoker) return -1;
    if (trumpSuit && trumpSuit !== 'notrump') {
      const aT = a.suit === trumpSuit ? 1 : 0;
      const bT = b.suit === trumpSuit ? 1 : 0;
      if (aT !== bT) return aT - bT;
    }
    if (a.suit !== b.suit) {
      return suitOrder[a.suit as Suit] - suitOrder[b.suit as Suit];
    }
    return a.value - b.value;
  });
}

export function nextSeat(seatIndex: number, direction: 'ccw' | 'cw' = 'ccw'): number {
  return direction === 'ccw' ? (seatIndex + 1) % 6 : (seatIndex + 5) % 6;
}

/**
 * Determine next dealer:
 * - Tied (0–0): rotates serially around the table.
 * - One team in minus (< 0): ONLY that trailing team's 3 seats rotate the deal (Penalty Deal).
 */
export function getNextDealerSeat(
  currentDealer: number,
  scoreA: number,
  scoreB: number,
  direction: 'ccw' | 'cw' = 'ccw'
): number {
  let candidate = nextSeat(currentDealer, direction);
  if (scoreA === scoreB) return candidate;
  const minusTeam: Team = scoreA < scoreB ? 'A' : 'B';
  while (getTeamForSeat(candidate) !== minusTeam) {
    candidate = nextSeat(candidate, direction);
  }
  return candidate;
}

/**
 * Validate a blind card drawn from a teammate's shuffled hand for 7th Card Trump:
 * - Joker drawn => valid (No Trump).
 * - Suit drawn => valid if caller holds >= 1 honor (10, J, Q, K, A) OR >= 2 cards (3–9 included).
 * - Otherwise invalid => round cancels with 0 penalty & deal passes to next eligible dealer.
 */
export function validatePartnerTrumpDraw(
  callerHand: Card[],
  drawnCard: Card
): { valid: boolean; trumpSuit: TrumpChoice; reason: string } {
  if (drawnCard.isJoker) {
    return { valid: true, trumpSuit: 'notrump', reason: 'Joker drawn — No Trump!' };
  }
  const suit = drawnCard.suit as Suit;
  const meta = SUIT_META[suit];
  const callerOfSuit = callerHand.filter((c) => !c.isJoker && c.suit === suit);
  const hasHonor = callerOfSuit.some((c) => c.value >= 10);
  if (hasHonor || callerOfSuit.length >= 2) {
    return { valid: true, trumpSuit: suit, reason: `${meta.symbol} ${meta.name} Trump confirmed!` };
  }
  const detail =
    callerOfSuit.length === 0
      ? `No ${meta.symbol} ${meta.name} in hand — need 10–A or 2+ ${meta.symbol}`
      : `Only 1 low card (${callerOfSuit[0].rank}${meta.symbol}) — need 10–A or 2+ ${meta.symbol}`;
  return {
    valid: false,
    trumpSuit: suit,
    reason: detail,
  };
}

export function getBiddingOrder(dealerSeat: number, direction: 'ccw' | 'cw' = 'ccw'): number[] {
  const order: number[] = [];
  let cur = nextSeat(dealerSeat, direction);
  for (let i = 0; i < 6; i++) {
    order.push(cur);
    cur = nextSeat(cur, direction);
  }
  return order;
}

export function getLegalCards(
  hand: Card[],
  currentTrick: TrickEntry[],
  settings: GameSettings = DEFAULT_SETTINGS,
  trickNumber = 2,
  trumpSuit: TrumpChoice | null = null
): Card[] {
  const joker = hand.find((c) => c.isJoker);
  const nonJoker = hand.filter((c) => !c.isJoker);

  // Rule: Joker cannot be played on Trick 1 or Trick 8.
  // - On Trick 1: Joker is strictly excluded.
  // - On Trick 7: If still holding the Joker, player MUST play it now so it isn't stuck on Trick 8!
  if (trickNumber === 7 && joker) {
    return [joker];
  }

  const eligiblePool =
    (trickNumber === 1 || trickNumber === 8) && nonJoker.length > 0 ? nonJoker : hand;

  if (!currentTrick || currentTrick.length === 0) return eligiblePool;

  const hasTrump = trumpSuit !== null && trumpSuit !== 'notrump';
  const canUseAnytimeJoker =
    settings.jokerPlayRule === 'anytime' && Boolean(joker) && trickNumber > 1 && trickNumber < 8;

  const leadCard = currentTrick[0].card;

  // Rule A: Leading the Joker makes playing a trump mandatory (if held).
  if (leadCard.isJoker) {
    if (hasTrump) {
      const myTrumps = eligiblePool.filter((c) => !c.isJoker && c.suit === trumpSuit);
      if (myTrumps.length > 0) return myTrumps;
    }
    return eligiblePool;
  }

  const ledSuit = leadCard.suit;

  // Rule B: Leading trump makes playing a HIGHER trump mandatory (over-trump) if held;
  // otherwise any lower trump is required. If void in trump, any eligible card is legal.
  if (hasTrump && ledSuit === trumpSuit) {
    const myTrumps = eligiblePool.filter((c) => !c.isJoker && c.suit === trumpSuit);
    if (myTrumps.length > 0) {
      const jokerInTrick = currentTrick.some((e) => e.card.isJoker);
      if (!jokerInTrick) {
        const highestPlayedTrump = Math.max(
          ...currentTrick
            .filter((e) => !e.card.isJoker && e.card.suit === trumpSuit)
            .map((e) => e.card.value)
        );
        const higherTrumps = myTrumps.filter((c) => c.value > highestPlayedTrump);
        if (higherTrumps.length > 0) {
          return canUseAnytimeJoker && joker ? [...higherTrumps, joker] : higherTrumps;
        }
      }
      return canUseAnytimeJoker && joker ? [...myTrumps, joker] : myTrumps;
    }
    return eligiblePool;
  }

  const matchingSuit = eligiblePool.filter((c) => !c.isJoker && c.suit === ledSuit);

  if (matchingSuit.length > 0) {
    if (canUseAnytimeJoker && joker) {
      return [...matchingSuit, joker];
    }
    return matchingSuit;
  }

  return eligiblePool;
}

export function cardBeats(
  challenger: Card,
  currentBest: Card,
  ledSuit: Suit | null,
  trumpSuit: TrumpChoice | null
): boolean {
  if (challenger.isJoker) return true;
  if (currentBest.isJoker) return false;

  const hasTrump = trumpSuit !== null && trumpSuit !== 'notrump';
  const cIsTrump = hasTrump && challenger.suit === trumpSuit;
  const bIsTrump = hasTrump && currentBest.suit === trumpSuit;

  if (cIsTrump && !bIsTrump) return true;
  if (!cIsTrump && bIsTrump) return false;
  if (cIsTrump && bIsTrump) return challenger.value > currentBest.value;

  const cFollows = ledSuit !== null && challenger.suit === ledSuit;
  const bFollows = ledSuit !== null && currentBest.suit === ledSuit;

  if (cFollows && !bFollows) return true;
  if (!cFollows && bFollows) return false;
  if (cFollows && bFollows) return challenger.value > currentBest.value;

  return false;
}

export function getTrickWinner(
  trick: TrickEntry[],
  trumpSuit: TrumpChoice | null
): TrickEntry | null {
  if (!trick || trick.length === 0) return null;
  const ledSuit: Suit | null = trick[0].card.isJoker ? null : (trick[0].card.suit as Suit);
  let best = trick[0];
  for (let i = 1; i < trick.length; i++) {
    if (cardBeats(trick[i].card, best.card, ledSuit, trumpSuit)) {
      best = trick[i];
    }
  }
  return best;
}

export function scoreRound(params: {
  bidAmount: number;
  bidderSeat: number;
  tricksA: number;
  tricksB: number;
  scoreA: number;
  scoreB: number;
  fullSweepCalled?: boolean;
  doubled?: boolean;
  endedEarly?: boolean;
  settings: GameSettings;
}): RoundResult {
  const {
    bidAmount,
    bidderSeat,
    tricksA,
    tricksB,
    scoreA,
    scoreB,
    fullSweepCalled = false,
    doubled = false,
    endedEarly = false,
    settings,
  } = params;
  const callingTeam = getTeamForSeat(bidderSeat);
  const defendingTeam: Team = callingTeam === 'A' ? 'B' : 'A';
  const callingTricks = callingTeam === 'A' ? tricksA : tricksB;
  const defendingTricks = defendingTeam === 'A' ? tricksA : tricksB;

  const isFullSweep = fullSweepCalled || bidAmount === 8;
  const isDoubled = !isFullSweep && Boolean(doubled);
  const cleanSweep = callingTricks === 8;
  const madeBid = isFullSweep ? cleanSweep : callingTricks >= bidAmount;

  const pts = isFullSweep ? 16 : isDoubled ? bidAmount * 2 : bidAmount;
  let deltaA = 0;
  let deltaB = 0;
  let summary = '';

  if (madeBid) {
    deltaA = callingTeam === 'A' ? pts : -pts;
    deltaB = -deltaA;
    if (isFullSweep) {
      summary = `FULL SWEEP! Team ${callingTeam} won all 8 tricks (+16 / −16).`;
    } else if (isDoubled) {
      summary = `DOUBLED Bid ${bidAmount} Made! Team ${callingTeam} +${pts}, Team ${defendingTeam} −${pts}.`;
    } else if (endedEarly) {
      summary = `Bid ${bidAmount} Secured! Team ${callingTeam} +${bidAmount}, Team ${defendingTeam} −${bidAmount}.`;
    } else {
      summary = `Team ${callingTeam} made ${callingTricks}/${bidAmount} (+${bidAmount} / −${bidAmount}).`;
    }
  } else {
    deltaA = callingTeam === 'A' ? -pts : pts;
    deltaB = -deltaA;
    if (isFullSweep) {
      summary = `Full Sweep Failed! Team ${callingTeam} −16, Team ${defendingTeam} +16.`;
    } else if (isDoubled) {
      summary = `DOUBLED Bid ${bidAmount} Broken! Team ${callingTeam} −${pts}, Team ${defendingTeam} +${pts}.`;
    } else {
      summary = `Bid ${bidAmount} Broken! Team ${callingTeam} −${bidAmount}, Team ${defendingTeam} +${bidAmount}.`;
    }
  }

  const nextA = scoreA + deltaA;
  const nextB = scoreB + deltaB;
  let matchWinner: Team | null = null;
  if (nextA >= settings.targetScore || nextB <= -settings.targetScore) {
    matchWinner = 'A';
  } else if (nextB >= settings.targetScore || nextA <= -settings.targetScore) {
    matchWinner = 'B';
  }

  return {
    callingTeam,
    defendingTeam,
    callingTricks,
    defendingTricks,
    madeBid,
    fullSweepCalled: isFullSweep,
    doubled: isDoubled,
    cleanSweep,
    endedEarly,
    deltaA,
    deltaB,
    summary,
    matchWinner,
  };
}
