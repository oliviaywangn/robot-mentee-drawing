// Mock provider: no AI, no key. It traces the child's own strokes (simplified and a bit
// wobbly) and leaves one stroke out on purpose, so the whole teaching loop can be tried offline.

function simplify(points, step) {
  if (points.length <= 2) return points;
  const out = [points[0]];
  for (let i = step; i < points.length - 1; i += step) out.push(points[i]);
  out.push(points[points.length - 1]);
  return out;
}

function wobble(v, seed, amount) {
  return Math.round((v + Math.sin(seed * 12.9898) * amount) * 10) / 10;
}

function toPath(points, seed, amount) {
  return points
    .map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${wobble(x, seed + i, amount)} ${wobble(y, seed + i * 7, amount)}`)
    .join(' ');
}

export function createMock() {
  return {
    name: 'mock',
    async generate({ context }) {
      await new Promise((r) => setTimeout(r, 600));
      const childStrokes = (context.childStrokes || []).filter((s) => !s.erase && s.points?.length);
      const round = context.round || 1;
      const strokes = childStrokes.map((s, i) => ({
        d: toPath(simplify(s.points, 4), i + round, round === 1 ? 6 : 3),
        color: s.color || '#222222',
      }));
      if (strokes.length === 0) strokes.push({ d: 'M200 256 Q256 180 312 256 Q256 332 200 256 Z', color: '#222222' });
      const leaveOut = round === 1 && strokes.length > 1 && context.difficulty > 0;
      const shown = leaveOut ? strokes.slice(0, -1) : strokes;
      return JSON.stringify({
        guess: 'a drawing',
        strokes: shown,
        mistake: leaveOut ? 'left out the last part' : 'none',
        thanks: round === 1 ? '' : `Oh! ${context.correction ? 'I listened. ' : ''}Let me try again.`,
        question: leaveOut ? 'I think I missed a part. What did I forget?' : 'Did I get it?',
      });
    },
  };
}
