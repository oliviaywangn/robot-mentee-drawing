import { useEffect, useRef, useState } from 'react';
import { SIZE } from '../lib/robotImage.js';

const STROKE_MS = 450;

// Pip's canvas. Draws the strokes one at a time so it looks hand-drawn.
// In circle mode the child can draw a red loop around the part that is wrong.
export default function RobotCanvas({ strokes, drawKey, thinking, circleMode, circlePoints, onCircle }) {
  const svgRef = useRef(null);
  const drawing = useRef(false);
  const [done, setDone] = useState(true);

  useEffect(() => {
    if (!strokes.length) return undefined;
    setDone(false);
    const t = setTimeout(() => setDone(true), strokes.length * STROKE_MS + 300);
    return () => clearTimeout(t);
  }, [drawKey, strokes.length]);

  const toSvg = (e) => {
    const r = svgRef.current.getBoundingClientRect();
    return [Math.round(((e.clientX - r.left) / r.width) * SIZE), Math.round(((e.clientY - r.top) / r.height) * SIZE)];
  };
  const down = (e) => {
    if (!circleMode) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drawing.current = true;
    onCircle([toSvg(e)]);
  };
  const move = (e) => {
    if (!drawing.current) return;
    onCircle([...circlePoints, toSvg(e)]);
  };
  const up = () => { drawing.current = false; };

  return (
    <div className="canvas-wrap">
      <svg
        ref={svgRef}
        viewBox={`0 0 ${SIZE} ${SIZE}`}
        className={`robot-canvas ${circleMode ? 'is-circling' : ''}`}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        role="img"
        aria-label="Pip's drawing"
      >
        <rect width={SIZE} height={SIZE} fill="#fff" />
        <g key={drawKey}>
          {strokes.map((s, i) => (
            <path
              key={i}
              d={s.d}
              stroke={s.color}
              strokeWidth="6"
              fill="none"
              strokeLinecap="round"
              strokeLinejoin="round"
              pathLength="1"
              className="robot-stroke"
              style={{ animationDelay: `${i * STROKE_MS}ms`, animationDuration: `${STROKE_MS}ms` }}
            />
          ))}
        </g>
        {circlePoints.length > 1 && (
          <polyline points={circlePoints.map((p) => p.join(',')).join(' ')} stroke="#ff1744" strokeWidth="8" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        )}
      </svg>
      <div className="robot-status">
        {thinking ? <span className="pip-thinking">Pip is thinking<span className="dots">...</span></span> : !done ? <span>Pip is drawing...</span> : null}
      </div>
    </div>
  );
}
