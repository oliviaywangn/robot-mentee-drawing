import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGemini } from '../server/providers/gemini.js';

test('falls back to the next model when the first is busy', async () => {
  const calls = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    calls.push(url);
    if (url.includes('busy-model')) return new Response(JSON.stringify({ error: { message: 'high demand' } }), { status: 503 });
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: '{"ok":1}' }] } }] }), { status: 200 });
  };
  try {
    const g = createGemini({ apiKey: 'k', model: 'busy-model, good-model', log: {} });
    const t0 = Date.now();
    assert.equal(await g.generate({ system: 's', prompt: 'p', images: [] }), '{"ok":1}');
    assert.equal(calls.filter((u) => u.includes('busy-model')).length, 3);
    assert.ok(calls.at(-1).includes('good-model'));
    assert.ok(Date.now() - t0 >= 5000);
  } finally {
    globalThis.fetch = realFetch;
  }
});

test('does not retry on a non-busy error', async () => {
  const realFetch = globalThis.fetch;
  let n = 0;
  globalThis.fetch = async () => { n++; return new Response(JSON.stringify({ error: { message: 'bad key' } }), { status: 403 }); };
  try {
    const g = createGemini({ apiKey: 'k', model: 'a,b', log: {} });
    await assert.rejects(g.generate({ system: 's', prompt: 'p', images: [] }), /403/);
    assert.equal(n, 1);
  } finally {
    globalThis.fetch = realFetch;
  }
});
