// Session logs: logs/<session_code>/turns.jsonl plus PNG / SVG files next to it.
// No names, faces or audio are stored.
import fs from 'node:fs/promises';
import path from 'node:path';
import { CANVAS_SIZE } from './prompts.js';

export const LOG_ROOT = path.resolve(process.env.LOG_DIR || 'logs');
const CODE_RE = /^[A-Za-z0-9_-]{1,32}$/;
const ID_RE = /^[A-Za-z0-9_-]{1,32}$/;

export function checkCode(code) {
  if (!CODE_RE.test(code || '')) throw new Error('Session code must be 1-32 letters, numbers, - or _');
  return code;
}
export function checkId(id) {
  if (!ID_RE.test(id || '')) throw new Error('Bad drawing id');
  return id;
}

const dirFor = (code) => path.join(LOG_ROOT, checkCode(code));

export async function createSession(info) {
  const dir = dirFor(info.session_code);
  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(path.join(dir, 'session.json'), JSON.stringify({ ...info, created_at: new Date().toISOString() }, null, 2));
}

export async function readSession(code) {
  try {
    return JSON.parse(await fs.readFile(path.join(dirFor(code), 'session.json'), 'utf8'));
  } catch {
    return null;
  }
}

export async function savePng(code, name, dataUrlOrB64) {
  if (!dataUrlOrB64) return null;
  const b64 = dataUrlOrB64.replace(/^data:image\/\w+;base64,/, '');
  await fs.writeFile(path.join(dirFor(code), name), Buffer.from(b64, 'base64'));
  return name;
}

export function strokesToSvg(strokes) {
  const paths = strokes
    .map((s) => `<path d="${s.d}" stroke="${s.color}" stroke-width="6" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`)
    .join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${CANVAS_SIZE} ${CANVAS_SIZE}" width="${CANVAS_SIZE}" height="${CANVAS_SIZE}"><rect width="100%" height="100%" fill="white"/>${paths}</svg>`;
}

export async function saveSvg(code, name, strokes) {
  if (!strokes?.length) return null;
  await fs.writeFile(path.join(dirFor(code), name), strokesToSvg(strokes));
  return name;
}

export async function appendLine(code, record) {
  const line = JSON.stringify({ timestamp: new Date().toISOString(), ...record });
  await fs.appendFile(path.join(dirFor(code), 'turns.jsonl'), line + '\n');
}

export async function readLines(code) {
  try {
    const text = await fs.readFile(path.join(dirFor(code), 'turns.jsonl'), 'utf8');
    return text.split('\n').filter(Boolean).map((l) => JSON.parse(l));
  } catch {
    return [];
  }
}

export async function exportSession(code) {
  const dir = dirFor(code);
  const files = {};
  for (const name of await fs.readdir(dir)) {
    if (name.endsWith('.png') || name.endsWith('.svg')) {
      files[name] = (await fs.readFile(path.join(dir, name))).toString('base64');
    }
  }
  return { session: await readSession(code), turns: await readLines(code), files };
}

export async function deleteSession(code) {
  await fs.rm(dirFor(code), { recursive: true, force: true });
}
