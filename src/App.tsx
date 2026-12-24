import React, { useEffect, useState } from 'react';
import { WifiOff } from 'lucide-react';
import { useRoomSocket } from './lib/useRoomSocket';
import { LandingScreen } from './components/LandingScreen';
import { LobbyRoom } from './components/LobbyRoom';
import { GameTable } from './components/GameTable';
import { normalizeAvatarId } from './components/PlayerAvatar';

function getOrCreatePlayerId(): string {
  const key = 'loris_player_id';
  const existing = localStorage.getItem(key);
  if (existing) return existing;
  const created = `p_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36).slice(-4)}`;
  localStorage.setItem(key, created);
  return created;
}

export default function App() {
  const [playerId] = useState<string>(() => getOrCreatePlayerId());
  const [playerName, setPlayerName] = useState<string>(
    () => localStorage.getItem('loris_player_name') || ''
  );
  const [playerAvatar, setPlayerAvatar] = useState<string>(
    () => normalizeAvatarId(localStorage.getItem('loris_player_avatar'))
  );

  const initialQueryRoom = new URLSearchParams(window.location.search).get('room')?.toUpperCase() || '';
  const [activeRoomCode, setActiveRoomCode] = useState<string | null>(null);

  const { roomState, status, errorToast, clearError, send } = useRoomSocket({
    roomCode: activeRoomCode,
    playerId,
    playerName: playerName || 'Player',
    playerAvatar,
  });

  // Keep URL query ?room=CODE synced for easy copy/refresh
  useEffect(() => {
    const url = new URL(window.location.href);
    if (activeRoomCode) {
      url.searchParams.set('room', activeRoomCode);
    } else {
      url.searchParams.delete('room');
    }
    window.history.replaceState({}, '', url.toString());
  }, [activeRoomCode]);

  const handleSaveProfile = (name: string, avatar: string) => {
    setPlayerName(name);
    setPlayerAvatar(avatar);
    localStorage.setItem('loris_player_name', name);
    localStorage.setItem('loris_player_avatar', avatar);
  };

  const handleLeave = () => {
    setActiveRoomCode(null);
  };

  if (!activeRoomCode) {
    return (
      <LandingScreen
        initialRoomCode={initialQueryRoom}
        playerName={playerName}
        playerAvatar={playerAvatar}
        onSaveProfile={handleSaveProfile}
        onEnterRoom={(code) => setActiveRoomCode(code)}
      />
    );
  }

  return (
    <div className="relative min-h-dvh w-full">
      {/* Connection Status Pill */}
      {status !== 'connected' && (
        <div className="fixed top-3 left-1/2 -translate-x-1/2 z-[60] px-4 py-1.5 rounded-full bg-amber-500/95 text-black text-xs font-black flex items-center gap-2 shadow-xl">
          <WifiOff className="w-3.5 h-3.5" />
          <span>{status === 'connecting' ? 'Connecting to Room...' : 'Reconnecting...'}</span>
        </div>
      )}

      {/* Server Error Toast */}
      {errorToast && (
        <div
          onClick={clearError}
          className="fixed bottom-5 left-1/2 -translate-x-1/2 z-[60] px-4 py-2 rounded-xl bg-rose-600/95 text-white text-xs font-bold shadow-2xl cursor-pointer"
        >
          {errorToast}
        </div>
      )}

      {!roomState ? (
        <div className="min-h-dvh flex flex-col items-center justify-center gap-3 text-amber-200">
          <div className="text-4xl animate-bounce">🃏</div>
          <p className="text-sm font-bold">Joining Room {activeRoomCode}...</p>
        </div>
      ) : roomState.phase === 'lobby' ? (
        <LobbyRoom state={roomState} playerId={playerId} onSend={send} onLeave={handleLeave} />
      ) : (
        <GameTable state={roomState} playerId={playerId} onSend={send} onLeave={handleLeave} />
      )}
    </div>
  );
}
