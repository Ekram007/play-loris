// Cloudflare Durable Object: Authoritative 6-Player Loris Room Server
// Uses SQLite-backed Durable Objects (100% Free Tier compatible) + WebSocket Hibernation API
import { DurableObject } from 'cloudflare:workers';
import {
  BOT_PROFILES,
  DEFAULT_SETTINGS,
  SUIT_META,
  createDeck,
  getBiddingOrder,
  getLegalCards,
  getNextDealerSeat,
  getTeamForSeat,
  getTrickWinner,
  nextSeat,
  scoreRound,
  shuffle,
  sortHand,
  validatePartnerTrumpDraw,
} from '../shared/engine';
import {
  chooseAiBid,
  chooseAiCard,
  chooseAiDouble,
  chooseAiFullSweep,
  chooseAiPartnerOffer,
  chooseAiTrump,
} from '../shared/ai';
import type {
  Card,
  ChatMessage,
  ClientMessage,
  GamePhase,
  GameSettings,
  PartnerTrumpPublic,
  PublicRoomState,
  RoundResult,
  SeatPublic,
  ServerMessage,
  SpeechBubble,
  TrickEntry,
  TrumpChoice,
} from '../shared/types';

interface SeatInternal {
  seatIndex: number;
  name: string;
  avatar: string;
  isBot: boolean;
  playerId: string | null;
  connected: boolean;
  disconnectedAt?: number | null;
  botTakeover: boolean;
  speech: SpeechBubble | null;
}

interface PendingAction {
  kind:
    | 'ai_penalty_deal'
    | 'ai_bid'
    | 'ai_trump'
    | 'ai_partner_offer'
    | 'partner_shuffle_done'
    | 'ai_partner_pick'
    | 'resolve_partner_trump'
    | 'ai_double'
    | 'ai_full_call'
    | 'ai_play'
    | 'clear_trick';
  expectedVersion: number;
  plannedBid?: 'pass' | number;
  plannedDouble?: boolean;
}

interface RoomInternalState {
  roomCode: string;
  created?: boolean;
  version: number;
  phase: GamePhase;
  hostPlayerId: string | null;
  settings: GameSettings;
  seats: SeatInternal[];

  roundNumber: number;
  dealerSeat: number;
  scoreA: number;
  scoreB: number;
  tricksA: number;
  tricksB: number;
  trickNumber: number;

  hands: Card[][];
  playedCards: Card[];

  bidOrder: number[];
  bidCursor: number;
  bidsMade: Record<number, 'pass' | number>;
  highBid: number | null;
  highBidderSeat: number | null;

  trumpSuit: TrumpChoice | null;
  partnerTrump: PartnerTrumpPublic | null;
  partnerTrumpDeck: Card[];
  doubleOrder: number[];
  doubleCursor: number;
  doubleVotes: Record<number, 'pass' | 'double'>;
  doubled: boolean;
  doubledBySeat: number | null;
  fullSweepCalled: boolean;
  currentTurn: number;
  currentTrick: TrickEntry[];
  lastTrick: TrickEntry[] | null;
  lastTrickWinnerSeat: number | null;
  jokerPlayedBySeat: number | null;

  banner: string | null;
  roundResult: RoundResult | null;
  chat: ChatMessage[];
  pendingAction: PendingAction | null;
}

interface WsAttachment {
  playerId: string | null;
  seatIndex: number | null;
}

function makeDefaultSeats(): SeatInternal[] {
  return BOT_PROFILES.map((bot, idx) => ({
    seatIndex: idx,
    name: bot.name,
    avatar: bot.avatar,
    isBot: true,
    playerId: null,
    connected: true,
    botTakeover: false,
    speech: null,
  }));
}

function createInitialRoom(roomCode: string): RoomInternalState {
  return {
    roomCode,
    created: false,
    version: 1,
    phase: 'lobby',
    hostPlayerId: null,
    settings: { ...DEFAULT_SETTINGS },
    seats: makeDefaultSeats(),

    roundNumber: 1,
    dealerSeat: 0,
    scoreA: 0,
    scoreB: 0,
    tricksA: 0,
    tricksB: 0,
    trickNumber: 1,

    hands: [[], [], [], [], [], []],
    playedCards: [],

    bidOrder: [],
    bidCursor: 0,
    bidsMade: {},
    highBid: null,
    highBidderSeat: null,

    trumpSuit: null,
    partnerTrump: null,
    partnerTrumpDeck: [],
    doubleOrder: [],
    doubleCursor: 0,
    doubleVotes: {},
    doubled: false,
    doubledBySeat: null,
    fullSweepCalled: false,
    currentTurn: 0,
    currentTrick: [],
    lastTrick: null,
    lastTrickWinnerSeat: null,
    jokerPlayedBySeat: null,

    banner: null,
    roundResult: null,
    chat: [],
    pendingAction: null,
  };
}

export class LorisRoom extends DurableObject {
  private room: RoomInternalState | null = null;

  private async loadRoom(roomCodeFallback = 'LORIS'): Promise<RoomInternalState> {
    if (this.room) return this.room;
    const saved = await this.ctx.storage.get<RoomInternalState>('room');
    if (saved) {
      if (!saved.settings.winMode) {
        saved.settings = {
          ...DEFAULT_SETTINGS,
          ...saved.settings,
          winMode: 'diff',
          failScoring: 'penalty',
        };
      }
      if (saved.scoreA + saved.scoreB !== 0) {
        const net = Math.round((saved.scoreA - saved.scoreB) / 2);
        saved.scoreA = net;
        saved.scoreB = -net;
      }
      if (!saved.doubleOrder) saved.doubleOrder = [];
      if (saved.doubleCursor === undefined) saved.doubleCursor = 0;
      if (!saved.doubleVotes) saved.doubleVotes = {};
      if (saved.doubled === undefined) saved.doubled = false;
      if (saved.doubledBySeat === undefined) saved.doubledBySeat = null;
      if (saved.partnerTrump === undefined) saved.partnerTrump = null;
      if (!saved.partnerTrumpDeck) saved.partnerTrumpDeck = [];
      // Upgrade any legacy emoji bot seats to the new illustrated card-club personas
      for (const seat of saved.seats) {
        if (seat.isBot) {
          const prof = BOT_PROFILES[seat.seatIndex];
          seat.name = prof.name;
          seat.avatar = prof.avatar;
        }
      }
      this.room = saved;
      this.syncConnectionFlags();
      return this.room;
    }
    this.room = createInitialRoom(roomCodeFallback);
    await this.saveRoom();
    return this.room;
  }

  private async saveRoom(): Promise<void> {
    if (!this.room) return;
    await this.ctx.storage.put('room', this.room);
  }

  private syncConnectionFlags(): void {
    if (!this.room) return;
    const connectedIds = new Set<string>();
    for (const ws of this.ctx.getWebSockets()) {
      const att = ws.deserializeAttachment() as WsAttachment | null;
      if (att?.playerId) connectedIds.add(att.playerId);
    }
    for (const seat of this.room.seats) {
      if (!seat.isBot && seat.playerId) {
        seat.connected = connectedIds.has(seat.playerId);
      }
    }
  }

  private getAiDelay(multiplier = 1): number {
    const speed = this.room?.settings.aiSpeed ?? 'normal';
    const base = speed === 'fast' ? 220 : speed === 'relaxed' ? 620 : 360;
    return Math.round(base * multiplier);
  }

  private setPendingAction(
    kind: PendingAction['kind'],
    plannedBid?: 'pass' | number,
    plannedDouble?: boolean
  ): void {
    if (!this.room) return;
    this.room.version++;
    this.room.pendingAction = {
      kind,
      expectedVersion: this.room.version,
      plannedBid,
      plannedDouble,
    };
  }

  /** Broadcast FIRST (0ms perceived latency), then persist ONCE and schedule alarm if needed. */
  private async flushState(alarmDelayMs: number | null = null): Promise<void> {
    this.broadcastState();
    await this.saveRoom();
    if (alarmDelayMs !== null) {
      await this.ctx.storage.setAlarm(Date.now() + Math.max(40, Math.round(alarmDelayMs)));
    }
  }

