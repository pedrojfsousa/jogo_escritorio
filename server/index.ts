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
      cleanCase: (playerId, c) => { const sid = game.state.players.get(playerId)?.socketId; if (sid) io.to(sid).emit('cleanCase', c); },
      cleanResult: (playerId, r) => { const sid = game.state.players.get(playerId)?.socketId; if (sid) io.to(sid).emit('cleanResult', r); },
      mishap: (m) => io.emit('mishap', m),
      lakeSay: (playerId, m) => { const sid = game.state.players.get(playerId)?.socketId; if (sid) io.to(sid).emit('lakeSay', m); },
      interviewStart: (playerId, i) => { const sid = game.state.players.get(playerId)?.socketId; if (sid) io.to(sid).emit('interviewStart', i); },
      interviewEnd: (playerId, e) => { const sid = game.state.players.get(playerId)?.socketId; if (sid) io.to(sid).emit('interviewEnd', e); },
      labRaceStart: (playerId, r) => { const sid = game.state.players.get(playerId)?.socketId; if (sid) io.to(sid).emit('labRaceStart', r); },
      labBoxResult: (playerId, b) => { const sid = game.state.players.get(playerId)?.socketId; if (sid) io.to(sid).emit('labBoxResult', b); },
      labRaceEnd: (playerId) => { const sid = game.state.players.get(playerId)?.socketId; if (sid) io.to(sid).emit('labRaceEnd'); },
      shopDeal: (playerId) => { const sid = game.state.players.get(playerId)?.socketId; if (sid) io.to(sid).emit('shopDeal'); },
      shopReveal: (playerId, r) => { const sid = game.state.players.get(playerId)?.socketId; if (sid) io.to(sid).emit('shopReveal', r); },
    },
  });

  // Um erro num handler do Socket.IO derrubaria o processo (e a sessão de todos): nunca deixa escapar.
  const guard = <A extends unknown[]>(name: string, fn: (...args: A) => void) => (...args: A) => {
    try { fn(...args); } catch (e) { console.error(`[socket:${name}]`, e); }
  };

  io.on('connection', (socket) => {
    socket.on('join', guard('join', (p, ack) => {
      const { replaced, ...r } = game.join(socket.id, p);
      if (replaced && replaced !== socket.id) io.sockets.sockets.get(replaced)?.disconnect(true);
      if (typeof ack === 'function') ack(r as Parameters<typeof ack>[0]);
    }));
    socket.on('move', guard('move', (p) => game.move(socket.id, p)));
    socket.on('start', guard('start', (rules) => game.start(socket.id, rules)));
    socket.on('dailyReady', guard('dailyReady', () => game.dailyReady(socket.id)));
    socket.on('interact', guard('interact', (p) => game.interact(socket.id, p)));
    socket.on('chat', guard('chat', (t) => { const m = game.chat(socket.id, t); if (m) io.emit('chat', m); }));
    socket.on('emote', guard('emote', (i) => { const m = game.emote(socket.id, i); if (m) io.emit('emote', m); }));
    socket.on('host', guard('host', (a) => game.host(socket.id, a)));
    socket.on('cleanAnswer', guard('cleanAnswer', (c) => game.cleanAnswer(socket.id, c)));
    socket.on('passPostits', guard('passPostits', () => game.passPostits(socket.id)));
    socket.on('alignTap', guard('alignTap', () => game.alignTap(socket.id)));
    socket.on('negotiateTap', guard('negotiateTap', () => game.negotiateTap(socket.id)));
    socket.on('boardAction', guard('boardAction', (a) => game.boardAction(socket.id, a)));
    socket.on('interviewResult', guard('interviewResult', (w) => game.interviewResult(socket.id, w === true)));
    socket.on('labBox', guard('labBox', () => game.labBox(socket.id)));
    socket.on('labRaceEnd', guard('labRaceEnd', () => game.labRaceEnd(socket.id)));
    socket.on('labAction', guard('labAction', (a) => game.labAction(socket.id, a)));
    socket.on('labLeave', guard('labLeave', () => game.labLeave(socket.id)));
    socket.on('shopOpen', guard('shopOpen', () => game.shopOpen(socket.id)));
    socket.on('lakeAsk', guard('lakeAsk', () => game.lakeAsk(socket.id)));
    socket.on('shopBuy', guard('shopBuy', () => game.shopBuy(socket.id)));
    socket.on('shopPick', guard('shopPick', (slot) => game.shopPick(socket.id, slot)));
    socket.on('relaxJoin', guard('relaxJoin', (gm) => game.relaxJoin(socket.id, gm)));
    socket.on('relaxStart', guard('relaxStart', () => game.relaxStart(socket.id)));
    socket.on('relaxTap', guard('relaxTap', () => game.relaxTap(socket.id)));
    socket.on('relaxLeave', guard('relaxLeave', () => game.relaxLeave(socket.id)));
    // Rebatida aceita sai na hora (sem esperar o próximo tick): a outra tela vê a volta mais cedo.
    socket.on('pongHit', guard('pongHit', (y) => { if (game.pongHit(socket.id, y)) io.emit('snapshot', game.snapshot()); }));
    socket.on('pongPaddle', guard('pongPaddle', (y) => game.pongPaddle(socket.id, y)));
    socket.on('arcadeEnd', guard('arcadeEnd', (n) => { game.arcadeEnd(socket.id, n); }));
    socket.on('potatoPass', guard('potatoPass', (d) => { game.potatoPass(socket.id, d); }));
    socket.on('lectureTap', guard('lectureTap', () => game.lectureTap(socket.id)));
    socket.on('disconnect', guard('disconnect', () => game.disconnect(socket.id)));
  });

  const speed = opts.speed ?? Number(process.env.DEBUG_SPEED ?? 1);
  let last = performance.now();
  const timer = setInterval(() => {
    const now = performance.now();
    try {
      game.tick((now - last) * speed);
      io.emit('snapshot', game.snapshot());
    } catch (e) {
      console.error('[tick]', e);
    }
    last = now;
  }, 1000 / SNAPSHOT_HZ);
  httpServer.on('close', () => clearInterval(timer));

  return { app, httpServer, io, game };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.PORT ?? 3000);
  const { httpServer } = createApp();
  httpServer.listen(port, () => console.log(`Vale dos Dados em http://localhost:${port}`));
}
