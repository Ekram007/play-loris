import React, { useEffect, useState } from 'react';
import { ArrowRight, BookOpen, Loader2, Play, Sparkles, Users } from 'lucide-react';
import { PlayingCard } from './PlayingCard';
import { HowToPlay } from './HowToPlay';
import { AVATAR_OPTIONS, PlayerAvatar, normalizeAvatarId } from './PlayerAvatar';
import { sound } from '../lib/audio';
import type { Card } from '../../shared/types';

const HERO_FAN: { card: Card; rotate: number; y: number; z: number }[] = [
  { card: { id: 'J_clubs', suit: 'clubs', rank: 'J', value: 11, isJoker: false }, rotate: -26, y: 26, z: 1 },
  { card: { id: 'A_spades', suit: 'spades', rank: 'A', value: 14, isJoker: false }, rotate: -13, y: 8, z: 2 },
  { card: { id: 'JOKER', suit: 'joker', rank: 'JOKER', value: 99, isJoker: true }, rotate: 0, y: -6, z: 5 },
  { card: { id: 'K_hearts', suit: 'hearts', rank: 'K', value: 13, isJoker: false }, rotate: 13, y: 8, z: 2 },
  { card: { id: 'Q_diamonds', suit: 'diamonds', rank: 'Q', value: 12, isJoker: false }, rotate: 26, y: 26, z: 1 },
];

interface RoomPreview {
  exists: boolean;
  roomCode: string;
  phase: string;
  humans: number;
  maxHumans: number;
  hostName: string | null;
  isReturningPlayer: boolean;
  canJoin: boolean;
}

interface LandingScreenProps {
  initialRoomCode: string;
  playerId: string;
  playerName: string;
  playerAvatar: string;
  notice?: string | null;
  onClearNotice?: () => void;
  onSaveProfile: (name: string, avatar: string) => void;
  onEnterRoom: (roomCode: string, mode: 'create' | 'join') => void;
}

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 5; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

