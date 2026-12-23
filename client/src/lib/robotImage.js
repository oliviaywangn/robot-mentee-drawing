// Renders the robot's strokes (plus an optional red correction loop) to a PNG data URL,
// so the model can see its own last try and where the child circled.
export const SIZE = 512;

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export function robotSvgString(strokes, circlePoints) {
  const paths = strokes
    .map((s) => `<path d="${esc(s.d)}" stroke="${esc(s.color)}" stroke-width="6" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`)
    .join('');
  const loop = circlePoints?.length > 1
    ? `<polyline points="${circlePoints.map((p) => p.join(',')).join(' ')}" stroke="#ff1744" stroke-width="8" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`
    : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SIZE} ${SIZE}" width="${SIZE}" height="${SIZE}"><rect width="100%" height="100%" fill="white"/>${paths}${loop}</svg>`;
}

export function robotPng(strokes, circlePoints) {
  const svg = robotSvgString(strokes, circlePoints);
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = SIZE;
      c.height = SIZE;
      c.getContext('2d').drawImage(img, 0, 0);
      resolve(c.toDataURL('image/png'));
    };
    img.onerror = () => reject(new Error('Could not render the robot drawing'));
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  });
}
