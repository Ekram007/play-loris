import { useCallback, useEffect, useRef, useState } from 'react';
import type { ClientMessage, PublicRoomState, ServerMessage } from '../../shared/types';
import { sound } from './audio';

export type ConnectionStatus = 'disconnected' | 'connecting' | 'connected' | 'reconnecting';

interface UseRoomSocketParams {
  roomCode: string | null;
  createRoom: boolean;
  playerId: string;
  playerName: string;
  playerAvatar: string;
  onRejected?: (reason: string) => void;
}

export function useRoomSocket({
  roomCode,
  createRoom,
  playerId,
  playerName,
  playerAvatar,
  onRejected,
}: UseRoomSocketParams) {
  const [roomState, setRoomState] = useState<PublicRoomState | null>(null);
  const [status, setStatus] = useState<ConnectionStatus>('disconnected');
  const [errorToast, setErrorToast] = useState<string | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimer = useRef<number | null>(null);
  const myTeamRef = useRef<'A' | 'B'>('A');
  const hasJoinedOnceRef = useRef(false);
  const onRejectedRef = useRef(onRejected);
  onRejectedRef.current = onRejected;

  const clearError = useCallback(() => setErrorToast(null), []);

  const send = useCallback((msg: ClientMessage) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(msg));
    }
  }, []);

  /** Explicit leave: notifies server to vacate seat immediately before closing socket. */
  const leave = useCallback(() => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      try {
        ws.send(JSON.stringify({ type: 'leave_room' } satisfies ClientMessage));
      } catch {
        // ignore
      }
      ws.close(1000, 'Left room');
      wsRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (!roomCode) {
      hasJoinedOnceRef.current = false;
      setRoomState(null);
      setStatus('disconnected');
      return;
    }

    let cancelled = false;
    let attempt = 0;
    hasJoinedOnceRef.current = false;

    const connect = () => {
      if (cancelled) return;
      if (reconnectTimer.current) {
        window.clearTimeout(reconnectTimer.current);
        reconnectTimer.current = null;
      }
      setStatus(attempt === 0 ? 'connecting' : 'reconnecting');

      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${proto}//${window.location.host}/api/room/${encodeURIComponent(roomCode)}/ws`;
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        if (cancelled) {
          ws.close();
          return;
        }
        attempt = 0;
        setStatus('connected');
        const joinMsg: ClientMessage = {
          type: 'join',
          playerId,
          name: playerName,
          avatar: playerAvatar,
          create: createRoom && !hasJoinedOnceRef.current,
        };
        ws.send(JSON.stringify(joinMsg));
      };

      ws.onmessage = (event) => {
        if (cancelled) return;
        try {
          const msg = JSON.parse(event.data as string) as ServerMessage;
          if (msg.type === 'state') {
            hasJoinedOnceRef.current = true;
            if (msg.state.mySeat !== null) {
              myTeamRef.current = msg.state.mySeat % 2 === 0 ? 'A' : 'B';
            }
            setRoomState(msg.state);
          } else if (msg.type === 'error') {
            if (!hasJoinedOnceRef.current && onRejectedRef.current) {
              cancelled = true;
              ws.close();
              onRejectedRef.current(msg.message);
              return;
            }
            setErrorToast(msg.message);
            window.setTimeout(
              () => setErrorToast((cur) => (cur === msg.message ? null : cur)),
              3200
            );
          } else if (msg.type === 'sfx') {
            const myTeam = myTeamRef.current;
            switch (msg.kind) {
              case 'card':
                sound.playCard();
                break;
              case 'shuffle':
                sound.playShuffle();
                break;
              case 'joker':
                sound.playJoker();
                break;
              case 'bid':
                sound.playBid();
                break;
              case 'pass':
                sound.playPass();
                break;
              case 'chat':
                sound.playChat();
                break;
              case 'trick_win_a':
                sound.playTrickWin(myTeam === 'A');
                break;
              case 'trick_win_b':
                sound.playTrickWin(myTeam === 'B');
                break;
              case 'fanfare_a':
                sound.playFanfare(myTeam === 'A');
                break;
              case 'fanfare_b':
                sound.playFanfare(myTeam === 'B');
                break;
            }
          }
        } catch {
          // Ignore malformed packet
        }
      };

      ws.onclose = (ev) => {
        if (cancelled) return;
        wsRef.current = null;
        // Kicked by host — return to landing screen instead of reconnecting in a loop
        if (ev.code === 4001) {
          cancelled = true;
          onRejectedRef.current?.('Removed from table by host.');
          return;
        }
        attempt++;
        setStatus('reconnecting');
        const delay = Math.min(3500, 450 * attempt);
        reconnectTimer.current = window.setTimeout(connect, delay);
      };

      ws.onerror = () => {
        ws.close();
      };
    };

    // Instantly reconnect when returning from WhatsApp / another mobile app
    const onVisibility = () => {
      if (document.visibilityState === 'visible' && !cancelled) {
        const ws = wsRef.current;
        if (!ws || ws.readyState === WebSocket.CLOSED || ws.readyState === WebSocket.CLOSING) {
          attempt = 0;
          connect();
        }
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    connect();

    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVisibility);
      if (reconnectTimer.current) window.clearTimeout(reconnectTimer.current);
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [roomCode, createRoom, playerId, playerName, playerAvatar]);

  return { roomState, status, errorToast, clearError, send, leave };
}
