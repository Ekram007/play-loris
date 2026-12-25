export type Suit = 'spades' | 'hearts' | 'diamonds' | 'clubs';
export type TrumpChoice = Suit | 'notrump';
export type Team = 'A' | 'B';

export interface Card {
  id: string;
  suit: Suit | 'joker';
  rank: string;
  value: number;
  isJoker: boolean;
}

export interface GameSettings {
  targetScore: number; // 16 | 32 | 50
  winMode: 'diff' | 'reach'; // 'diff' = lead by targetScore (default), 'reach' = first to targetScore
  failScoring: 'penalty' | 'opponent'; // 'penalty' = caller -bid (default), 'opponent' = defenders +bid
  jokerPlayRule: 'anytime' | 'void_or_lead';
  direction: 'ccw' | 'cw';
  aiSpeed: 'fast' | 'normal' | 'relaxed';
}

export interface SpeechBubble {
  text: string;
  isJoker?: boolean;
  ts: number;
}

export interface SeatPublic {
  seatIndex: number;
  team: Team;
  name: string;
  avatar: string;
  isBot: boolean;
  playerId: string | null;
  connected: boolean;
  botTakeover: boolean;
  cardCount: number;
  speech: SpeechBubble | null;
}

export interface TrickEntry {
  seatIndex: number;
  card: Card;
}

export interface RoundResult {
  callingTeam: Team;
  defendingTeam: Team;
  callingTricks: number;
  defendingTricks: number;
  madeBid: boolean;
  fullSweepCalled: boolean;
  doubled: boolean;
  cleanSweep: boolean;
  endedEarly: boolean;
  deltaA: number;
  deltaB: number;
  summary: string;
  matchWinner: Team | null;
}

export interface ChatMessage {
  id: string;
  senderName: string;
  senderAvatar: string;
  senderTeam: Team;
  text: string;
  ts: number;
}

export type GamePhase =
  | 'lobby'
  | 'penalty_deal'
  | 'bidding'
  | 'trump'
  | 'partner_trump'
  | 'double_call'
  | 'playing'
  | 'full_call'
  | 'trick_pause'
  | 'round_over'
  | 'match_over';

export interface PartnerTrumpPublic {
  stage: 'offer' | 'shuffle' | 'pick' | 'reveal';
  callerSeat: number;
  eligiblePartners: number[];
  partnerSeat: number | null;
  shufflerSeat: number | null;
  pickedIndex: number | null;
  revealedCard: Card | null;
  valid: boolean | null;
  reason: string | null;
  nextDealerSeat?: number | null;
}

export interface PublicRoomState {
  roomCode: string;
  phase: GamePhase;
  hostPlayerId: string | null;
  mySeat: number | null;
  myHand: Card[];
  legalCardIds: string[];

  settings: GameSettings;
  seats: SeatPublic[];

  roundNumber: number;
  dealerSeat: number;
  scoreA: number;
  scoreB: number;
  tricksA: number;
  tricksB: number;
  trickNumber: number;

  // Bidding ("ek dake")
  bidOrder: number[];
  bidCursor: number;
  bidsMade: Record<number, 'pass' | number>;
  highBid: number | null;
  highBidderSeat: number | null;

  // Active play
  trumpSuit: TrumpChoice | null;
  partnerTrump: PartnerTrumpPublic | null;
  doubleOrder: number[];
  doubleCursor: number;
  doubleVotes: Record<number, 'pass' | 'double'>;
  doubled: boolean;
  doubledBySeat: number | null;
  fullSweepCalled: boolean;
  currentTurn: number;
  currentTrick: TrickEntry[];
  currentTrickWinnerSeat: number | null;
  lastTrick: TrickEntry[] | null;
  lastTrickWinnerSeat: number | null;
  jokerPlayedBySeat: number | null;

  banner: string | null;
  roundResult: RoundResult | null;
  chat: ChatMessage[];
}

export type ClientMessage =
  | { type: 'join'; playerId: string; name: string; avatar: string; create?: boolean }
  | { type: 'leave_room' }
  | { type: 'kick_player'; seatIndex: number }
  | { type: 'switch_seat'; targetSeat: number }
  | { type: 'update_settings'; settings: Partial<GameSettings> }
  | { type: 'start_game' }
  | { type: 'execute_penalty_deal' }
  | { type: 'bid'; choice: 'pass' | number }
  | { type: 'select_trump'; suit: TrumpChoice }
  | { type: 'start_partner_trump' }
  | { type: 'offer_partner_hand'; deferToOther?: boolean }
  | { type: 'pick_partner_card'; index: number }
  | { type: 'confirm_partner_redeal' }
  | { type: 'double_decision'; double: boolean }
  | { type: 'full_sweep_decision'; callFull: boolean }
  | { type: 'play_card'; cardId: string }
  | { type: 'next_round' }
  | { type: 'new_match' }
  | { type: 'return_lobby' }
  | { type: 'toggle_bot_takeover'; seatIndex: number }
  | { type: 'chat'; text: string };

export type ServerMessage =
  | { type: 'state'; state: PublicRoomState }
  | { type: 'error'; message: string }
  | {
      type: 'sfx';
      kind:
        | 'card'
        | 'shuffle'
        | 'joker'
        | 'bid'
        | 'pass'
        | 'trick_win_a'
        | 'trick_win_b'
        | 'fanfare_a'
        | 'fanfare_b'
        | 'chat';
    };
