// Summarise pilot logs: rounds per drawing, correction modes used, acceptance and latency.
// Usage: npm run summarize            (all sessions in logs/)
//        npm run summarize -- S1234   (one session)
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(process.env.LOG_DIR || 'logs');
const only = process.argv[2];
const sessions = fs.readdirSync(root, { withFileTypes: true })
  .filter((d) => d.isDirectory() && (!only || d.name === only))
  .map((d) => d.name);

const rows = [];
for (const code of sessions) {
  const file = path.join(root, code, 'turns.jsonl');
  if (!fs.existsSync(file)) continue;
  const lines = fs.readFileSync(file, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
  const turns = lines.filter((l) => l.type === 'turn');
  const drawings = [...new Set(turns.map((t) => t.drawing_id))];
  const modes = {};
  for (const t of turns) if (t.correction_mode) modes[t.correction_mode] = (modes[t.correction_mode] || 0) + 1;
  const accepted = lines.filter((l) => l.type === 'accepted').length;
  const rounds = drawings.map((d) => Math.max(...turns.filter((t) => t.drawing_id === d).map((t) => t.round)));
  const avg = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
  rows.push({
    session: code,
    age: turns[0]?.age_band || '',
    drawings: drawings.length,
    'avg rounds': avg(rounds).toFixed(1),
    accepted,
    voice: modes.voice || 0,
    text: modes.text || 0,
    circle: modes.circle || 0,
    redraw: modes.redraw || 0,
    'avg latency s': (avg(turns.map((t) => t.latency_ms)) / 1000).toFixed(1),
    fallbacks: turns.filter((t) => t.fallback).length,
    notes: lines.filter((l) => l.type === 'observer_note').length,
  });
}
if (!rows.length) console.log('No sessions found in', root);
else console.table(rows);
