// One robot turn: build the prompt, call the model, validate, retry once, fall back politely.
import { SYSTEM_PROMPT, attemptPrompt, revisePrompt } from './prompts.js';
import { parseTurn } from './parse.js';

export const FALLBACK_TURN = {
  guess: '',
  strokes: [],
  mistake: 'none',
  thanks: '',
  question: 'Hmm, my pencil broke. Can you show me again?',
  fallback: true,
};

async function askModel(provider, request, log = console) {
  let lastError;
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const text = await provider.generate(request);
      return { turn: parseTurn(text), raw: text };
    } catch (e) {
      lastError = e;
      log.warn?.(`[robot] try ${attempt} failed: ${e.message}`);
    }
  }
  return { turn: { ...FALLBACK_TURN }, error: lastError?.message || 'unknown error' };
}

const stripDataUrl = (s) => (typeof s === 'string' ? s.replace(/^data:image\/\w+;base64,/, '') : '');

export function firstAttempt(provider, { sketchPng, childStrokes, difficulty = 1 }) {
  return askModel(provider, {
    system: SYSTEM_PROMPT,
    prompt: attemptPrompt({ difficulty }),
    images: [stripDataUrl(sketchPng)],
    context: { round: 1, childStrokes, difficulty },
  });
}

export function revise(provider, { sketchPng, robotPng, correction, history, round, maxRounds, difficulty = 1, hasCircle, childRedrew, childStrokes }) {
  return askModel(provider, {
    system: SYSTEM_PROMPT,
    prompt: revisePrompt({ correction, history, round, maxRounds, difficulty, hasCircle, childRedrew }),
    images: [stripDataUrl(sketchPng), stripDataUrl(robotPng)].filter(Boolean),
    context: { round, childStrokes, difficulty, correction },
  });
}