export const LandingScreen: React.FC<LandingScreenProps> = ({
  initialRoomCode,
  playerId,
  playerName,
  playerAvatar,
  notice,
  onClearNotice,
  onSaveProfile,
  onEnterRoom,
}) => {
  const [name, setName] = useState(playerName);
  const [avatar, setAvatar] = useState(() => normalizeAvatarId(playerAvatar));
  const [joinCode, setJoinCode] = useState(initialRoomCode);
  const [inviteCode, setInviteCode] = useState(initialRoomCode);
  const [invitePreview, setInvitePreview] = useState<RoomPreview | null>(null);
  const [checkingJoin, setCheckingJoin] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [showHowTo, setShowHowTo] = useState(false);

  // If user opened a friend's invite URL (?room=CODE), peek at room status for a clear Invite Join screen
  useEffect(() => {
    if (!inviteCode) {
      setInvitePreview(null);
      return;
    }
    let active = true;
    fetch(`/api/room/${encodeURIComponent(inviteCode)}?playerId=${encodeURIComponent(playerId)}`)
      .then((r) => (r.ok ? (r.json() as Promise<RoomPreview>) : null))
      .then((data) => {
        if (active && data) setInvitePreview(data);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [inviteCode, playerId]);

  const commitProfile = () => {
    sound.unlock();
    onSaveProfile(name.trim() || 'Player', avatar);
  };

  const handleCreate = () => {
    setErr(null);
    onClearNotice?.();
    commitProfile();
    onEnterRoom(generateRoomCode(), 'create');
  };

  const joinRoomByCode = async (rawCode: string) => {
    const cleanCode = rawCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (cleanCode.length < 3) {
      setErr('Enter a valid table code');
      return;
    }
    setErr(null);
    onClearNotice?.();
    setCheckingJoin(true);

    try {
      const res = await fetch(
        `/api/room/${encodeURIComponent(cleanCode)}?playerId=${encodeURIComponent(playerId)}`
      );
      if (res.ok) {
        const info = (await res.json()) as RoomPreview;
        if (!info.exists) {
          setErr(`Table "${cleanCode}" not found. Check the code with your friend.`);
          setCheckingJoin(false);
          return;
        }
        if (!info.canJoin) {
          setErr(
            info.phase !== 'lobby'
              ? `Match in "${cleanCode}" already started. Ask host to return to lobby.`
              : `Table "${cleanCode}" is full (${info.humans}/6 players).`
          );
          setCheckingJoin(false);
          return;
        }
      }
    } catch {
      // If preview fetch fails transiently, fall through to WebSocket validation
    }

    setCheckingJoin(false);
    commitProfile();
    onEnterRoom(cleanCode, 'join');
  };

  const handleJoin = (e: React.FormEvent) => {
    e.preventDefault();
    void joinRoomByCode(joinCode);
  };

  const isInviteMode = Boolean(inviteCode);

  return (
    <div className="h-dvh w-full lounge-bg relative overflow-y-auto overflow-x-hidden flex items-start lg:items-center justify-center p-4 pb-8 sm:p-8">
      {/* Overhead warm chandelier glow + emerald felt horizon (pure radial gradient, 0ms blur cost!) */}
      <div
        className="pointer-events-none fixed -top-36 left-1/2 -translate-x-1/2 w-[780px] h-[420px] rounded-full"
        style={{ background: 'radial-gradient(ellipse at center, rgba(16,185,129,0.16) 0%, transparent 68%)' }}
      />
      <div className="pointer-events-none fixed -bottom-[420px] left-1/2 -translate-x-1/2 w-[1350px] h-[620px] rounded-[50%] table-outer-rail p-4 opacity-80">
        <div className="w-full h-full rounded-[50%] felt-speedcloth" />
      </div>

      {/* Main Cinematic 2-Column Game Stage */}
      <div className="relative z-10 w-full max-w-[960px] grid lg:grid-cols-[1.08fr_0.92fr] gap-5 sm:gap-8 lg:gap-12 items-center my-auto">
        {/* Left: Royal 5-Card Fan Showcase + Embossed Game Crest */}
        <div className="flex flex-col items-center text-center">
          {/* Glowing Emerald Halo behind Fan */}
          <div className="relative flex items-center justify-center mb-1 sm:mb-6 pt-2 sm:pt-4 scale-[0.8] sm:scale-100 -my-3 sm:my-0">
            <div
              className="pointer-events-none absolute w-72 h-44 rounded-full"
              style={{ background: 'radial-gradient(ellipse at center, rgba(251,191,36,0.16) 0%, transparent 70%)' }}
            />
            <div className="flex items-end justify-center relative">
              {HERO_FAN.map(({ card, rotate, y, z }, idx) => (
                <div
                  key={card.id}
                  style={{
                    transform: `translateY(${y}px) rotate(${rotate}deg)`,
                    zIndex: z,
                  }}
                  className={idx > 0 ? '-ml-9 sm:-ml-10' : ''}
                >
                  <div className={card.isJoker ? 'hero-float' : ''}>
                    <PlayingCard card={card} trumpSuit="spades" size="hand" highlightWin={card.isJoker} />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Embossed Gold Crest Title */}
          <div className="mt-2 sm:mt-4">
            <h1 className="font-display text-4xl sm:text-6xl font-extrabold tracking-[0.16em] bg-gradient-to-b from-amber-50 via-amber-300 to-amber-600 bg-clip-text text-transparent">
              LORIS
            </h1>
            <div className="mt-1.5 sm:mt-2.5 flex items-center justify-center gap-2 text-[11px] sm:text-xs font-bold tracking-[0.16em] sm:tracking-[0.18em] uppercase text-emerald-200/85">
              <span>6 Players</span>
              <span className="w-1 h-1 rounded-full bg-amber-400" />
              <span>3v3 Teams</span>
              <span className="w-1 h-1 rounded-full bg-amber-400" />
              <span>1 Supreme Joker</span>
            </div>
          </div>

          {/* Compact Rule Pills */}
          <div className="mt-3 sm:mt-5 flex flex-wrap items-center justify-center gap-1.5 sm:gap-2 text-[10.5px] sm:text-[11px] font-semibold text-stone-300">
            <span className="px-2.5 sm:px-3 py-0.5 sm:py-1 rounded-full bg-black/45 border border-amber-300/20">
              48 Cards
            </span>
            <span className="px-2.5 sm:px-3 py-0.5 sm:py-1 rounded-full bg-black/45 border border-amber-300/20">
              4–8 Single Call
            </span>
            <span className="px-2.5 sm:px-3 py-0.5 sm:py-1 rounded-full bg-black/45 border border-amber-300/20">
              ±32 Number Line
            </span>
          </div>

          <button
            type="button"
            onClick={() => setShowHowTo(true)}
            className="mt-3 sm:mt-5 inline-flex items-center gap-2 px-4 sm:px-5 py-2 sm:py-2.5 rounded-xl bg-black/45 hover:bg-black/65 border border-amber-300/40 text-amber-200 text-xs sm:text-sm font-bold shadow-lg cursor-pointer transition-colors"
          >
            <BookOpen className="w-4 h-4" />
            <span>How to Play</span>
          </button>
        </div>

        {/* Right: Carved Walnut & Leather Player Console */}
        <div className="w-full max-w-[420px] mx-auto rounded-[30px] p-[4px] table-outer-rail">
          <div className="w-full rounded-[26px] p-[3px] table-leather-cushion">
            <div className="w-full rounded-[23px] bg-[#091511]/96 border border-amber-300/20 px-6 py-6">
              {/* Invite Link Banner when opened via ?room=CODE */}
              {isInviteMode && (
                <div className="mb-4 px-3.5 py-2.5 rounded-2xl bg-emerald-950/75 border border-emerald-400/45 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-emerald-300 flex items-center gap-1.5">
                      <Users className="w-3.5 h-3.5" />
                      <span>Table Invite · {inviteCode}</span>
                    </div>
                    <div className="text-xs font-semibold text-stone-200 truncate mt-0.5">
                      {invitePreview
                        ? invitePreview.exists
                          ? `${invitePreview.humans}/6 players${invitePreview.hostName ? ` · Host: ${invitePreview.hostName}` : ''}`
                          : 'Table not found — check code'
                        : 'Checking table…'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setInviteCode('');
                      setJoinCode('');
                      setErr(null);
                      const url = new URL(window.location.href);
                      url.searchParams.delete('room');
                      window.history.replaceState({}, '', url.toString());
                    }}
                    className="text-[10px] font-bold text-stone-400 hover:text-white px-2 py-1 rounded-lg bg-black/40 cursor-pointer shrink-0"
                  >
                    Clear
                  </button>
                </div>
              )}

              {/* Live Portrait Preview + Nickname */}
              <div className="flex items-center gap-3.5 mb-4">
                <div className="w-14 h-14 rounded-full overflow-hidden border-2 border-amber-300 shadow-[0_6px_18px_rgba(0,0,0,0.65)] shrink-0">
                  <PlayerAvatar avatar={avatar} />
                </div>
                <div className="flex-1 min-w-0">
                  <label className="block text-[10px] font-bold uppercase tracking-[0.18em] text-amber-200/70 mb-1">
                    Player Name
                  </label>
                  <input
                    type="text"
                    maxLength={18}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Enter nickname"
                    className="w-full rounded-xl bg-black/45 border border-amber-300/22 px-3.5 py-2 text-sm font-bold text-white placeholder:text-stone-500 focus:outline-none focus:border-amber-300/75"
                  />
                </div>
              </div>

              {/* Illustrated Avatar Selector */}
              <div className="grid grid-cols-5 gap-2.5 mb-5">
                {AVATAR_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    title={opt.label}
                    onClick={() => setAvatar(opt.id)}
                    className={`w-12 h-12 mx-auto rounded-full overflow-hidden border-2 transition-transform duration-150 cursor-pointer ${
                      avatar === opt.id
                        ? 'border-amber-300 scale-110 shadow-[0_0_16px_rgba(245,201,105,0.45)]'
                        : 'border-white/15 opacity-80 hover:opacity-100 hover:scale-105'
                    }`}
                  >
                    <PlayerAvatar avatar={opt.id} />
                  </button>
                ))}
              </div>

              {(err || notice) && (
                <div className="mb-3.5 px-3 py-2 rounded-xl bg-rose-950/70 border border-rose-400/45 text-xs font-semibold text-rose-200">
                  {err || notice}
                </div>
              )}

              {isInviteMode ? (
                <>
                  {/* Primary CTA in Invite Mode: Join Friend's Table */}
                  <button
                    type="button"
                    disabled={checkingJoin}
                    onClick={() => void joinRoomByCode(inviteCode)}
                    className="w-full btn-gold-game py-3.5 px-5 rounded-xl font-extrabold text-sm tracking-wide flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                  >
                    {checkingJoin ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <ArrowRight className="w-4 h-4" />
                    )}
                    <span>{checkingJoin ? 'Joining…' : `Join Table ${inviteCode}`}</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleCreate}
                    className="w-full mt-2.5 py-2.5 px-4 rounded-xl bg-black/45 hover:bg-white/10 border border-white/15 text-stone-300 hover:text-white font-bold text-xs cursor-pointer transition-colors"
                  >
                    Or Create New Table
                  </button>
                </>
              ) : (
                <>
                  {/* Primary CTA: Create New Table */}
                  <button
                    type="button"
                    onClick={handleCreate}
                    className="w-full btn-gold-game py-3.5 px-5 rounded-xl font-extrabold text-sm tracking-wide flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    <span>Create New Table</span>
                  </button>

                  <div className="flex items-center gap-3 my-4">
                    <div className="h-px flex-1 bg-amber-200/12" />
                    <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-stone-500 flex items-center gap-1">
                      <Sparkles className="w-3 h-3 text-amber-400/70" />
                      Join Friend
                    </span>
                    <div className="h-px flex-1 bg-amber-200/12" />
                  </div>

                  {/* Join Existing Table */}
                  <form onSubmit={handleJoin} className="space-y-2">
                    <div className="flex gap-2">
                      <input
                        type="text"
                        maxLength={8}
                        value={joinCode}
                        onChange={(e) => {
                          setErr(null);
                          setJoinCode(e.target.value.toUpperCase());
                        }}
                        placeholder="ROOM CODE"
                        className="flex-1 rounded-xl bg-black/45 border border-white/14 px-3.5 py-2.5 text-sm font-extrabold tracking-[0.2em] uppercase text-amber-200 placeholder:text-stone-500 placeholder:tracking-normal placeholder:font-medium focus:outline-none focus:border-emerald-400/75"
                      />
                      <button
                        type="submit"
                        disabled={checkingJoin}
                        className="px-4 py-2.5 rounded-xl bg-emerald-600/28 hover:bg-emerald-600/45 border border-emerald-400/50 text-emerald-100 font-bold text-sm flex items-center gap-1 cursor-pointer transition-colors disabled:opacity-60"
                      >
                        {checkingJoin ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <>
                            <span>Join</span>
                            <ArrowRight className="w-4 h-4" />
                          </>
                        )}
                      </button>
                    </div>
                  </form>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
      <HowToPlay open={showHowTo} onClose={() => setShowHowTo(false)} />
    </div>
  );
};
