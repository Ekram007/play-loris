import React, { useState } from 'react';
import {
  Check,
  Copy,
  Crown,
  Link2,
  LogOut,
  Play,
  Share2,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import type { ClientMessage, PublicRoomState } from '../../shared/types';
import { PlayerAvatar } from './PlayerAvatar';
import { sound } from '../lib/audio';

// Exact 6-seat positions around the oval lobby table (alternating Team A / Team B!)
const LOBBY_SEAT_POS: Record<number, string> = {
  0: '-bottom-7 sm:-bottom-8 left-1/2 -translate-x-1/2',
  1: 'bottom-[13%] -right-2 sm:-right-8',
  2: 'top-[13%] -right-2 sm:-right-8',
  3: '-top-7 sm:-top-8 left-1/2 -translate-x-1/2',
  4: 'top-[13%] -left-2 sm:-left-8',
  5: 'bottom-[13%] -left-2 sm:-left-8',
};

interface LobbyRoomProps {
  state: PublicRoomState;
  playerId: string;
  onSend: (msg: ClientMessage) => void;
  onLeave: () => void;
}

export const LobbyRoom: React.FC<LobbyRoomProps> = ({ state, playerId, onSend, onLeave }) => {
  const [copied, setCopied] = useState<'code' | 'link' | null>(null);
  const [showRulesDrawer, setShowRulesDrawer] = useState(false);

  const isHost = state.hostPlayerId === playerId;
  const hostSeat = state.seats.find((s) => !s.isBot && s.playerId === state.hostPlayerId);
  const humanCount = state.seats.filter((s) => !s.isBot).length;
  const botCount = 6 - humanCount;
  const inviteUrl = `${window.location.origin}/?room=${encodeURIComponent(state.roomCode)}`;
  const canNativeShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const copyText = (text: string, type: 'code' | 'link') => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopied(type);
    window.setTimeout(() => setCopied(null), 1600);
  };

  const shareInvite = () => {
    if (canNativeShare) {
      navigator
        .share({
          title: `Join my Loris Table (${state.roomCode})`,
          text: `Join my 6-player Loris card table! Code: ${state.roomCode}`,
          url: inviteUrl,
        })
        .catch(() => copyText(inviteUrl, 'link'));
    } else {
      copyText(inviteUrl, 'link');
    }
  };

  return (
    <div className="h-dvh w-screen lounge-bg flex flex-col overflow-hidden relative">
      {/* Floating Top Bar */}
      <header className="flex items-center justify-between px-3 sm:px-6 pt-3 pb-1 z-30 shrink-0">
        <div className="flex items-center gap-3">
          <span className="font-display text-lg sm:text-xl font-extrabold tracking-[0.16em] text-amber-300">
            LORIS
          </span>
          <div className="hidden sm:flex items-center gap-2 px-3 py-1 rounded-full bg-black/45 border border-white/10 text-[11px] font-semibold">
            <span className="inline-flex items-center gap-1 text-emerald-300">
              <span className="w-2 h-2 rounded-full bg-emerald-400" /> Team A
            </span>
            <span className="text-stone-600">vs</span>
            <span className="inline-flex items-center gap-1 text-rose-300">
              <span className="w-2 h-2 rounded-full bg-rose-400" /> Team B
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={shareInvite}
            className="px-3 sm:px-3.5 py-2 rounded-xl bg-amber-400/16 hover:bg-amber-400/26 border border-amber-300/40 text-xs font-bold text-amber-200 flex items-center gap-1.5 shadow-lg cursor-pointer transition-colors"
          >
            {copied === 'link' ? (
              <Check className="w-3.5 h-3.5 text-emerald-400" />
            ) : canNativeShare ? (
              <Share2 className="w-3.5 h-3.5" />
            ) : (
              <Link2 className="w-3.5 h-3.5" />
            )}
            <span>
              {copied === 'link' ? 'Copied!' : canNativeShare ? 'Share Invite' : 'Copy Invite'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setShowRulesDrawer(true)}
            className="px-2.5 sm:px-3 py-2 rounded-xl bg-[#0b1511]/90 hover:bg-[#13241d] border border-white/14 text-xs font-bold text-stone-200 flex items-center gap-1.5 shadow-lg cursor-pointer"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-amber-300" />
            <span className="hidden sm:inline">Rules</span>
          </button>

          <button
            type="button"
            onClick={onLeave}
            title="Leave room"
            className="p-2 rounded-xl bg-[#0b1511]/90 hover:bg-rose-500/20 border border-white/14 text-stone-300 hover:text-rose-300 shadow-lg cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Main Visual Oval Table Seat Picker */}
      <main className="flex-1 flex flex-col items-center justify-center px-3.5 sm:px-14 py-9 sm:py-10 min-h-0">
        <div className="w-full max-w-[920px] h-full max-h-[540px] relative rounded-[56px] sm:rounded-[180px/124px] p-[7px] sm:p-[14px] table-outer-rail">
          <div className="w-full h-full rounded-[49px] sm:rounded-[166px/112px] p-[5px] sm:p-[10px] table-leather-cushion relative">
            {/* Sublimated Emerald Speed-Cloth Center */}
            <div className="w-full h-full rounded-[44px] sm:rounded-[154px/100px] felt-speedcloth relative flex flex-col items-center justify-center px-4 sm:px-6 text-center">
              {/* Gold inner racetrack line */}
              <div className="pointer-events-none absolute inset-3 sm:inset-6 rounded-[36px] sm:rounded-[134px/86px] border border-amber-300/22" />

              {/* Center Match Control Hub directly on the Felt */}
              <div className="relative z-10 flex flex-col items-center max-w-[214px] sm:max-w-[360px] w-full">
                <span className="text-[9.5px] sm:text-[10.5px] font-extrabold uppercase tracking-[0.18em] sm:tracking-[0.22em] text-amber-200/85 mb-1 sm:mb-1.5">
                  {humanCount} {humanCount === 1 ? 'Human' : 'Humans'} · {botCount}{' '}
                  {botCount === 1 ? 'Bot' : 'Bots'}
                </span>

                {/* Big Embossed Room Code Pill */}
                <button
                  type="button"
                  onClick={() => copyText(state.roomCode, 'code')}
                  title="Tap to copy room code"
                  className="group flex items-center gap-2 sm:gap-3 px-4 sm:px-6 py-1.5 sm:py-2 rounded-2xl bg-black/45 hover:bg-black/60 border border-amber-300/40 shadow-inner cursor-pointer transition-colors mb-2.5 sm:mb-3"
                >
                  <span className="font-display text-xl sm:text-3xl font-extrabold tracking-[0.2em] sm:tracking-[0.22em] text-amber-200">
                    {state.roomCode}
                  </span>
                  {copied === 'code' ? (
                    <Check className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-emerald-400" />
                  ) : (
                    <Copy className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-300/65 group-hover:text-amber-200" />
                  )}
                </button>

                {/* Live Rule Summary Chips */}
                <div className="flex flex-wrap items-center justify-center gap-1 sm:gap-1.5 mb-3.5 sm:mb-5 text-[9.5px] sm:text-[11px] font-semibold text-emerald-100/85">
                  <span className="px-2 sm:px-2.5 py-0.5 rounded-full bg-black/35 border border-white/10">
                    ±{state.settings.targetScore}
                  </span>
                  <span className="px-2 sm:px-2.5 py-0.5 rounded-full bg-black/35 border border-white/10">
                    Double 2×
                  </span>
                  <span className="px-2 sm:px-2.5 py-0.5 rounded-full bg-black/35 border border-white/10">
                    7th Card
                  </span>
                  <span className="px-2 sm:px-2.5 py-0.5 rounded-full bg-black/35 border border-white/10 capitalize">
                    {state.settings.aiSpeed} AI
                  </span>
                </div>

                {/* Primary Gold Start CTA (Host starts anytime with 1–6 humans; rest auto-filled by Bots) */}
                {isHost ? (
                  <button
                    type="button"
                    onClick={() => {
                      sound.unlock();
                      onSend({ type: 'start_game' });
                    }}
                    className="w-full max-w-[204px] sm:max-w-[260px] btn-gold-game py-2.5 sm:py-3.5 px-4 sm:px-6 rounded-xl sm:rounded-2xl font-extrabold text-xs sm:text-sm tracking-wide flex items-center justify-center gap-1.5 sm:gap-2 cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5 sm:w-4 sm:h-4 fill-current" />
                    <span>
                      {botCount === 0
                        ? 'Start 6P Match'
                        : `Start (${humanCount}P + ${botCount} AI)`}
                    </span>
                  </button>
                ) : (
                  <div className="px-4 sm:px-5 py-2 sm:py-2.5 rounded-xl bg-black/45 border border-amber-300/30 text-[11px] sm:text-xs font-bold text-amber-200">
                    Waiting for {hostSeat?.name ?? 'Host'} to start…
                  </div>
                )}

                <p className="mt-2 sm:mt-3 text-[10px] sm:text-[11px] text-emerald-100/65 font-medium">
                  Tap any Bot seat to switch teams
                </p>
              </div>
            </div>

            {/* 6 Interactive Rail Seats Around the Oval Table */}
            {state.seats.map((seat) => {
              const isA = seat.team === 'A';
              const isMe = seat.seatIndex === state.mySeat;
              const isSeatHost = seat.playerId !== null && seat.playerId === state.hostPlayerId;
              const canSwitch = seat.isBot && state.mySeat !== null;
              const canKick = isHost && !seat.isBot && !isSeatHost;

              return (
                <div
                  key={seat.seatIndex}
                  className={`absolute z-20 flex flex-col items-center ${LOBBY_SEAT_POS[seat.seatIndex]}`}
                >
                  <button
                    type="button"
                    disabled={!canSwitch}
                    onClick={() =>
                      canSwitch && onSend({ type: 'switch_seat', targetSeat: seat.seatIndex })
                    }
                    className={`flex flex-col items-center group transition-transform duration-150 ${
                      canSwitch ? 'cursor-pointer hover:scale-105' : 'cursor-default'
                    }`}
                  >
                    {/* Circular Portrait Medallion */}
                    <div
                      className={`w-11 h-11 sm:w-16 sm:h-16 rounded-full shadow-md sm:shadow-[0_10px_24px_rgba(0,0,0,0.7)] border-[2.5px] relative ${
                        isMe
                          ? 'border-amber-300 turn-halo'
                          : seat.isBot
                            ? isA
                              ? 'border-emerald-400/65 group-hover:border-emerald-300 opacity-85'
                              : 'border-rose-400/65 group-hover:border-rose-300 opacity-85'
                            : isA
                              ? 'border-emerald-400'
                              : 'border-rose-400'
                      }`}
                    >
                      <div className="w-full h-full rounded-full overflow-hidden">
                        <PlayerAvatar avatar={seat.avatar} team={seat.team} />
                      </div>

                      {isSeatHost && (
                        <span
                          title="Host"
                          className="absolute -top-1.5 -right-1 w-5 h-5 rounded-full bg-amber-300 text-black flex items-center justify-center shadow"
                        >
                          <Crown className="w-3 h-3" />
                        </span>
                      )}

                      <span
                        className={`absolute -top-1.5 -left-1 text-[9px] font-black px-1.5 py-px rounded-full shadow border ${
                          isA
                            ? 'bg-emerald-950 text-emerald-300 border-emerald-400/60'
                            : 'bg-rose-950 text-rose-300 border-rose-400/60'
                        }`}
                      >
                        {seat.team}
                      </span>
                    </div>

                    {/* Team-Toned Nameplate Ribbon */}
                    <div
                      className={`-mt-1.5 px-2 sm:px-3 py-0.5 sm:py-1 rounded-full shadow-lg flex items-center gap-1 sm:gap-1.5 relative z-10 border ${
                        isA
                          ? 'bg-emerald-950/95 border-emerald-400/65 text-emerald-100'
                          : 'bg-rose-950/95 border-rose-400/60 text-rose-100'
                      }`}
                    >
                      <span className="text-[10px] sm:text-xs font-bold whitespace-nowrap max-w-[64px] sm:max-w-none truncate">
                        {seat.name}
                      </span>
                      {isMe ? (
                        <span className="text-[9px] font-black px-1.5 py-px rounded bg-amber-300 text-black">
                          YOU
                        </span>
                      ) : seat.isBot ? (
                        <span className="text-[8.5px] font-extrabold text-stone-400 group-hover:text-amber-300">
                          BOT
                        </span>
                      ) : (
                        <span
                          title={seat.connected ? 'Online' : 'Reconnecting…'}
                          className={`w-2 h-2 rounded-full ${
                            seat.connected ? 'bg-emerald-400' : 'bg-amber-400'
                          }`}
                        />
                      )}
                    </div>
                  </button>

                  {canKick && (
                    <button
                      type="button"
                      title={`Remove ${seat.name}`}
                      onClick={() => onSend({ type: 'kick_player', seatIndex: seat.seatIndex })}
                      className="mt-0.5 px-1.5 py-px rounded-full bg-black/75 hover:bg-rose-600/80 border border-white/15 text-[9px] font-bold text-stone-300 hover:text-white cursor-pointer"
                    >
                      Kick
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </main>

      {/* House Rules Modal (Clean, On-Demand, Zero Lobby Clutter) */}
      {showRulesDrawer && (
        <div
          onClick={() => setShowRulesDrawer(false)}
          className="fixed inset-0 z-50 bg-black/80 sm:backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-3xl p-[3px] table-outer-rail"
          >
            <div className="rounded-[21px] bg-[#0b1612] border border-amber-300/25 p-5">
              <div className="flex items-center justify-between pb-3 mb-4 border-b border-white/10">
                <span className="font-display text-sm font-bold tracking-wider text-amber-300">
                  TABLE RULES
                </span>
                <button
                  type="button"
                  onClick={() => setShowRulesDrawer(false)}
                  className="p-1 rounded-lg hover:bg-white/10 text-stone-400 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-3 text-xs">
                <label className="flex items-center justify-between gap-3">
                  <span className="font-bold text-stone-200">Win Target</span>
                  <select
                    disabled={!isHost}
                    value={state.settings.targetScore}
                    onChange={(e) =>
                      onSend({
                        type: 'update_settings',
                        settings: { targetScore: Number(e.target.value) },
                      })
                    }
                    className="bg-black/50 border border-amber-300/30 rounded-xl px-3 py-1.5 text-white font-semibold disabled:opacity-50"
                  >
                    <option value={16}>±16</option>
                    <option value={32}>±32</option>
                    <option value={50}>±50</option>
                  </select>
                </label>

                <label className="flex items-center justify-between gap-3">
                  <span className="font-bold text-stone-200">Joker Play (T2–T7)</span>
                  <select
                    disabled={!isHost}
                    value={state.settings.jokerPlayRule}
                    onChange={(e) =>
                      onSend({
                        type: 'update_settings',
                        settings: { jokerPlayRule: e.target.value as 'anytime' | 'void_or_lead' },
                      })
                    }
                    className="bg-black/50 border border-amber-300/30 rounded-xl px-3 py-1.5 text-white font-semibold disabled:opacity-50"
                  >
                    <option value="anytime">Anytime</option>
                    <option value="void_or_lead">Void / Lead Only</option>
                  </select>
                </label>

                <label className="flex items-center justify-between gap-3">
                  <span className="font-bold text-stone-200">Turn Direction</span>
                  <select
                    disabled={!isHost}
                    value={state.settings.direction}
                    onChange={(e) =>
                      onSend({
                        type: 'update_settings',
                        settings: { direction: e.target.value as 'ccw' | 'cw' },
                      })
                    }
                    className="bg-black/50 border border-amber-300/30 rounded-xl px-3 py-1.5 text-white font-semibold disabled:opacity-50"
                  >
                    <option value="ccw">Counter-Clockwise</option>
                    <option value="cw">Clockwise</option>
                  </select>
                </label>

                <label className="flex items-center justify-between gap-3">
                  <span className="font-bold text-stone-200">AI Pace</span>
                  <select
                    disabled={!isHost}
                    value={state.settings.aiSpeed}
                    onChange={(e) =>
                      onSend({
                        type: 'update_settings',
                        settings: { aiSpeed: e.target.value as 'fast' | 'normal' | 'relaxed' },
                      })
                    }
                    className="bg-black/50 border border-amber-300/30 rounded-xl px-3 py-1.5 text-white font-semibold disabled:opacity-50"
                  >
                    <option value="fast">Fast</option>
                    <option value="normal">Normal</option>
                    <option value="relaxed">Relaxed</option>
                  </select>
                </label>
              </div>

              <button
                type="button"
                onClick={() => setShowRulesDrawer(false)}
                className="w-full mt-5 btn-gold-game py-2.5 rounded-xl font-extrabold text-xs cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
