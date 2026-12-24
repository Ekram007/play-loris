// Cloudflare Worker Entrypoint — Routes WebSocket Rooms + Serves Vite SPA Assets
import { LorisRoom } from './room';

export { LorisRoom };

export interface Env {
  LORIS_ROOM: DurableObjectNamespace<LorisRoom>;
  ASSETS: Fetcher;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    // Health check
    if (url.pathname === '/api/health') {
      return Response.json({ ok: true, service: 'loris-6p-multiplayer' });
    }

    // Room WebSocket & metadata: /api/room/:code/ws or /api/room/:code
    const match = url.pathname.match(/^\/api\/room\/([a-zA-Z0-9_-]{3,12})(\/ws)?$/);
    if (match) {
      const roomCode = match[1].toUpperCase();
      const id = env.LORIS_ROOM.idFromName(roomCode);
      const stub = env.LORIS_ROOM.get(id);

      const headers = new Headers(request.headers);
      headers.set('x-room-code', roomCode);
      const forwardReq = new Request(request.url, {
        method: request.method,
        headers,
      });

      return stub.fetch(forwardReq);
    }

    // Serve Vite React SPA static assets
    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }

    return new Response('Loris Multiplayer API Running', { status: 200 });
  },
} satisfies ExportedHandler<Env>;