  private resetSeatToBot(seat: SeatInternal): void {
    const bot = BOT_PROFILES[seat.seatIndex];
    seat.name = bot.name;
    seat.avatar = bot.avatar;
    seat.isBot = true;
    seat.playerId = null;
    seat.connected = true;
    seat.disconnectedAt = null;
    seat.botTakeover = false;
  }

  private pruneStaleLobbySeats(room: RoomInternalState, maxIdleMs = 120_000): boolean {
    if (room.phase !== 'lobby') return false;
    const now = Date.now();
    let changed = false;
    for (const seat of room.seats) {
      if (
        !seat.isBot &&
        !seat.connected &&
        seat.disconnectedAt &&
        now - seat.disconnectedAt > maxIdleMs
      ) {
        const wasHost = seat.playerId === room.hostPlayerId;
        this.resetSeatToBot(seat);
        changed = true;
        if (wasHost) {
          const nextHost =
            room.seats.find((s) => !s.isBot && s.connected && s.playerId) ??
            room.seats.find((s) => !s.isBot && s.playerId);
          room.hostPlayerId = nextHost?.playerId ?? null;
        }
      }
    }
    if (changed && !room.seats.some((s) => !s.isBot)) {
      room.created = false;
      room.hostPlayerId = null;
    }
    return changed;
  }

  private isSeatControlledByAi(seat: SeatInternal): boolean {
    return seat.isBot || seat.botTakeover;
  }

  private setSpeech(seatIndex: number, text: string, isJoker = false): void {
    if (!this.room) return;
    this.room.seats[seatIndex].speech = { text, isJoker, ts: Date.now() };
  }

  private clearExpiredSpeeches(): void {
    if (!this.room) return;
    const now = Date.now();
    for (const seat of this.room.seats) {
      if (seat.speech && now - seat.speech.ts > 4200) {
        seat.speech = null;
      }
    }
  }

  // ---------- HTTP / WebSocket Upgrade ----------
  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const roomCode = (request.headers.get('x-room-code') || url.searchParams.get('code') || 'LORIS')
      .toUpperCase()
      .slice(0, 8);

    const room = await this.loadRoom(roomCode);
    if (this.pruneStaleLobbySeats(room)) {
      await this.saveRoom();
    }
    if (room.roomCode !== roomCode && room.phase === 'lobby' && !room.hostPlayerId) {
      room.roomCode = roomCode;
      await this.saveRoom();
    }

