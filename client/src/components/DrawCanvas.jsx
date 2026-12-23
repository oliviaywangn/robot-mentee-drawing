import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';

export const SIZE = 512;
export const COLORS = ['#222222', '#e53935', '#1e88e5', '#43a047', '#fdd835', '#fb8c00', '#8e24aa', '#6d4c41'];
const BRUSH = 10;
const ERASER = 32;

// The child's canvas. Strokes are kept as data ({color, width, erase, points}) so they can
// be replayed and logged, and drawn onto a 512x512 canvas that is scaled to fit the screen.
const DrawCanvas = forwardRef(function DrawCanvas({ disabled = false, onChange }, ref) {
  const canvasRef = useRef(null);
  const [strokes, setStrokes] = useState([]);
  const current = useRef(null);
  const [color, setColor] = useState(COLORS[0]);
  const [erasing, setErasing] = useState(false);

  const paint = useCallback((list) => {
    const ctx = canvasRef.current.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, SIZE, SIZE);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const s of list) {
      ctx.strokeStyle = s.erase ? '#ffffff' : s.color;
      ctx.lineWidth = s.width;
      ctx.beginPath();
      s.points.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
      if (s.points.length === 1) ctx.lineTo(s.points[0][0] + 0.1, s.points[0][1]);
      ctx.stroke();
    }
  }, []);

  useEffect(() => paint(strokes), [strokes, paint]);

  useImperativeHandle(ref, () => ({
    exportPng: () => canvasRef.current.toDataURL('image/png'),
    getStrokes: () => strokes,
    isEmpty: () => strokes.filter((s) => !s.erase).length === 0,
    clear: () => setStrokes([]),
  }), [strokes]);

  const toCanvas = (e) => {
    const r = canvasRef.current.getBoundingClientRect();
    return [
      Math.round(((e.clientX - r.left) / r.width) * SIZE),
      Math.round(((e.clientY - r.top) / r.height) * SIZE),
    ];
  };

  const down = (e) => {
    if (disabled) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    current.current = { color, width: erasing ? ERASER : BRUSH, erase: erasing, points: [toCanvas(e)] };
    paint([...strokes, current.current]);
  };
  const move = (e) => {
    if (!current.current) return;
    current.current.points.push(toCanvas(e));
    paint([...strokes, current.current]);
  };
  const up = () => {
    if (!current.current) return;
    const next = [...strokes, current.current];
    current.current = null;
    setStrokes(next);
    onChange?.(next);
  };

  const undo = () => {
    const next = strokes.slice(0, -1);
    setStrokes(next);
    onChange?.(next);
  };
  const clear = () => {
    setStrokes([]);
    onChange?.([]);
  };

  return (
    <div className="canvas-wrap">
      <canvas
        ref={canvasRef}
        width={SIZE}
        height={SIZE}
        className={`draw-canvas ${disabled ? 'is-disabled' : ''}`}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        aria-label="Your drawing"
      />
      <div className="toolbar">
        {COLORS.map((c) => (
          <button
            key={c}
            type="button"
            className={`swatch ${!erasing && color === c ? 'is-active' : ''}`}
            style={{ background: c }}
            onClick={() => { setColor(c); setErasing(false); }}
            aria-label={`Colour ${c}`}
            disabled={disabled}
          />
        ))}
        <button type="button" className={`tool ${erasing ? 'is-active' : ''}`} onClick={() => setErasing(true)} disabled={disabled}>Eraser</button>
        <button type="button" className="tool" onClick={undo} disabled={disabled || !strokes.length}>Undo</button>
        <button type="button" className="tool" onClick={clear} disabled={disabled || !strokes.length}>Clear</button>
      </div>
    </div>
  );
});

export default DrawCanvas;
