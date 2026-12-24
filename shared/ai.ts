// Partnership-Aware AI for 6-Player Loris (লরিজ) — Runs Server-Side inside Durable Object
import { SUITS, cardBeats, getLegalCards, getTeamForSeat, getTrickWinner } from './engine';
import type { Card, GameSettings, Suit, TrickEntry, TrumpChoice } from './types';

export function evaluateHandForBidding(hand: Card[]): {
  bestSuit: Suit;
  personalTricks: number;
  hasJoker: boolean;
} {
  const hasJoker = hand.some((c) => c.isJoker);
  let bestSuit: Suit = 'spades';
  let bestScore = -1;

  for (const suit of SUITS) {
    const trumpCards = hand.filter((c) => !c.isJoker && c.suit === suit);
    const otherCards = hand.filter((c) => !c.isJoker && c.suit !== suit);

    let tricks = 0;
    if (hasJoker) tricks += 1.05;

    const tCount = trumpCards.length;
    if (trumpCards.some((c) => c.rank === 'A')) tricks += 0.95;
    if (trumpCards.some((c) => c.rank === 'K')) tricks += tCount >= 2 ? 0.72 : 0.35;
    if (trumpCards.some((c) => c.rank === 'Q')) tricks += tCount >= 3 ? 0.45 : 0.15;
    if (tCount >= 4) tricks += (tCount - 3) * 0.7;
    else if (tCount === 3) tricks += 0.3;

    for (const s of SUITS) {
      if (s === suit) continue;
      const cards = otherCards.filter((c) => c.suit === s);
      if (cards.some((c) => c.rank === 'A')) tricks += 0.85;
      if (cards.some((c) => c.rank === 'K') && cards.length >= 2) tricks += 0.4;
      if (cards.length === 0 && tCount >= 2) tricks += 0.45;
      else if (cards.length === 1 && tCount >= 3) tricks += 0.2;
    }

    if (tricks > bestScore) {
      bestScore = tricks;
      bestSuit = suit;
    }
  }

  return { bestSuit, personalTricks: bestScore, hasJoker };
}

export function chooseAiBid(params: {
  seatIndex: number;
  hand: Card[];
  currentHighBid: number | null;
  highBidderSeat: number | null;
  isLastBidder: boolean;
}): 'pass' | number {
  const { seatIndex, hand, currentHighBid, highBidderSeat, isLastBidder } = params;
  const { personalTricks } = evaluateHandForBidding(hand);
  const myTeam = getTeamForSeat(seatIndex);
  const partnerLeading =
    highBidderSeat !== null && getTeamForSeat(highBidderSeat) === myTeam;

  const partnerEstimate = 2.35 + (Math.random() * 0.45 - 0.15);
  const rawDesired = Math.floor(personalTricks + partnerEstimate);
  let desiredBid = rawDesired >= 8 && personalTricks >= 5.2 ? 8 : Math.min(7, rawDesired);

  if (partnerLeading && currentHighBid !== null) {
    if (desiredBid >= currentHighBid + 2 && personalTricks >= 4.2) {
      return personalTricks >= 5.2 ? Math.min(8, currentHighBid + 1) : Math.min(7, currentHighBid + 1);
    }
    return 'pass';
  }

  const minLegalBid = currentHighBid !== null ? currentHighBid + 1 : 4;

  if (isLastBidder && currentHighBid === null) {
    return Math.max(4, Math.min(6, desiredBid));
  }

  if (minLegalBid <= 8 && desiredBid >= minLegalBid) {
    if (minLegalBid === 4 && desiredBid >= 6 && personalTricks >= 3.6) {
      return 5;
    }
    return minLegalBid;
  }

  return 'pass';
}

export function chooseAiTrump(hand: Card[]): TrumpChoice {
  return evaluateHandForBidding(hand).bestSuit;
}

/**
 * Pick the eligible AI teammate whose hand has the strongest single-suit concentration
 * (plus honor cards) to offer for a 7th Card Trump blind draw.
 */
