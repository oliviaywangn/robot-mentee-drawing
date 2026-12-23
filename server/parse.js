// Turns a model's text reply into a safe, validated robot turn.
import { CANVAS_SIZE } from './prompts.js';

const PATH_OK = /^[MLHVCSQTAZmlhvcsqtaz0-9eE.,\s-]+$/;
const HEX = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;
const NAMED = {
  black: '#222222', red: '#e53935', blue: '#1e88e5', green: '#43a047', yellow: '#fdd835',
  orange: '#fb8c00', purple: '#8e24aa', brown: '#6d4c41', pink: '#ec407a', gray: '#757575', grey: '#757575',
};
const MAX_STROKES = 40;
const MAX_PATH_LEN = 4000;

export class ParseError extends Error {}

// Pull the first {...} JSON object out of a reply that may include code fences or chatter.
export function extractJson(text) {
  if (typeof text !== 'string') throw new ParseError('Model reply was not text');
  const cleaned = text.replace(/```(?:json)?/gi, '');
  const start = cleaned.indexOf('{');
  if (start === -1) throw new ParseError('No JSON object in model reply');
  let depth = 0, inStr = false, esc = false;
  for (let i = start; i < cleaned.length; i++) {
    const ch = cleaned[i];
    if (inStr) {
      if (esc) esc = false;
      else if (ch === '\\') esc = true;
      else if (ch === '"') inStr = false;
      continue;
    }
    if (ch === '"') inStr = true;
    else if (ch === '{') depth++;
    else if (ch === '}' && --depth === 0) {
      try { return JSON.parse(cleaned.slice(start, i + 1)); }
      catch (e) { throw new ParseError(`Bad JSON from model: ${e.message}`); }
    }
  }
  throw new ParseError('Unclosed JSON object in model reply');
}

function cleanColor(c) {
  if (typeof c !== 'string') return '#222222';
  const s = c.trim().toLowerCase();
  if (HEX.test(s)) return s;
  return NAMED[s] || '#222222';
}

function cleanText(s, max = 200) {
  if (typeof s !== 'string') return '';
  return s.replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, max);
}

// Keep path numbers inside a small margin around the canvas so nothing flies off screen.
function clampPath(d) {
  const lo = -CANVAS_SIZE * 0.1, hi = CANVAS_SIZE * 1.1;
  return d.replace(/-?\d*\.?\d+(?:e-?\d+)?/gi, (n) => {
    const v = Math.min(hi, Math.max(lo, Number(n)));
    return String(Math.round(v * 10) / 10);
  });
}

export function validateTurn(raw) {
  if (!raw || typeof raw !== 'object') throw new ParseError('Reply is not an object');
  const strokesIn = Array.isArray(raw.strokes) ? raw.strokes : [];
  const strokes = [];
  for (const s of strokesIn.slice(0, MAX_STROKES)) {
    const d = typeof s === 'string' ? s : s?.d;
    if (typeof d !== 'string') continue;
    const trimmed = d.trim();
    if (!trimmed || trimmed.length > MAX_PATH_LEN || !PATH_OK.test(trimmed) || !/^[Mm]/.test(trimmed)) continue;
    strokes.push({ d: clampPath(trimmed), color: cleanColor(s?.color) });
  }
  if (strokes.length === 0) throw new ParseError('No usable strokes in reply');
  const question = cleanText(raw.question) || 'Did I get it?';
  return {
    guess: cleanText(raw.guess, 40) || 'something',
    strokes,
    mistake: cleanText(raw.mistake) || 'none',
    thanks: cleanText(raw.thanks),
    question,
  };
}

export function parseTurn(text) {
  return validateTurn(extractJson(text));
}
