import 'dotenv/config';
import path from 'node:path';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import express from 'express';
import { createProvider } from './providers/index.js';
import { firstAttempt, revise } from './robot.js';
import * as logs from './logger.js';

const MAX_ROUNDS = 5;
const AGE_BANDS = ['under 6', '6-8', '9-12', '13-17', 'adult'];
const MODES = ['voice', 'text', 'circle', 'redraw'];

export function createApp({ provider = createProvider(), log = console } = {}) {
  const app = express();
  app.use(express.json({ limit: '12mb' }));

  const wrap = (fn) => async (req, res) => {
    try {
      await fn(req, res);
    } catch (e) {
      log.error?.(`[server] ${req.method} ${req.path}: ${e.message}`);
      res.status(400).json({ error: e.message });
    }
  };

  app.get('/api/config', (req, res) => {
    res.json({ provider: provider.name, maxRounds: MAX_ROUNDS, ageBands: AGE_BANDS, modes: MODES });
  });

  app.post('/api/sessions', wrap(async (req, res) => {
    const { sessionCode, ageBand, modes = MODES, difficulty = 1 } = req.body;
    logs.checkCode(sessionCode);
    if (!AGE_BANDS.includes(ageBand)) throw new Error('Pick an age band');
    const info = {
      session_code: sessionCode,
      age_band: ageBand,
      modes: modes.filter((m) => MODES.includes(m)),
      difficulty: Number(difficulty) || 0,
      provider: provider.name,
    };
    await logs.createSession(info);
    res.json(info);
  }));

  async function sessionOr404(code) {
    const s = await logs.readSession(code);
    if (!s) throw new Error(`No session "${code}". Start a session first.`);
    return s;
  }

  app.post('/api/attempt', wrap(async (req, res) => {
    const { sessionCode, drawingId, sketchPng, childStrokes = [], difficulty } = req.body;
    const session = await sessionOr404(sessionCode);
    logs.checkId(drawingId);
    const diff = difficulty ?? session.difficulty;
    const started = Date.now();
    const { turn, error } = await firstAttempt(provider, { sketchPng, childStrokes, difficulty: diff });
    const latency = Date.now() - started;
    const base = `${drawingId}_r1`;
    await logs.appendLine(sessionCode, {
      type: 'turn',
      session_code: sessionCode,
      age_band: session.age_band,
      drawing_id: drawingId,
      round: 1,
      latency_ms: latency,
      provider: provider.name,
      difficulty: diff,
      sketch_png: await logs.savePng(sessionCode, `${base}_child.png`, sketchPng),
      robot_svg: await logs.saveSvg(sessionCode, `${base}_robot.svg`, turn.strokes),
      child_strokes: childStrokes,
      robot_guess: turn.guess,
      robot_mistake: turn.mistake,
      robot_question: turn.question,
      robot_thanks: turn.thanks,
      correction_mode: null,
      correction_text: null,
      fallback: !!turn.fallback,
      error: error || null,
    });
    res.json({ ...turn, round: 1, latencyMs: latency });
  }));

  app.post('/api/revise', wrap(async (req, res) => {
    const {
      sessionCode, drawingId, round, sketchPng, robotPng, correction = '', correctionMode,
      hasCircle = false, childRedrew = false, childStrokes = [], history = [], difficulty,
    } = req.body;
    const session = await sessionOr404(sessionCode);
    logs.checkId(drawingId);
    const r = Math.max(2, Math.min(MAX_ROUNDS, Number(round) || 2));
    if (correctionMode && !MODES.includes(correctionMode)) throw new Error('Unknown correction mode');
    const diff = difficulty ?? session.difficulty;
    const cleanCorrection = String(correction).slice(0, 500);
    const started = Date.now();
    const { turn, error } = await revise(provider, {
      sketchPng, robotPng, correction: cleanCorrection, history: history.slice(-6), round: r, maxRounds: MAX_ROUNDS,
      difficulty: diff, hasCircle, childRedrew, childStrokes,
    });
    const latency = Date.now() - started;
    const base = `${drawingId}_r${r}`;
    await logs.appendLine(sessionCode, {
      type: 'turn',
      session_code: sessionCode,
      age_band: session.age_band,
      drawing_id: drawingId,
      round: r,
      latency_ms: latency,
      provider: provider.name,
      difficulty: diff,
      sketch_png: await logs.savePng(sessionCode, `${base}_child.png`, sketchPng),
      robot_prev_png: await logs.savePng(sessionCode, `${base}_robot_prev_marked.png`, robotPng),
      robot_svg: await logs.saveSvg(sessionCode, `${base}_robot.svg`, turn.strokes),
      child_strokes: childStrokes,
      robot_guess: turn.guess,
      robot_mistake: turn.mistake,
      robot_question: turn.question,
      robot_thanks: turn.thanks,
      correction_mode: correctionMode || null,
      correction_text: cleanCorrection,
      has_circle: !!hasCircle,
      child_redrew: !!childRedrew,
      fallback: !!turn.fallback,
      error: error || null,
    });
    res.json({ ...turn, round: r, latencyMs: latency, lastRound: r >= MAX_ROUNDS });
  }));

  // Non-turn events: the child accepts ("You got it!"), or the observer types a note.
  app.post('/api/events', wrap(async (req, res) => {
    const { sessionCode, drawingId, round, type, note } = req.body;
    await sessionOr404(sessionCode);
    if (!['accepted', 'observer_note', 'gave_up'].includes(type)) throw new Error('Unknown event type');
    await logs.appendLine(sessionCode, {
      type,
      session_code: sessionCode,
      drawing_id: drawingId ? logs.checkId(drawingId) : null,
      round: Number(round) || null,
      child_accepted: type === 'accepted' ? true : type === 'gave_up' ? false : undefined,
      observer_note: type === 'observer_note' ? String(note || '').slice(0, 1000) : undefined,
    });
    res.json({ ok: true });
  }));

  app.get('/api/sessions/:code/export', wrap(async (req, res) => {
    await sessionOr404(req.params.code);
    res.setHeader('Content-Disposition', `attachment; filename="session-${req.params.code}.json"`);
    res.json(await logs.exportSession(req.params.code));
  }));

  app.delete('/api/sessions/:code', wrap(async (req, res) => {
    logs.checkCode(req.params.code);
    await logs.deleteSession(req.params.code);
    res.json({ ok: true });
  }));

  // In production, serve the built front end.
  const dist = path.resolve('dist');
  if ((process.env.NODE_ENV === 'production' || process.argv.includes('--serve-dist')) && fs.existsSync(dist)) {
    app.use(express.static(dist));
    app.get(/^(?!\/api).*/, (req, res) => res.sendFile(path.join(dist, 'index.html')));
  }
  return app;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.PORT) || 8787;
  let provider;
  try {
    provider = createProvider();
  } catch (e) {
    console.error(`\n${e.message}\nSee .env.example.\n`);
    process.exit(1);
  }
  createApp({ provider }).listen(port, '127.0.0.1', () => {
    console.log(`Robot server on http://localhost:${port}  (model: ${provider.name})`);
  });
}
