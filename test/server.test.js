import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pip-logs-'));
process.env.LOG_DIR = tmp;
const { createApp } = await import('../server/index.js');
const { createMock } = await import('../server/providers/mock.js');

// 1x1 white PNG
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=';
const strokes = [
  { color: '#222222', width: 10, erase: false, points: [[100, 300], [256, 150], [412, 300]] },
  { color: '#1e88e5', width: 10, erase: false, points: [[120, 300], [120, 450], [390, 450], [390, 300]] },
];

let server, base;
const quiet = { warn() {}, error() {} };
before(async () => {
  server = createApp({ provider: createMock(), log: quiet }).listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => { server.close(); fs.rmSync(tmp, { recursive: true, force: true }); });

const post = async (url, body) => {
  const res = await fetch(base + url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  return { status: res.status, body: await res.json() };
};

test('full teaching loop is logged', async () => {
  let r = await post('/api/sessions', { sessionCode: 'T1', ageBand: 'adult', modes: ['text', 'circle'], difficulty: 1 });
  assert.equal(r.status, 200);

  r = await post('/api/attempt', { sessionCode: 'T1', drawingId: 'D1', sketchPng: PNG, childStrokes: strokes });
  assert.equal(r.status, 200);
  assert.equal(r.body.round, 1);
  assert.equal(r.body.strokes.length, 1, 'mock leaves one stroke out on purpose');

  r = await post('/api/revise', {
    sessionCode: 'T1', drawingId: 'D1', round: 2, sketchPng: PNG, robotPng: PNG,
    correction: 'you forgot the walls', correctionMode: 'text', childStrokes: strokes,
    history: [{ question: r.body.question, correction: 'you forgot the walls' }],
  });
  assert.equal(r.status, 200);
  assert.equal(r.body.strokes.length, 2);

  r = await post('/api/events', { sessionCode: 'T1', drawingId: 'D1', round: 2, type: 'accepted' });
  assert.equal(r.status, 200);
  await post('/api/events', { sessionCode: 'T1', type: 'observer_note', note: 'laughed' });

  const lines = fs.readFileSync(path.join(tmp, 'T1', 'turns.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  assert.deepEqual(lines.map((l) => l.type), ['turn', 'turn', 'accepted', 'observer_note']);
  assert.equal(lines[1].correction_mode, 'text');
  assert.ok(fs.existsSync(path.join(tmp, 'T1', 'D1_r1_child.png')));
  assert.ok(fs.existsSync(path.join(tmp, 'T1', 'D1_r2_robot.svg')));

  const exp = await (await fetch(`${base}/api/sessions/T1/export`)).json();
  assert.equal(exp.turns.length, 4);
  assert.ok(exp.files['D1_r1_child.png']);
});

test('rejects bad session codes and unknown sessions', async () => {
  assert.equal((await post('/api/sessions', { sessionCode: '../etc', ageBand: 'adult' })).status, 400);
  assert.equal((await post('/api/attempt', { sessionCode: 'NOPE', drawingId: 'D1', sketchPng: PNG })).status, 400);
});

test('delete removes the session', async () => {
  await post('/api/sessions', { sessionCode: 'T2', ageBand: 'adult' });
  await fetch(`${base}/api/sessions/T2`, { method: 'DELETE' });
  assert.ok(!fs.existsSync(path.join(tmp, 'T2')));
});

test('model failure falls back politely', async () => {
  const broken = { name: 'broken', generate: async () => 'not json' };
  const s = createApp({ provider: broken, log: quiet }).listen(0);
  await new Promise((r) => s.once('listening', r));
  const url = `http://127.0.0.1:${s.address().port}`;
  await fetch(`${url}/api/sessions`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sessionCode: 'T3', ageBand: 'adult' }) });
  const res = await fetch(`${url}/api/attempt`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sessionCode: 'T3', drawingId: 'D1', sketchPng: PNG }) });
  const body = await res.json();
  s.close();
  assert.equal(body.fallback, true);
  assert.match(body.question, /pencil broke/);
});