    if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
      const playerIdParam = url.searchParams.get('playerId')?.trim() || '';
      const activeHumans = room.seats.filter((s) => !s.isBot);
      const isReturningPlayer =
        Boolean(playerIdParam) && activeHumans.some((s) => s.playerId === playerIdParam);
      const hostSeat = activeHumans.find((s) => s.playerId === room.hostPlayerId);
      const exists =
        Boolean(room.created) || activeHumans.length > 0 || room.phase !== 'lobby';
      const canJoin =
        exists &&
        (isReturningPlayer || (room.phase === 'lobby' && activeHumans.length < 6));
      return Response.json({
        exists,
        roomCode: room.roomCode,
        phase: room.phase,
        humans: activeHumans.length,
        maxHumans: 6,
        hostName: hostSeat?.name ?? null,
        isReturningPlayer,
        canJoin,
      });
    }

    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);

    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ playerId: null, seatIndex: null } satisfies WsAttachment);

    return new Response(null, { status: 101, webSocket: client });
  }

  // ---------- WebSocket Lifecycle ----------
  async webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer): Promise<void> {
    const room = await this.loadRoom();
    if (typeof raw !== 'string') return;

    let msg: ClientMessage;
    try {
      msg = JSON.parse(raw) as ClientMessage;
    } catch {
      this.sendTo(ws, { type: 'error', message: 'Invalid JSON message' });
      return;
    }

    this.clearExpiredSpeeches();
    const att = (ws.deserializeAttachment() as WsAttachment | null) ?? {
      playerId: null,
      seatIndex: null,
    };

    try {
      switch (msg.type) {
        case 'join':
          await this.handleJoin(ws, room, msg);
          break;
        case 'leave_room':
          await this.handleLeaveRoom(ws, room, att);
          break;
        case 'kick_player':
          await this.handleKickPlayer(ws, room, att, msg.seatIndex);
          break;
        case 'switch_seat':
          await this.handleSwitchSeat(ws, room, att, msg.targetSeat);
          break;
        case 'update_settings':
          await this.handleUpdateSettings(ws, room, att, msg.settings);
          break;
        case 'start_game':
          await this.handleStartGame(ws, room, att);
          break;
        case 'execute_penalty_deal':
          await this.handleExecutePenaltyDeal(ws, room, att);
          break;
        case 'bid':
          await this.handleBid(ws, room, att, msg.choice);
          break;
        case 'select_trump':
          await this.handleSelectTrump(ws, room, att, msg.suit);
          break;
        case 'start_partner_trump':
          await this.handleStartPartnerTrump(ws, room, att);
          break;
        case 'offer_partner_hand':
          await this.handleOfferPartnerHand(ws, room, att, Boolean(msg.deferToOther));
          break;
        case 'pick_partner_card':
          await this.handlePickPartnerCard(ws, room, att, msg.index);
          break;
        case 'confirm_partner_redeal':
          await this.handleConfirmPartnerRedeal(ws, room, att);
          break;
        case 'double_decision':
          await this.handleDoubleDecision(ws, room, att, msg.double);
          break;
        case 'full_sweep_decision':
          await this.handleFullSweepDecision(ws, room, att, msg.callFull);
          break;
        case 'play_card':
          await this.handlePlayCard(ws, room, att, msg.cardId);
          break;
        case 'next_round':
          await this.handleNextRound(ws, room, att);
          break;
        case 'new_match':
          await this.handleNewMatch(ws, room, att);
          break;
        case 'return_lobby':
          await this.handleReturnLobby(ws, room, att);
          break;
        case 'toggle_bot_takeover':
          await this.handleToggleBotTakeover(ws, room, att, msg.seatIndex);
          break;
        case 'chat':
          await this.handleChat(ws, room, att, msg.text);
          break;
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Action failed';
      this.sendTo(ws, { type: 'error', message });
    }
  }

  async webSocketClose(ws: WebSocket): Promise<void> {
    await this.handleDisconnect(ws);
  }

  async webSocketError(ws: WebSocket): Promise<void> {
    await this.handleDisconnect(ws);
  }

  private async handleDisconnect(ws: WebSocket): Promise<void> {
    const room = await this.loadRoom();
    const att = ws.deserializeAttachment() as WsAttachment | null;
    if (!att?.playerId) return;

    // Check if another active socket still belongs to this playerId
    const stillConnected = this.ctx.getWebSockets().some((other) => {
      if (other === ws) return false;
      const oAtt = other.deserializeAttachment() as WsAttachment | null;
      return oAtt?.playerId === att.playerId;
    });

    if (!stillConnected) {
      const seat = room.seats.find((s) => s.playerId === att.playerId);
      if (seat) {
        // Keep seat + host reserved during mobile tab switches (e.g. sharing code on WhatsApp)!
        seat.connected = false;
        seat.disconnectedAt = Date.now();
        await this.flushState();
      }
    }
  }

  private async handleLeaveRoom(
    ws: WebSocket,
    room: RoomInternalState,
    att: WsAttachment
  ): Promise<void> {
    if (!att.playerId) return;
    const seat = room.seats.find((s) => s.playerId === att.playerId);
    if (!seat) return;

    if (room.phase === 'lobby') {
      const wasHost = room.hostPlayerId === att.playerId;
      this.resetSeatToBot(seat);
      if (wasHost) {
        const nextHost =
          room.seats.find((s) => !s.isBot && s.connected && s.playerId) ??
          room.seats.find((s) => !s.isBot && s.playerId);
        room.hostPlayerId = nextHost?.playerId ?? null;
      }
      if (!room.seats.some((s) => !s.isBot)) {
        room.created = false;
        room.hostPlayerId = null;
      }
      ws.serializeAttachment({ playerId: null, seatIndex: null } satisfies WsAttachment);
      await this.flushState();
      return;
    }

    // Leaving mid-match: hand seat over to AI immediately so other players aren't blocked
    seat.connected = false;
    seat.disconnectedAt = Date.now();
    seat.botTakeover = true;
    ws.serializeAttachment({ playerId: null, seatIndex: null } satisfies WsAttachment);
    const alarmMs = this.prepareNextAiAction(room);
    await this.flushState(alarmMs);
  }

  private async handleKickPlayer(
    ws: WebSocket,
    room: RoomInternalState,
    att: WsAttachment,
    seatIndex: number
  ): Promise<void> {
    if (room.phase !== 'lobby') return;
    if (att.playerId !== room.hostPlayerId) {
      this.sendTo(ws, { type: 'error', message: 'Only the host can remove players.' });
      return;
    }
    const target = room.seats[seatIndex];
    if (!target || target.isBot || target.playerId === room.hostPlayerId) return;
    const kickedId = target.playerId;
    this.resetSeatToBot(target);

    for (const sock of this.ctx.getWebSockets()) {
      const sAtt = sock.deserializeAttachment() as WsAttachment | null;
      if (sAtt?.playerId === kickedId) {
        this.sendTo(sock, { type: 'error', message: 'Removed from table by host.' });
        sock.serializeAttachment({ playerId: null, seatIndex: null } satisfies WsAttachment);
        try {
          sock.close(4001, 'Kicked by host');
        } catch {
          // ignore
        }
      }
    }
    await this.flushState();
  }

  // ---------- Handlers ----------
  private async handleJoin(
    ws: WebSocket,
    room: RoomInternalState,
    msg: Extract<ClientMessage, { type: 'join' }>
  ): Promise<void> {
    const playerId = msg.playerId.trim().slice(0, 48);
    const name = (msg.name.trim() || 'Player').slice(0, 18);
    const avatar = (msg.avatar || 'ace').slice(0, 16);

    if (!playerId) {
      this.sendTo(ws, { type: 'error', message: 'Missing playerId' });
      return;
    }

    this.pruneStaleLobbySeats(room);

    // 1. Check if already seated (reconnect / return from WhatsApp)
    let seat = room.seats.find((s) => !s.isBot && s.playerId === playerId);
    if (seat) {
      seat.name = name;
      seat.avatar = avatar;
      seat.connected = true;
      seat.disconnectedAt = null;
      seat.botTakeover = false;
      room.created = true;
    } else {
      const hasExistingHumans = room.seats.some((s) => !s.isBot);
      const roomExists = Boolean(room.created) || hasExistingHumans || room.phase !== 'lobby';

      if (!roomExists && !msg.create) {
        this.sendTo(ws, {
          type: 'error',
          message: `Room ${room.roomCode} not found. Check the code or create a new table.`,
        });
        return;
      }

      if (room.phase !== 'lobby') {
        this.sendTo(ws, {
          type: 'error',
          message: 'Match already in progress. Ask the host to return to the lobby.',
        });
        return;
      }

      // 2. Assign first open bot seat (0=A, 1=B, 2=A, 3=B, 4=A, 5=B)
      seat = room.seats.find((s) => s.isBot);
      if (!seat) {
        // Reclaim a disconnected lobby seat older than 20s if table is otherwise full
        const stale = room.seats.find(
          (s) => !s.isBot && !s.connected && s.disconnectedAt && Date.now() - s.disconnectedAt > 20_000
        );
        if (stale) {
          this.resetSeatToBot(stale);
          seat = stale;
        }
      }

      if (!seat) {
        this.sendTo(ws, { type: 'error', message: 'This table is full (6/6 players).' });
        return;
      }

      seat.name = name;
      seat.avatar = avatar;
      seat.isBot = false;
      seat.playerId = playerId;
      seat.connected = true;
      seat.disconnectedAt = null;
      seat.botTakeover = false;
      room.created = true;
    }

    // Assign host if none or previous host gone
    const hostExists =
      room.hostPlayerId !== null &&
      room.seats.some((s) => !s.isBot && s.playerId === room.hostPlayerId);
    if (!hostExists && seat) {
      room.hostPlayerId = playerId;
    }

    ws.serializeAttachment({
      playerId,
      seatIndex: seat ? seat.seatIndex : null,
    } satisfies WsAttachment);

    await this.flushState();
  }

  private async handleSwitchSeat(
    ws: WebSocket,
    room: RoomInternalState,
    att: WsAttachment,
    targetSeat: number
  ): Promise<void> {
    if (room.phase !== 'lobby') {
      this.sendTo(ws, { type: 'error', message: 'Seats can only be switched in the lobby.' });
      return;
    }
    if (!att.playerId || targetSeat < 0 || targetSeat > 5) return;

    const target = room.seats[targetSeat];
    if (!target.isBot) {
      this.sendTo(ws, { type: 'error', message: 'That seat is already taken.' });
      return;
    }

    const prev = room.seats.find((s) => s.playerId === att.playerId);
    const name = prev?.name ?? 'Player';
    const avatar = prev?.avatar ?? 'ace';

    if (prev) {
      const bot = BOT_PROFILES[prev.seatIndex];
      prev.name = bot.name;
      prev.avatar = bot.avatar;
      prev.isBot = true;
      prev.playerId = null;
      prev.connected = true;
      prev.botTakeover = false;
    }

    target.name = name;
    target.avatar = avatar;
    target.isBot = false;
    target.playerId = att.playerId;
    target.connected = true;
    target.botTakeover = false;

    // Update attachment for all sockets of this player
    for (const sock of this.ctx.getWebSockets()) {
      const sAtt = sock.deserializeAttachment() as WsAttachment | null;
      if (sAtt?.playerId === att.playerId) {
        sock.serializeAttachment({ playerId: att.playerId, seatIndex: targetSeat } satisfies WsAttachment);
      }
    }

    await this.saveRoom();
    this.broadcastState();
  }

  private async handleUpdateSettings(
    ws: WebSocket,
    room: RoomInternalState,
    att: WsAttachment,
    partial: Partial<GameSettings>
  ): Promise<void> {
    if (att.playerId !== room.hostPlayerId) {
      this.sendTo(ws, { type: 'error', message: 'Only the host can update settings.' });
      return;
    }
    room.settings = {
      ...room.settings,
      ...partial,
    };
    await this.saveRoom();
    this.broadcastState();
  }

  private async handleStartGame(
    ws: WebSocket,
    room: RoomInternalState,
    att: WsAttachment
  ): Promise<void> {
    if (att.playerId !== room.hostPlayerId) {
      this.sendTo(ws, { type: 'error', message: 'Only the host can start the match.' });
      return;
    }
    // Revert any disconnected lobby guests back to AI bots so the match never stalls
    for (const s of room.seats) {
      if (!s.isBot && !s.connected && s.playerId !== room.hostPlayerId) {
        this.resetSeatToBot(s);
      }
    }
    room.roundNumber = 1;
    room.scoreA = 0;
    room.scoreB = 0;
    // Start dealing from the seat immediately to the right of the host (Seat 1 if host is Seat 0),
    // rotating serially around the table each round until returning to the host.
    const hostSeat = room.seats.find((s) => s.playerId === room.hostPlayerId)?.seatIndex ?? 0;
    room.dealerSeat = nextSeat(hostSeat, room.settings.direction);
    await this.startRound(room);
  }

  private async handleNewMatch(
    ws: WebSocket,
    room: RoomInternalState,
    att: WsAttachment
  ): Promise<void> {
    if (att.playerId !== room.hostPlayerId) {
      this.sendTo(ws, { type: 'error', message: 'Only the host can start a new match.' });
      return;
    }
    room.roundNumber = 1;
    room.scoreA = 0;
    room.scoreB = 0;
    const hostSeat = room.seats.find((s) => s.playerId === room.hostPlayerId)?.seatIndex ?? 0;
    room.dealerSeat = nextSeat(hostSeat, room.settings.direction);
    await this.startRound(room);
  }

  private async handleReturnLobby(
    ws: WebSocket,
    room: RoomInternalState,
    att: WsAttachment
  ): Promise<void> {
    if (att.playerId !== room.hostPlayerId) {
      this.sendTo(ws, { type: 'error', message: 'Only the host can return to the lobby.' });
      return;
    }
    room.version++;
    room.pendingAction = null;
    room.phase = 'lobby';
    room.banner = null;
    room.roundResult = null;
    room.hands = [[], [], [], [], [], []];
    room.currentTrick = [];
    room.lastTrick = null;
    room.trumpSuit = null;
    room.partnerTrump = null;
    room.partnerTrumpDeck = [];
    for (const s of room.seats) {
      s.speech = null;
      s.botTakeover = false;
    }
    await this.saveRoom();
    this.broadcastState();
  }

  private async handleToggleBotTakeover(
    ws: WebSocket,
    room: RoomInternalState,
    att: WsAttachment,
    seatIndex: number
  ): Promise<void> {
    if (att.playerId !== room.hostPlayerId) {
      this.sendTo(ws, { type: 'error', message: 'Only the host can toggle AI takeover.' });
      return;
    }
    const seat = room.seats[seatIndex];
    if (!seat || seat.isBot) return;
    seat.botTakeover = !seat.botTakeover;
    const alarmMs = this.prepareNextAiAction(room);
    await this.flushState(alarmMs);
  }

  private async handleNextRound(
    ws: WebSocket,
    room: RoomInternalState,
    att: WsAttachment
  ): Promise<void> {
    if (room.phase !== 'round_over') return;
    if (att.playerId !== room.hostPlayerId) {
      this.sendTo(ws, { type: 'error', message: 'Waiting for Host to start next round.' });
      return;
    }
    room.roundNumber++;
    room.dealerSeat = getNextDealerSeat(
      room.dealerSeat,
      room.scoreA,
      room.scoreB,
      room.settings.direction
    );
    await this.startRound(room);
  }

  private async handleBid(
    ws: WebSocket,
    room: RoomInternalState,
    att: WsAttachment,
    choice: 'pass' | number
  ): Promise<void> {
    if (room.phase !== 'bidding') return;
    const expectedSeat = room.bidOrder[room.bidCursor];
    if (att.seatIndex !== expectedSeat) {
      this.sendTo(ws, { type: 'error', message: 'Not your turn to bid.' });
      return;
    }

    const isForcedDealer = room.bidCursor === 5 && room.highBid === null;
    if (choice === 'pass') {
      if (isForcedDealer) {
        this.sendTo(ws, { type: 'error', message: 'Dealer must bid 4 or higher.' });
        return;
      }
    } else {
      if (!Number.isInteger(choice) || choice < 4 || choice > 8) {
        this.sendTo(ws, { type: 'error', message: 'Bid must be between 4 and 8.' });
        return;
      }
      if (room.highBid !== null && choice <= room.highBid) {
        this.sendTo(ws, { type: 'error', message: `Bid must be higher than ${room.highBid}.` });
        return;
      }
    }

    await this.applyBid(room, expectedSeat, choice);
  }

  private async handleExecutePenaltyDeal(
    ws: WebSocket,
    room: RoomInternalState,
    att: WsAttachment
  ): Promise<void> {
    if (room.phase !== 'penalty_deal') return;
    if (att.seatIndex !== room.dealerSeat) {
      this.sendTo(ws, { type: 'error', message: 'Only the penalty dealer can deal.' });
      return;
    }
    await this.dealRoundCards(room, true);
  }

  private async handleSelectTrump(
    ws: WebSocket,
    room: RoomInternalState,
    att: WsAttachment,
    suit: TrumpChoice
  ): Promise<void> {
    if (room.phase !== 'trump') return;
    if (att.seatIndex !== room.highBidderSeat) {
      this.sendTo(ws, { type: 'error', message: 'Only the highest bidder chooses trump.' });
      return;
    }
    await this.applyTrump(room, suit);
  }

  private async handleStartPartnerTrump(
    ws: WebSocket,
    room: RoomInternalState,
    att: WsAttachment
  ): Promise<void> {
    if (room.phase !== 'trump') return;
    if (att.seatIndex !== room.highBidderSeat || att.seatIndex === null) {
      this.sendTo(ws, { type: 'error', message: 'Only the highest bidder can call 7th Card Trump.' });
      return;
    }
    const callingTeam = getTeamForSeat(att.seatIndex);
    const eligiblePartners = room.seats
      .filter((s) => s.seatIndex !== att.seatIndex && getTeamForSeat(s.seatIndex) === callingTeam)
      .map((s) => s.seatIndex);

    room.version++;
    room.pendingAction = null;
    room.phase = 'partner_trump';
    room.partnerTrump = {
      stage: 'offer',
      callerSeat: att.seatIndex,
      eligiblePartners,
      partnerSeat: null,
      shufflerSeat: null,
      pickedIndex: null,
      revealedCard: null,
      valid: null,
      reason: null,
    };
    room.partnerTrumpDeck = [];
    this.setSpeech(att.seatIndex, '7th Card Trump!', true);
    room.banner = '7th Card Trump — waiting for a teammate to offer their hand…';
    const alarmMs = this.prepareNextAiAction(room);
    await this.flushState(alarmMs);
  }

  private async handleOfferPartnerHand(
    ws: WebSocket,
    room: RoomInternalState,
    att: WsAttachment,
    deferToOther: boolean
  ): Promise<void> {
    if (room.phase !== 'partner_trump' || !room.partnerTrump || room.partnerTrump.stage !== 'offer') {
      return;
    }
    if (att.seatIndex === null || !room.partnerTrump.eligiblePartners.includes(att.seatIndex)) {
      this.sendTo(ws, { type: 'error', message: 'Only a teammate of the caller can offer their hand.' });
      return;
    }
    const chosenPartner = deferToOther
      ? (room.partnerTrump.eligiblePartners.find((s) => s !== att.seatIndex) ?? att.seatIndex)
      : att.seatIndex;
    await this.applyPartnerOffer(room, chosenPartner);
  }

  private async handlePickPartnerCard(
    ws: WebSocket,
    room: RoomInternalState,
    att: WsAttachment,
    index: number
  ): Promise<void> {
    if (room.phase !== 'partner_trump' || !room.partnerTrump || room.partnerTrump.stage !== 'pick') {
      return;
    }
    if (att.seatIndex !== room.partnerTrump.callerSeat) {
      this.sendTo(ws, { type: 'error', message: 'Only the caller picks a blind card.' });
      return;
    }
    if (!Number.isInteger(index) || index < 0 || index >= room.partnerTrumpDeck.length) {
      this.sendTo(ws, { type: 'error', message: 'Invalid card index.' });
      return;
    }
    await this.applyPartnerPick(room, index);
  }

  private async handleConfirmPartnerRedeal(
    ws: WebSocket,
    room: RoomInternalState,
    att: WsAttachment
  ): Promise<void> {
    if (
      room.phase !== 'partner_trump' ||
      !room.partnerTrump ||
      room.partnerTrump.stage !== 'reveal' ||
      room.partnerTrump.valid !== false
    ) {
      return;
    }
    const isCaller = att.seatIndex === room.partnerTrump.callerSeat;
    const isHost = att.playerId === room.hostPlayerId;
    if (!isCaller && !isHost) {
      this.sendTo(ws, { type: 'error', message: 'Waiting for the caller or host to deal next hand.' });
      return;
    }
    await this.resolvePartnerTrump(room);
  }

  private async handleDoubleDecision(
    ws: WebSocket,
    room: RoomInternalState,
    att: WsAttachment,
    doubleIt: boolean
  ): Promise<void> {
    if (room.phase !== 'double_call') return;
    const expectedSeat = room.doubleOrder[room.doubleCursor];
    if (att.seatIndex !== expectedSeat) {
      this.sendTo(ws, { type: 'error', message: 'Not your turn to double.' });
      return;
    }
    await this.applyDoubleDecision(room, expectedSeat, doubleIt);
  }

  private async handleFullSweepDecision(
    ws: WebSocket,
    room: RoomInternalState,
    att: WsAttachment,
    callFull: boolean
  ): Promise<void> {
    if (room.phase !== 'full_call') return;
    if (att.seatIndex !== room.highBidderSeat) {
      this.sendTo(ws, { type: 'error', message: 'Only the trump caller decides Full Sweep.' });
      return;
    }
    await this.applyFullSweepDecision(room, callFull);
  }

  private async handlePlayCard(
    ws: WebSocket,
    room: RoomInternalState,
    att: WsAttachment,
    cardId: string
  ): Promise<void> {
    if (room.phase !== 'playing') return;
    if (att.seatIndex !== room.currentTurn) {
      this.sendTo(ws, { type: 'error', message: 'Not your turn.' });
      return;
    }
    const hand = room.hands[att.seatIndex];
    const card = hand.find((c) => c.id === cardId);
    if (!card) {
      this.sendTo(ws, { type: 'error', message: 'Card not in hand.' });
      return;
    }
    const legal = getLegalCards(
      hand,
      room.currentTrick,
      room.settings,
      room.trickNumber,
      room.trumpSuit
    );
    if (!legal.some((c) => c.id === cardId)) {
      const leadCard = room.currentTrick[0]?.card;
      const hasTrump = room.trumpSuit !== null && room.trumpSuit !== 'notrump';
      const msg =
        card.isJoker && (room.trickNumber === 1 || room.trickNumber === 8)
          ? 'Joker cannot be played on Trick 1 or Trick 8.'
          : room.trickNumber === 7 && hand.some((c) => c.isJoker)
            ? 'You must play the Joker on Trick 7 (cannot hold it for Trick 8).'
            : leadCard?.isJoker && hasTrump && hand.some((c) => !c.isJoker && c.suit === room.trumpSuit)
              ? 'Joker led — you must play a trump card.'
              : leadCard && hasTrump && leadCard.suit === room.trumpSuit && !card.isJoker && card.suit === room.trumpSuit
                ? 'Must play a higher trump card.'
                : 'Must follow the led suit.';
      this.sendTo(ws, { type: 'error', message: msg });
      return;
    }

    await this.applyPlayCard(room, att.seatIndex, card);
  }

  private async handleChat(
    ws: WebSocket,
    room: RoomInternalState,
    att: WsAttachment,
    rawText: string
  ): Promise<void> {
    const text = rawText.trim().slice(0, 120);
    if (!text || att.seatIndex === null) return;
    const seat = room.seats[att.seatIndex];
    const chatMsg: ChatMessage = {
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      senderName: seat.name,
      senderAvatar: seat.avatar,
      senderTeam: getTeamForSeat(seat.seatIndex),
      text,
      ts: Date.now(),
    };
    room.chat = [...room.chat.slice(-29), chatMsg];
    this.setSpeech(seat.seatIndex, text.slice(0, 26), false);
    await this.saveRoom();
    this.broadcastSfx('chat');
    this.broadcastState();
  }

  // ---------- Core Round Progression ----------
  private async startRound(room: RoomInternalState): Promise<void> {
    room.version++;
    room.pendingAction = null;
    room.trumpSuit = null;
    room.partnerTrump = null;
    room.partnerTrumpDeck = [];
    room.doubleOrder = [];
    room.doubleCursor = 0;
    room.doubleVotes = {};
    room.doubled = false;
    room.doubledBySeat = null;
    room.fullSweepCalled = false;
    room.tricksA = 0;
    room.tricksB = 0;
    room.trickNumber = 1;
    room.currentTrick = [];
    room.playedCards = [];
    room.lastTrick = null;
    room.lastTrickWinnerSeat = null;
    room.jokerPlayedBySeat = null;
    room.banner = null;
    room.roundResult = null;
    room.bidOrder = getBiddingOrder(room.dealerSeat, room.settings.direction);
    room.bidCursor = 0;
    room.bidsMade = {};
    room.highBid = null;
    room.highBidderSeat = null;

    for (const s of room.seats) s.speech = null;

    const dealerTeam = getTeamForSeat(room.dealerSeat);
    const isPenaltyDealer =
      (dealerTeam === 'A' && room.scoreA < 0) || (dealerTeam === 'B' && room.scoreB < 0);
    const dealerSeatObj = room.seats[room.dealerSeat];

    if (isPenaltyDealer && !this.isSeatControlledByAi(dealerSeatObj)) {
      room.hands = [[], [], [], [], [], []];
      room.phase = 'penalty_deal';
      room.banner = `${dealerSeatObj.name} must shuffle & deal (Penalty Deal)`;
      await this.flushState();
      return;
    }

    await this.dealRoundCards(room, isPenaltyDealer);
  }

  private async dealRoundCards(room: RoomInternalState, isPenaltyDeal: boolean): Promise<void> {
    room.version++;
    room.pendingAction = null;
    room.phase = 'bidding';
    room.banner = null;

    const deck = shuffle(createDeck());
    for (let i = 0; i < 6; i++) {
      room.hands[i] = sortHand(deck.slice(i * 8, (i + 1) * 8), null);
    }

    room.bidOrder = getBiddingOrder(room.dealerSeat, room.settings.direction);
    room.bidCursor = 0;
    room.bidsMade = {};
    room.highBid = null;
    room.highBidderSeat = null;

    if (isPenaltyDeal) {
      this.setSpeech(room.dealerSeat, 'Penalty Deal 🃏', false);
    }

    this.broadcastSfx('shuffle');
    const alarmMs = this.prepareNextAiAction(room);
    await this.flushState(alarmMs);
  }

  private async applyPartnerOffer(room: RoomInternalState, partnerSeat: number): Promise<void> {
    if (!room.partnerTrump) return;
    room.version++;
    room.pendingAction = null;
    const shufflerSeat = nextSeat(partnerSeat, room.settings.direction);
    // Keep partner's real hand untouched; shuffle a server-side blind copy for picking
    room.partnerTrumpDeck = shuffle([...room.hands[partnerSeat]]);
    room.partnerTrump = {
      ...room.partnerTrump,
      stage: 'shuffle',
      partnerSeat,
      shufflerSeat,
    };
    this.setSpeech(partnerSeat, 'Take my hand!', false);
    this.setSpeech(shufflerSeat, 'Shuffling…', false);
    room.banner = `${room.seats[shufflerSeat].name} shuffling ${room.seats[partnerSeat].name}'s 8 cards…`;
    this.broadcastSfx('shuffle');
    this.setPendingAction('partner_shuffle_done');
    await this.flushState(this.getAiDelay(1.6));
  }

  private async applyPartnerPick(room: RoomInternalState, index: number): Promise<void> {
    if (!room.partnerTrump) return;
    room.version++;
    room.pendingAction = null;
    const drawn = room.partnerTrumpDeck[index];
    const check = validatePartnerTrumpDraw(room.hands[room.partnerTrump.callerSeat], drawn);
    const nextDealerSeat = check.valid
      ? null
      : getNextDealerSeat(room.dealerSeat, room.scoreA, room.scoreB, room.settings.direction);

    room.partnerTrump = {
      ...room.partnerTrump,
      stage: 'reveal',
      pickedIndex: index,
      revealedCard: drawn,
      valid: check.valid,
      reason: check.reason,
      nextDealerSeat,
    };
    room.banner = check.reason;
    this.broadcastSfx(check.valid ? 'joker' : 'pass');

    if (check.valid) {
      this.setPendingAction('resolve_partner_trump');
      await this.flushState(Math.max(1600, this.getAiDelay(4.5)));
      return;
    }

    // Invalid draw: hold the reveal card on screen until caller/host clicks "Deal Next Hand"
    // so players clearly see what card was drawn and why the round was cancelled.
    const caller = room.seats[room.partnerTrump.callerSeat];
    const hasHumanToConfirm =
      (!this.isSeatControlledByAi(caller) && caller.connected) ||
      room.seats.some((s) => s.playerId === room.hostPlayerId && s.connected);

    if (hasHumanToConfirm) {
      await this.flushState();
    } else {
      this.setPendingAction('resolve_partner_trump');
      await this.flushState(3200);
    }
  }

  private async resolvePartnerTrump(room: RoomInternalState): Promise<void> {
    if (!room.partnerTrump || room.partnerTrump.stage !== 'reveal') return;
    const { valid, revealedCard } = room.partnerTrump;
    room.partnerTrump = null;
    room.partnerTrumpDeck = [];
    if (valid && revealedCard) {
      const suit: TrumpChoice = revealedCard.isJoker
        ? 'notrump'
        : (revealedCard.suit as 'spades' | 'hearts' | 'diamonds' | 'clubs');
      await this.applyTrump(room, suit);
    } else {
      // Invalid blind draw: round cancelled, 0 points lost, deal passes to next eligible dealer!
      room.dealerSeat = getNextDealerSeat(
        room.dealerSeat,
        room.scoreA,
        room.scoreB,
        room.settings.direction
      );
      await this.startRound(room);
      if ((room.phase as GamePhase) === 'bidding') {
        this.setSpeech(room.dealerSeat, 'New deal!', false);
        await this.flushState();
      }
    }
  }

  private async applyBid(
    room: RoomInternalState,
    seatIndex: number,
    choice: 'pass' | number
  ): Promise<void> {
    room.version++;
    room.pendingAction = null;

    if (choice === 'pass') {
      room.bidsMade[seatIndex] = 'pass';
      this.setSpeech(seatIndex, 'Pass', false);
      this.broadcastSfx('pass');
    } else {
      room.bidsMade[seatIndex] = choice;
      room.highBid = choice;
      room.highBidderSeat = seatIndex;
      if (choice === 8) {
        room.fullSweepCalled = true;
        this.setSpeech(seatIndex, 'Call 8! (±16)', true);
      } else {
        this.setSpeech(seatIndex, `Call ${choice}!`, false);
      }
      this.broadcastSfx('bid');
    }

    room.bidCursor++;

    if (room.bidCursor >= 6 || room.highBid === 8) {
      room.phase = 'trump';
    }

    const alarmMs = this.prepareNextAiAction(room);
    await this.flushState(alarmMs);
  }

  private async applyTrump(room: RoomInternalState, suit: TrumpChoice): Promise<void> {
    room.version++;
    room.pendingAction = null;
    room.trumpSuit = suit;

    // Re-sort everyone's hand with trump highlighted on right
    for (let i = 0; i < 6; i++) {
      room.hands[i] = sortHand(room.hands[i], suit);
    }

    const callerSeat = room.highBidderSeat!;
    const meta = SUIT_META[suit];
    this.setSpeech(callerSeat, `${meta.symbol} Trump`, suit === 'notrump');

    // Bid 8 is automatically Full Sweep (±16) — skip Double phase (never doubled)
    if (room.fullSweepCalled || room.highBid === 8) {
      room.fullSweepCalled = true;
      room.banner = `${room.seats[callerSeat].name} bid 8 · FULL SWEEP (±16) · ${meta.symbol} ${meta.name}`;
      room.phase = 'playing';
      // Trick 1 is ALWAYS led by the first caller (seat immediately after the dealer), NOT the trump winner
      room.currentTurn = room.bidOrder[0] ?? nextSeat(room.dealerSeat, room.settings.direction);
      room.currentTrick = [];
    } else {
      const callingTeam = getTeamForSeat(callerSeat);
      room.doubleOrder = room.bidOrder.filter((s) => getTeamForSeat(s) !== callingTeam);
      room.doubleCursor = 0;
      room.doubleVotes = {};
      room.doubled = false;
      room.doubledBySeat = null;
      room.banner = `${room.seats[callerSeat].name} bid ${room.highBid} · ${meta.symbol} ${meta.name} — Double?`;
      room.phase = 'double_call';
    }

    this.broadcastSfx('bid');
    const alarmMs = this.prepareNextAiAction(room);
    await this.flushState(alarmMs);
  }

  private async applyPlayCard(
    room: RoomInternalState,
    seatIndex: number,
    card: Card
  ): Promise<void> {
    room.version++;
    room.pendingAction = null;
    room.banner = null;

    const hand = room.hands[seatIndex];
    const idx = hand.findIndex((c) => c.id === card.id);
    if (idx === -1) return;
    hand.splice(idx, 1);

    room.currentTrick.push({ seatIndex, card });
    room.playedCards.push(card);

    if (room.currentTrick.length === 1) {
      for (const s of room.seats) {
        if (s.seatIndex !== seatIndex) s.speech = null;
      }
    }

    if (card.isJoker) {
      room.jokerPlayedBySeat = seatIndex;
      this.setSpeech(seatIndex, 'Joker!', true);
      room.banner = `${room.seats[seatIndex].name} played the Joker`;
      this.broadcastSfx('joker');
    } else {
      this.broadcastSfx('card');
    }

    if (room.currentTrick.length === 6) {
      const winner = getTrickWinner(room.currentTrick, room.trumpSuit)!;
      const winTeam = getTeamForSeat(winner.seatIndex);
      if (winTeam === 'A') room.tricksA++;
      else room.tricksB++;

      room.lastTrick = [...room.currentTrick];
      room.lastTrickWinnerSeat = winner.seatIndex;
      room.phase = 'trick_pause';
      room.banner = `${room.seats[winner.seatIndex].name} won Trick ${room.trickNumber}`;

      this.broadcastSfx(winTeam === 'A' ? 'trick_win_a' : 'trick_win_b');
      this.setPendingAction('clear_trick');
      const trickPauseMs =
        room.settings.aiSpeed === 'fast'
          ? 640
          : room.settings.aiSpeed === 'relaxed'
            ? 1420
            : 920;
      await this.flushState(trickPauseMs);
      return;
    }

    room.currentTurn = nextSeat(seatIndex, room.settings.direction);
    const alarmMs = this.prepareNextAiAction(room);
    await this.flushState(alarmMs);
  }

  private async applyDoubleDecision(
    room: RoomInternalState,
    seatIndex: number,
    doubleIt: boolean
  ): Promise<void> {
    room.version++;
    room.pendingAction = null;

    if (doubleIt) {
      room.doubleVotes[seatIndex] = 'double';
      room.doubled = true;
      room.doubledBySeat = seatIndex;
      for (const s of room.seats) {
        if (s.seatIndex !== seatIndex) s.speech = null;
      }
      this.setSpeech(seatIndex, 'DOUBLE! (2×)', true);
      room.banner = `${room.seats[seatIndex].name} DOUBLED Bid ${room.highBid} (±${(room.highBid ?? 4) * 2})!`;
      this.broadcastSfx('joker');
      room.phase = 'playing';
      room.currentTurn = room.bidOrder[0] ?? nextSeat(room.dealerSeat, room.settings.direction);
      room.currentTrick = [];
    } else {
      room.doubleVotes[seatIndex] = 'pass';
      this.setSpeech(seatIndex, 'No Double', false);
      this.broadcastSfx('pass');
      room.doubleCursor++;
      if (room.doubleCursor >= room.doubleOrder.length) {
        for (const s of room.seats) s.speech = null;
        room.phase = 'playing';
        room.currentTurn = room.bidOrder[0] ?? nextSeat(room.dealerSeat, room.settings.direction);
        room.currentTrick = [];
      }
    }

    const alarmMs = this.prepareNextAiAction(room);
    await this.flushState(alarmMs);
  }

  private async applyFullSweepDecision(
    room: RoomInternalState,
    callFull: boolean
  ): Promise<void> {
    room.version++;
    room.pendingAction = null;

    const bidderSeat = room.highBidderSeat!;
    if (callFull) {
      room.fullSweepCalled = true;
      this.setSpeech(bidderSeat, 'FULL SWEEP! (±16)', true);
      room.banner = `${room.seats[bidderSeat].name} called FULL SWEEP (±16)!`;
      room.trickNumber = 7;
      room.currentTurn = room.lastTrickWinnerSeat ?? bidderSeat;
      room.phase = 'playing';
      this.broadcastSfx('joker');
      const alarmMs = this.prepareNextAiAction(room);
      await this.flushState(alarmMs);
      return;
    }

    // Declined Full Sweep at 6-0: contract is already secured (+Bid or +2×Bid if doubled) — end round immediately!
    const banked = room.doubled ? (room.highBid ?? 4) * 2 : (room.highBid ?? 4);
    this.setSpeech(bidderSeat, `Bank +${banked}`, false);
    await this.concludeRound(room, true);
  }

  private async concludeRound(room: RoomInternalState, endedEarly: boolean): Promise<void> {
    const result = scoreRound({
      bidAmount: room.highBid!,
      bidderSeat: room.highBidderSeat!,
      tricksA: room.tricksA,
      tricksB: room.tricksB,
      scoreA: room.scoreA,
      scoreB: room.scoreB,
      fullSweepCalled: room.fullSweepCalled,
      doubled: room.doubled,
      endedEarly,
      settings: room.settings,
    });
    room.scoreA += result.deltaA;
    room.scoreB += result.deltaB;
    room.roundResult = result;
    room.phase = result.matchWinner ? 'match_over' : 'round_over';

    this.broadcastSfx(result.deltaA >= result.deltaB ? 'fanfare_a' : 'fanfare_b');
    await this.flushState();
  }

  /** Prepares the next AI alarm in memory (zero extra SQLite writes) and returns delayMs or null. */
  private prepareNextAiAction(room: RoomInternalState): number | null {
    if (room.phase === 'penalty_deal') {
      if (this.isSeatControlledByAi(room.seats[room.dealerSeat])) {
        this.setPendingAction('ai_penalty_deal');
        return this.getAiDelay(1.3);
      }
      return null;
    }
    if (room.phase === 'partner_trump' && room.partnerTrump) {
      const pt = room.partnerTrump;
      if (
        pt.stage === 'offer' &&
        pt.eligiblePartners.every((s) => this.isSeatControlledByAi(room.seats[s]))
      ) {
        this.setPendingAction('ai_partner_offer');
        return this.getAiDelay(1.4);
      }
      if (pt.stage === 'pick' && this.isSeatControlledByAi(room.seats[pt.callerSeat])) {
        this.setPendingAction('ai_partner_pick');
        return this.getAiDelay(1.6);
      }
      return null;
    }
    if (room.phase === 'bidding') {
      const activeSeat = room.bidOrder[room.bidCursor];
      if (activeSeat !== undefined && this.isSeatControlledByAi(room.seats[activeSeat])) {
        const planned = chooseAiBid({
          seatIndex: activeSeat,
          hand: room.hands[activeSeat],
          currentHighBid: room.highBid,
          highBidderSeat: room.highBidderSeat,
          isLastBidder: room.bidCursor === 5,
        });
        // Crisp, natural bidding rhythm (no sluggish 3s stalls):
        // - Quick pass: ~0.42s–0.68s on Normal
        // - Active call (4–8): ~0.72s–1.10s on Normal (+320ms opening beat on first bidder)
        const bidMult =
          planned === 'pass'
            ? 1.15 + Math.random() * 0.72
            : 2.0 + (planned >= 6 ? 0.25 : 0) + Math.random() * 0.85;
        const firstDealExtra = room.bidCursor === 0 ? 320 : 0;
        this.setPendingAction('ai_bid', planned);
        return this.getAiDelay(bidMult) + firstDealExtra;
      }
    } else if (room.phase === 'trump') {
      const bidder = room.highBidderSeat;
      if (bidder !== null && this.isSeatControlledByAi(room.seats[bidder])) {
        this.setPendingAction('ai_trump');
        return this.getAiDelay(1.7 + Math.random() * 0.8);
      }
    } else if (room.phase === 'double_call') {
      const activeSeat = room.doubleOrder[room.doubleCursor];
      if (activeSeat !== undefined && this.isSeatControlledByAi(room.seats[activeSeat])) {
        const plannedDouble = chooseAiDouble({
          hand: room.hands[activeSeat],
          trumpSuit: room.trumpSuit ?? 'spades',
          highBid: room.highBid ?? 4,
        });
        const mult = plannedDouble ? 1.6 + Math.random() * 0.65 : 0.88 + Math.random() * 0.5;
        const firstExtra = room.doubleCursor === 0 ? 180 : 0;
        this.setPendingAction('ai_double', undefined, plannedDouble);
        return this.getAiDelay(mult) + firstExtra;
      }
    } else if (room.phase === 'full_call') {
      const bidder = room.highBidderSeat;
      if (bidder !== null && this.isSeatControlledByAi(room.seats[bidder])) {
        this.setPendingAction('ai_full_call');
        return this.getAiDelay(1.8);
      }
    } else if (room.phase === 'playing') {
      const seat = room.seats[room.currentTurn];
      if (seat && this.isSeatControlledByAi(seat)) {
        const hand = room.hands[room.currentTurn];
        const legal = getLegalCards(
          hand,
          room.currentTrick,
          room.settings,
          room.trickNumber,
          room.trumpSuit
        );
        const isLeading = room.currentTrick.length === 0;
        const isOpeningLead = room.trickNumber === 1 && isLeading;
        const leadCard = !isLeading ? room.currentTrick[0].card : null;
        const isVoidDecision =
          !isLeading &&
          leadCard !== null &&
          !leadCard.isJoker &&
          !hand.some((c) => !c.isJoker && c.suit === leadCard.suit);
        const hasJokerOption = legal.some((c) => c.isJoker);

        // Lively, realistic card-play cadence with subtle human variation:
        // - Single legal card: snappy (~0.28s–0.42s on Normal)
        // - Standard follow: fluid (~0.46s–0.76s on Normal)
        // - Lead / void / Joker: slight beat (~0.62s–0.98s on Normal)
        let mult: number;
        if (legal.length <= 1) {
          mult = 0.78 + Math.random() * 0.4;
        } else if (isLeading || isVoidDecision || hasJokerOption) {
          mult = 1.72 + Math.random() * 1.0;
        } else {
          mult = 1.28 + Math.random() * 0.84;
        }
        const openingExtra = isOpeningLead ? 200 : 0;
        this.setPendingAction('ai_play');
        return this.getAiDelay(mult) + openingExtra;
      }
    }
    return null;
  }

  // ---------- Durable Object Alarm (AI & Trick Clear Timer) ----------
  async alarm(): Promise<void> {
    const room = await this.loadRoom();
    const pending = room.pendingAction;
    if (!pending || pending.expectedVersion !== room.version) return;

    room.pendingAction = null;

    if (pending.kind === 'ai_bid' && room.phase === 'bidding') {
      const seatIndex = room.bidOrder[room.bidCursor];
      if (seatIndex === undefined || !this.isSeatControlledByAi(room.seats[seatIndex])) return;
      const choice =
        pending.plannedBid !== undefined
          ? pending.plannedBid
          : chooseAiBid({
              seatIndex,
              hand: room.hands[seatIndex],
              currentHighBid: room.highBid,
              highBidderSeat: room.highBidderSeat,
              isLastBidder: room.bidCursor === 5,
            });
      await this.applyBid(room, seatIndex, choice);
      return;
    }

    if (pending.kind === 'ai_penalty_deal' && room.phase === 'penalty_deal') {
      await this.dealRoundCards(room, true);
      return;
    }

    if (pending.kind === 'ai_partner_offer' && room.phase === 'partner_trump' && room.partnerTrump?.stage === 'offer') {
      const chosen = chooseAiPartnerOffer(room.hands, room.partnerTrump.eligiblePartners);
      await this.applyPartnerOffer(room, chosen);
      return;
    }

    if (pending.kind === 'partner_shuffle_done' && room.phase === 'partner_trump' && room.partnerTrump?.stage === 'shuffle') {
      const pt = room.partnerTrump;
      room.partnerTrump = { ...pt, stage: 'pick' };
      const partnerName = pt.partnerSeat !== null ? room.seats[pt.partnerSeat].name : 'teammate';
      room.banner = `${room.seats[pt.callerSeat].name}: pick 1 of ${partnerName}'s 8 face-down cards`;
      const alarmMs = this.prepareNextAiAction(room);
      await this.flushState(alarmMs);
      return;
    }

    if (pending.kind === 'ai_partner_pick' && room.phase === 'partner_trump' && room.partnerTrump?.stage === 'pick') {
      const idx = Math.floor(Math.random() * Math.max(1, room.partnerTrumpDeck.length));
      await this.applyPartnerPick(room, idx);
      return;
    }

    if (pending.kind === 'resolve_partner_trump' && room.phase === 'partner_trump' && room.partnerTrump?.stage === 'reveal') {
      await this.resolvePartnerTrump(room);
      return;
    }

    if (pending.kind === 'ai_trump' && room.phase === 'trump') {
      const bidder = room.highBidderSeat;
      if (bidder === null || !this.isSeatControlledByAi(room.seats[bidder])) return;
      const suit = chooseAiTrump(room.hands[bidder]);
      await this.applyTrump(room, suit);
      return;
    }

    if (pending.kind === 'ai_double' && room.phase === 'double_call') {
      const seatIndex = room.doubleOrder[room.doubleCursor];
      if (seatIndex === undefined || !this.isSeatControlledByAi(room.seats[seatIndex])) return;
      const doubleIt =
        pending.plannedDouble !== undefined
          ? pending.plannedDouble
          : chooseAiDouble({
              hand: room.hands[seatIndex],
              trumpSuit: room.trumpSuit ?? 'spades',
              highBid: room.highBid ?? 4,
            });
      await this.applyDoubleDecision(room, seatIndex, doubleIt);
      return;
    }

    if (pending.kind === 'ai_full_call' && room.phase === 'full_call') {
      const bidder = room.highBidderSeat;
      if (bidder === null || !this.isSeatControlledByAi(room.seats[bidder])) return;
      const callFull = chooseAiFullSweep({
        hand: room.hands[bidder],
        trumpSuit: room.trumpSuit,
        playedCards: room.playedCards,
      });
      await this.applyFullSweepDecision(room, callFull);
      return;
    }

    if (pending.kind === 'ai_play' && room.phase === 'playing') {
      const seatIndex = room.currentTurn;
      if (!this.isSeatControlledByAi(room.seats[seatIndex])) return;
      const card = chooseAiCard({
        seatIndex,
        hand: room.hands[seatIndex],
        currentTrick: room.currentTrick,
        trumpSuit: room.trumpSuit,
        playedCards: room.playedCards,
        settings: room.settings,
        trickNumber: room.trickNumber,
      });
      await this.applyPlayCard(room, seatIndex, card);
      return;
    }

    if (pending.kind === 'clear_trick' && room.phase === 'trick_pause') {
      const winnerSeat = room.lastTrickWinnerSeat ?? 0;
      room.currentTrick = [];
      room.banner = null;

      const bidAmount = room.highBid!;
      const callingTeam = getTeamForSeat(room.highBidderSeat!);
      const callingTricks = callingTeam === 'A' ? room.tricksA : room.tricksB;
      const defendingTricks = callingTeam === 'A' ? room.tricksB : room.tricksA;

      // 1. Full Sweep active & defenders took a trick -> instant −16 fail!
      if (room.fullSweepCalled && defendingTricks >= 1) {
        await this.concludeRound(room, room.trickNumber < 8);
        return;
      }

      // 2. Bid mathematically broken (e.g. Bid 6 and opponents won 3 tricks) -> instant end!
      if (!room.fullSweepCalled && defendingTricks > 8 - bidAmount) {
        await this.concludeRound(room, room.trickNumber < 8);
        return;
      }

      // 3. Reached 6-0 with 2 tricks left -> Full Sweep (±16) call checkpoint!
      if (!room.fullSweepCalled && room.trickNumber === 6 && callingTricks === 6 && defendingTricks === 0) {
        room.phase = 'full_call';
        room.banner = `6–0! Full Sweep (±16) decision…`;
        const alarmMs = this.prepareNextAiAction(room);
        await this.flushState(alarmMs);
        return;
      }

      // 4. Bid already secured AND opponents have >= 1 trick (so Full Sweep impossible) -> instant +Bid win!
      if (!room.fullSweepCalled && callingTricks >= bidAmount && defendingTricks >= 1) {
        await this.concludeRound(room, room.trickNumber < 8);
        return;
      }

      // 5. All 8 tricks played -> conclude round
      if (room.trickNumber >= 8) {
        await this.concludeRound(room, false);
        return;
      }

      room.trickNumber++;
      room.currentTurn = winnerSeat;
      room.phase = 'playing';
      const alarmMs = this.prepareNextAiAction(room);
      await this.flushState(alarmMs);
    }
  }

  // ---------- Anti-Cheat Per-Player State Projection ----------
  private projectState(seatIndex: number | null): PublicRoomState {
    const room = this.room!;
    const myHand = seatIndex !== null ? room.hands[seatIndex] : [];
    const isMyTurnToPlay =
      seatIndex !== null && room.phase === 'playing' && room.currentTurn === seatIndex;
    const legalCardIds = isMyTurnToPlay
      ? getLegalCards(
          myHand,
          room.currentTrick,
          room.settings,
          room.trickNumber,
          room.trumpSuit
        ).map((c) => c.id)
      : [];

    const winnerEntry = getTrickWinner(room.currentTrick, room.trumpSuit);

    const seats: SeatPublic[] = room.seats.map((s) => ({
      seatIndex: s.seatIndex,
      team: getTeamForSeat(s.seatIndex),
      name: s.name,
      avatar: s.avatar,
      isBot: s.isBot,
      playerId: s.playerId,
      connected: s.connected,
      botTakeover: s.botTakeover,
      cardCount: room.hands[s.seatIndex]?.length ?? 0,
      speech: s.speech,
    }));

    return {
      roomCode: room.roomCode,
      phase: room.phase,
      hostPlayerId: room.hostPlayerId,
      mySeat: seatIndex,
      myHand,
      legalCardIds,

      settings: room.settings,
      seats,

      roundNumber: room.roundNumber,
      dealerSeat: room.dealerSeat,
      scoreA: room.scoreA,
      scoreB: room.scoreB,
      tricksA: room.tricksA,
      tricksB: room.tricksB,
      trickNumber: room.trickNumber,

      bidOrder: room.bidOrder,
      bidCursor: room.bidCursor,
      bidsMade: room.bidsMade,
      highBid: room.highBid,
      highBidderSeat: room.highBidderSeat,

      trumpSuit: room.trumpSuit,
      partnerTrump: room.partnerTrump,
      doubleOrder: room.doubleOrder,
      doubleCursor: room.doubleCursor,
      doubleVotes: room.doubleVotes,
      doubled: Boolean(room.doubled),
      doubledBySeat: room.doubledBySeat,
      fullSweepCalled: Boolean(room.fullSweepCalled),
      currentTurn: room.currentTurn,
      currentTrick: room.currentTrick,
      currentTrickWinnerSeat: winnerEntry ? winnerEntry.seatIndex : null,
      lastTrick: room.lastTrick,
      lastTrickWinnerSeat: room.lastTrickWinnerSeat,
      jokerPlayedBySeat: room.jokerPlayedBySeat,

      banner: room.banner,
      roundResult: room.roundResult,
      chat: room.chat,
    };
  }

  private sendTo(ws: WebSocket, msg: ServerMessage): void {
    try {
      ws.send(JSON.stringify(msg));
    } catch {
      // Closed socket
    }
  }

  private broadcastState(): void {
    if (!this.room) return;
    this.clearExpiredSpeeches();
    for (const ws of this.ctx.getWebSockets()) {
      const att = ws.deserializeAttachment() as WsAttachment | null;
      const seatIndex = att?.seatIndex ?? null;
      this.sendTo(ws, { type: 'state', state: this.projectState(seatIndex) });
    }
  }

  private broadcastSfx(kind: Extract<ServerMessage, { type: 'sfx' }>['kind']): void {
    const payload = JSON.stringify({ type: 'sfx', kind } satisfies ServerMessage);
    for (const ws of this.ctx.getWebSockets()) {
      try {
        ws.send(payload);
      } catch {
        // Ignore
      }
    }
  }
}
