import { it, expect } from 'vitest';
import request from 'supertest';
import { createApp } from '../../server/index';

it('GET /health responde ok', async () => {
  const { app, io } = createApp();
  const r = await request(app).get('/health');
  expect(r.status).toBe(200);
  expect(r.text).toBe('ok');
  io.close();
});