export function chooseAiPartnerOffer(hands: Card[][], eligiblePartners: number[]): number {
  let bestSeat = eligiblePartners[0];
  let bestScore = -1;

  for (const seat of eligiblePartners) {
    const hand = hands[seat] ?? [];
    const hasJoker = hand.some((c) => c.isJoker);
    let maxSuitScore = 0;
    for (const suit of SUITS) {
      const cards = hand.filter((c) => !c.isJoker && c.suit === suit);
      const honors = cards.filter((c) => c.value >= 10).length;
      const s = cards.length * 1.4 + honors * 0.65;
      if (s > maxSuitScore) maxSuitScore = s;
    }
    const total = maxSuitScore + (hasJoker ? 0.25 : 0);
    if (total > bestScore) {
      bestScore = total;
      bestSeat = seat;
    }
  }

  return bestSeat;
}

/**
 * Decide whether an opposing defender doubles a 4–7 bid after trump is set.
 */
export function chooseAiDouble(params: {
  hand: Card[];
  trumpSuit: TrumpChoice;
  highBid: number;
}): boolean {
  const { hand, trumpSuit, highBid } = params;
  const hasTrump = trumpSuit !== 'notrump';
  const hasJoker = hand.some((c) => c.isJoker);

  let myStoppers = 0;
  if (hasJoker) myStoppers += 1.2;

  if (hasTrump) {
    const trumps = hand.filter((c) => !c.isJoker && c.suit === trumpSuit);
    const tCount = trumps.length;
    if (trumps.some((c) => c.rank === 'A')) myStoppers += 1.0;
    if (trumps.some((c) => c.rank === 'K')) myStoppers += tCount >= 2 ? 0.75 : 0.35;
    if (trumps.some((c) => c.rank === 'Q') && tCount >= 3) myStoppers += 0.4;
    if (tCount >= 3) myStoppers += (tCount - 2) * 0.55;
  }

  for (const c of hand) {
    if (!c.isJoker && (!hasTrump || c.suit !== trumpSuit) && c.rank === 'A') {
      myStoppers += 0.75;
    }
  }

  if (highBid === 7) return myStoppers >= 1.7;
  if (highBid === 6) return myStoppers >= 2.25;
  if (highBid === 5) return myStoppers >= 2.85;
  return myStoppers >= 3.4;
}

/**
 * Decide whether AI calls Full Sweep (±16) when sitting at 6-0 with 2 tricks left.
 */
export function chooseAiFullSweep(params: {
  hand: Card[];
  trumpSuit: TrumpChoice | null;
  playedCards: Card[];
}): boolean {
  const { hand, trumpSuit, playedCards } = params;
  const hasTrump = trumpSuit !== null && trumpSuit !== 'notrump';
  const hasJoker = hand.some((c) => c.isJoker);
  const trumps = hasTrump ? hand.filter((c) => !c.isJoker && c.suit === trumpSuit) : [];
  const aces = hand.filter((c) => !c.isJoker && c.rank === 'A');

  // If holding Joker + an Ace or high trump, very strong shot at 8/8!
  if (hasJoker && (aces.length >= 1 || trumps.some((c) => c.value >= 12))) {
    return true;
  }

  // If holding 2 trumps including Ace/King, or both highest remaining cards
  if (trumps.length === 2 && trumps.some((c) => c.value >= 13)) {
    return true;
  }

  // Check if Joker already played and we hold Ace of trump + another Ace
  const jokerSpent = playedCards.some((c) => c.isJoker);
  if (jokerSpent && aces.length === 2) {
    return true;
  }

  return false;
}

