import express from 'express';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { Server } from 'socket.io';
import { SNAPSHOT_HZ } from '../shared/constants';
import type { ClientToServer, ServerToClient } from '../shared/protocol';
import { loadContent } from './content';
import { Game } from './game';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, '..');

export interface AppOptions { roomCode?: string; contentDir?: string; speed?: number }

export function createApp(opts: AppOptions = {}) {
  const app = express();
  app.get('/health', (_req, res) => { res.type('text/plain').send('ok'); });
  app.use(express.static(path.join(root, 'dist', 'client')));
  const httpServer = http.createServer(app);
  const io = new Server<ClientToServer, ServerToClient>(httpServer);

  const game = new Game({
    content: loadContent(opts.contentDir ?? path.join(root, 'content')),
    roomCode: opts.roomCode ?? process.env.ROOM_CODE ?? 'vale',
    emit: {
      toast: (playerId, text) => {
        if (playerId === null) io.emit('toast', { text });
        else {
          const sid = game.state.players.get(playerId)?.socketId;
          if (sid) io.to(sid).emit('toast', { playerId, text });
        }
      },
      banner: (title, text) => io.emit('banner', { title, text }),
    },
  });

  io.on('connection', (socket) => {
    socket.on('join', (p, ack) => {
      const r = game.join(socket.id, p ?? { code: '', name: '', avatar: 0 });
      if (typeof ack === 'function') ack(r);
    });
    socket.on('move', (p) => game.move(socket.id, p));
    socket.on('start', () => game.start(socket.id));
    socket.on('interact', (p) => game.interact(socket.id, p));
    socket.on('meetingHold', (h) => game.meetingHold(socket.id, h));
    socket.on('chat', (t) => { const m = game.chat(socket.id, t); if (m) io.emit('chat', m); });
    socket.on('emote', (i) => { const m = game.emote(socket.id, i); if (m) io.emit('emote', m); });
    socket.on('host', (a) => game.host(socket.id, a));
    socket.on('disconnect', () => game.disconnect(socket.id));
  });

  const speed = opts.speed ?? Number(process.env.DEBUG_SPEED ?? 1);
  let last = performance.now();
  const timer = setInterval(() => {
    const now = performance.now();
    game.tick((now - last) * speed);
    last = now;
    io.emit('snapshot', game.snapshot());
  }, 1000 / SNAPSHOT_HZ);
  httpServer.on('close', () => clearInterval(timer));

  return { app, httpServer, io, game };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.PORT ?? 3000);
  const { httpServer } = createApp();
  httpServer.listen(port, () => console.log(`Vale dos Dados em http://localhost:${port}`));
}
