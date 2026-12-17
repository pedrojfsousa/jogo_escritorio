import express from 'express';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { Server } from 'socket.io';
import type { ClientToServer, ServerToClient } from '../shared/protocol';

const here = path.dirname(fileURLToPath(import.meta.url));

export function createApp() {
  const app = express();
  app.get('/health', (_req, res) => { res.type('text/plain').send('ok'); });
  app.use(express.static(path.join(here, '..', 'dist', 'client')));
  const httpServer = http.createServer(app);
  const io = new Server<ClientToServer, ServerToClient>(httpServer);
  return { app, httpServer, io };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.PORT ?? 3000);
  const { httpServer } = createApp();
  httpServer.listen(port, () => console.log(`Vale dos Dados em http://localhost:${port}`));
}