export function chooseAiCard(params: {
  seatIndex: number;
  hand: Card[];
  currentTrick: TrickEntry[];
  trumpSuit: TrumpChoice | null;
  playedCards: Card[];
  settings: GameSettings;
  trickNumber: number;
}): Card {
  const { seatIndex, hand, currentTrick, trumpSuit, playedCards, settings, trickNumber } = params;
  const legal = getLegalCards(hand, currentTrick, settings, trickNumber, trumpSuit);
  if (legal.length === 1) return legal[0];

  const myTeam = getTeamForSeat(seatIndex);
  const hasTrump = trumpSuit !== null && trumpSuit !== 'notrump';
  const remainingAfterMe = 5 - currentTrick.length;

  const isTrumpCard = (c: Card) => !c.isJoker && hasTrump && c.suit === trumpSuit;
  const jokerSpent = playedCards.some((c) => c.isJoker);
  const iHoldJoker = hand.some((c) => c.isJoker);
  const trumpAceSpent =
    hasTrump && playedCards.some((c) => !c.isJoker && c.suit === trumpSuit && c.rank === 'A');
  const iHoldTrumpAce =
    hasTrump && hand.some((c) => !c.isJoker && c.suit === trumpSuit && c.rank === 'A');
  const enemyMightHoldTrumpAce = hasTrump && !trumpAceSpent && !iHoldTrumpAce;
  const enemyMightHoldJoker = !jokerSpent && !iHoldJoker && trickNumber >= 2 && trickNumber <= 7;

  // Smart discard helper: prefer throwing low junk from short non-trump suits (creates voids to cut!),
  // while protecting Aces, backed Kings, trumps, and the Joker.
  const suitCounts = new Map<string, number>();
  for (const c of hand) {
    if (!c.isJoker) suitCounts.set(c.suit, (suitCounts.get(c.suit) ?? 0) + 1);
  }
  const sortByCheap = (cards: Card[]) =>
    [...cards].sort((a, b) => {
      const score = (c: Card) => {
        if (c.isJoker) return 1000;
        if (isTrumpCard(c)) return 200 + c.value;
        // Protect Aces and backed Kings from careless discard
        if (c.rank === 'A') return 120;
        if (c.rank === 'K' && (suitCounts.get(c.suit) ?? 0) >= 2) return 90;
        // Slight bonus for shedding from shorter suits to create a cutting void
        const lenPenalty = (suitCounts.get(c.suit) ?? 3) * 1.5;
        return c.value + lenPenalty;
      };
      return score(a) - score(b);
    });

  // --- CASE 1: LEADING THE TRICK ---
  if (currentTrick.length === 0) {
    // Pro Loris move: On Trick 1, Joker is LOCKED — leading Trump Ace is 100% immune to Joker!
    if (trickNumber === 1 && hasTrump && iHoldTrumpAce) {
      const trumpAce = legal.find((c) => isTrumpCard(c) && c.rank === 'A');
      if (trumpAce) return trumpAce;
    }

    // Lead side-suit Aces early to cash safe tricks before opponents go void
    const sideAces = legal.filter((c) => !c.isJoker && !isTrumpCard(c) && c.rank === 'A');
    if (sideAces.length > 0) return sideAces[0];

    if (hasTrump) {
      const trumps = legal.filter((c) => isTrumpCard(c));
      const trumpAce = trumps.find((c) => c.rank === 'A');
      // Lead Trump Ace if Joker is already spent/in our hand, or we have backup trumps on Trick 7+
      if (trumpAce && (!enemyMightHoldJoker || trickNumber >= 7) && trumps.length >= 2) {
        return trumpAce;
      }
      // If we hold Trump Ace + small trump while enemy might hold Joker, lead small trump to bait the Joker!
      if (trumpAce && enemyMightHoldJoker && trumps.length >= 2) {
        const lowTrump = trumps.filter((c) => c.rank !== 'A').sort((a, b) => a.value - b.value)[0];
        if (lowTrump) return lowTrump;
      }
    }

    // Only lead Joker late (Trick 6-7) or if Trump Ace is already gone
    const joker = legal.find((c) => c.isJoker);
    if (joker && (trickNumber >= 6 || (!enemyMightHoldTrumpAce && trickNumber >= 4))) {
      return joker;
    }

    const nonTrumpNonJoker = legal.filter((c) => !c.isJoker && !isTrumpCard(c));
    if (nonTrumpNonJoker.length > 0) {
      const acePlayed = (suit: Suit | 'joker') =>
        playedCards.some((pc) => !pc.isJoker && pc.suit === suit && pc.rank === 'A');
      const bossKing = nonTrumpNonJoker.find((c) => c.rank === 'K' && acePlayed(c.suit));
      if (bossKing) return bossKing;
      return sortByCheap(nonTrumpNonJoker)[0];
    }

    return sortByCheap(legal)[0];
  }

  // --- CASE 2: FOLLOWING / PLAYING IN TRICK ---
  const leadCard = currentTrick[0].card;
  const ledSuit: Suit | null = leadCard.isJoker ? null : (leadCard.suit as Suit);
  const currentWinner = getTrickWinner(currentTrick, trumpSuit)!;
  const teammateWinning = getTeamForSeat(currentWinner.seatIndex) === myTeam;
  const legalJoker = legal.find((c) => c.isJoker);

  // If Joker was already played in this trick, nobody can beat it — dump cheapest card
  if (currentWinner.card.isJoker) {
    return sortByCheap(legal)[0];
  }

  // 🎯 PRO TACTIC: Hunt & Kill the Enemy Trump Ace (or Boss Trump King) with our Joker!
  if (!teammateWinning && legalJoker) {
    const enemyPlayedTrumpAce = isTrumpCard(currentWinner.card) && currentWinner.card.rank === 'A';
    const enemyPlayedBossTrumpKing =
      isTrumpCard(currentWinner.card) && currentWinner.card.rank === 'K' && trumpAceSpent;
    if (enemyPlayedTrumpAce || enemyPlayedBossTrumpKing) {
      return legalJoker;
    }
  }

  if (teammateWinning) {
    const isSafeWin =
      remainingAfterMe === 0 ||
      currentWinner.card.rank === 'A' ||
      (isTrumpCard(currentWinner.card) && currentWinner.card.value >= 12);
    if (isSafeWin) return sortByCheap(legal)[0];

    const strongFollowers = legal.filter(
      (c) =>
        !c.isJoker &&
        c.suit === ledSuit &&
        c.value >= 13 &&
        cardBeats(c, currentWinner.card, ledSuit, trumpSuit)
    );
    if (strongFollowers.length > 0 && remainingAfterMe >= 2) {
      return sortByCheap(strongFollowers)[0];
    }
    return sortByCheap(legal)[0];
  }

  // Opponent is currently winning -> try to win!
  const winningCards = legal.filter((c) =>
    cardBeats(c, currentWinner.card, ledSuit, trumpSuit)
  );
  if (winningCards.length === 0) return sortByCheap(legal)[0];

  const nonJokerWinners = winningCards.filter((c) => !c.isJoker);
  const jokerCard = winningCards.find((c) => c.isJoker);

  if (nonJokerWinners.length > 0) {
    const suitWinners = nonJokerWinners.filter((c) => c.suit === ledSuit);
    if (suitWinners.length > 0) {
      const sorted = suitWinners.sort((a, b) => a.value - b.value);
      // If we are last to play, win with cheapest card; otherwise play high (but don't expose Trump Ace to Joker mid-trick unnecessarily)
      if (remainingAfterMe === 0) return sorted[0];
      if (enemyMightHoldJoker && sorted.length >= 2 && isTrumpCard(sorted[sorted.length - 1]) && sorted[sorted.length - 1].rank === 'A') {
        return sorted[sorted.length - 2];
      }
      return sorted[sorted.length - 1];
    }
    // Cut with lowest winning trump
    return nonJokerWinners.sort((a, b) => a.value - b.value)[0];
  }

  // Only Joker can win this trick:
  if (jokerCard) {
    // Trick 6-7: use Joker before Trick 8 lock!
    if (trickNumber >= 6) return jokerCard;

    // If enemy Trump Ace is still out there (Tricks 2-5), hold the Joker in ambush unless enemy played a big trump or Ace late!
    if (enemyMightHoldTrumpAce) {
      const enemyPlayedHighTrump = isTrumpCard(currentWinner.card) && currentWinner.card.value >= 12;
      if (enemyPlayedHighTrump && trickNumber >= 4) return jokerCard;
      return sortByCheap(legal.filter((c) => !c.isJoker))[0] ?? jokerCard;
    }

    // Trump Ace is already gone (or ours): use Joker to beat enemy Aces, trumps, or when last/near-last
    const enemyPlayedBig =
      currentWinner.card.value >= 13 || isTrumpCard(currentWinner.card);
    if (remainingAfterMe <= 1 || enemyPlayedBig || trickNumber >= 5) {
      return jokerCard;
    }
  }

  return sortByCheap(legal)[0];
}
