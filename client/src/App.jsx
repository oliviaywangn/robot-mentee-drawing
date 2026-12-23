import { useEffect, useRef, useState } from 'react';
import DrawCanvas from './components/DrawCanvas.jsx';
import RobotCanvas from './components/RobotCanvas.jsx';
import SessionStart from './components/SessionStart.jsx';
import { api } from './lib/api.js';
import { canListen, canSpeak, listen, speak } from './lib/speech.js';
import { robotPng } from './lib/robotImage.js';

// phases: draw -> thinking -> teach -> (thinking -> teach)* -> done
export default function App() {
  const [config, setConfig] = useState(null);
  const [session, setSession] = useState(null);
  const [error, setError] = useState('');

  const [phase, setPhase] = useState('draw');
  const [drawingNum, setDrawingNum] = useState(1);
  const [round, setRound] = useState(0);
  const [robot, setRobot] = useState({ strokes: [], question: '', thanks: '' });
  const [drawKey, setDrawKey] = useState(0);
  const [history, setHistory] = useState([]);
  const [messages, setMessages] = useState([]);

  const [text, setText] = useState('');
  const [usedVoice, setUsedVoice] = useState(false);
  const [listening, setListening] = useState(false);
  const [circleMode, setCircleMode] = useState(false);
  const [circlePoints, setCirclePoints] = useState([]);
  const [childChanged, setChildChanged] = useState(false);
  const [talk, setTalk] = useState(true);
  const [lastRound, setLastRound] = useState(false);

  const [note, setNote] = useState('');
  const [showObserver, setShowObserver] = useState(false);

  const canvasRef = useRef(null);
  const recRef = useRef(null);
  const drawingId = `D${drawingNum}`;
  const modes = session?.modes || [];

  useEffect(() => { api.config().then(setConfig).catch((e) => setError(e.message)); }, []);

  const say = (who, line) => {
    if (!line) return;
    setMessages((m) => [...m, { who, line }]);
    if (who === 'pip' && talk) speak(line);
  };

  const start = async (info) => {
    try {
      setError('');
      setSession(await api.startSession(info));
      say('pip', "Hi! I'm Pip. I'm learning to draw. Can you draw something and show me?");
    } catch (e) { setError(e.message); }
  };

  const showRobot = async () => {
    if (canvasRef.current.isEmpty()) return;
    setPhase('thinking');
    setError('');
    try {
      const turn = await api.attempt({
        sessionCode: session.session_code,
        drawingId,
        sketchPng: canvasRef.current.exportPng(),
        childStrokes: canvasRef.current.getStrokes(),
      });
      applyTurn(turn);
    } catch (e) {
      setError(e.message);
      setPhase('draw');
    }
  };

  const applyTurn = (turn) => {
    setRound(turn.round);
    setLastRound(!!turn.lastRound);
    if (!turn.fallback) {
      setRobot(turn);
      setDrawKey((k) => k + 1);
    }
    if (turn.thanks) say('pip', turn.thanks);
    say('pip', turn.question);
    setText('');
    setUsedVoice(false);
    setCircleMode(false);
    setCirclePoints([]);
    setChildChanged(false);
    setPhase('teach');
  };

  const sendCorrection = async () => {
    const hasCircle = circlePoints.length > 1;
    if (!text.trim() && !hasCircle && !childChanged) return;
    const correctionMode = usedVoice && text.trim() ? 'voice' : text.trim() ? 'text' : hasCircle ? 'circle' : 'redraw';
    say('child', text.trim() || (hasCircle ? '(circled a part)' : '(changed the drawing)'));
    setPhase('thinking');
    try {
      const turn = await api.revise({
        sessionCode: session.session_code,
        drawingId,
        round: round + 1,
        sketchPng: canvasRef.current.exportPng(),
        robotPng: await robotPng(robot.strokes, hasCircle ? circlePoints : null),
        correction: text.trim(),
        correctionMode,
        hasCircle,
        childRedrew: childChanged,
        childStrokes: canvasRef.current.getStrokes(),
        history,
      });
      setHistory((h) => [...h, { question: robot.question, correction: text.trim() || correctionMode }]);
      applyTurn(turn);
    } catch (e) {
      setError(e.message);
      setPhase('teach');
    }
  };

  const finish = async (accepted) => {
    await api.event({ sessionCode: session.session_code, drawingId, round, type: accepted ? 'accepted' : 'gave_up' }).catch(() => {});
    say('pip', accepted ? 'Yay! Thank you for teaching me!' : 'Thanks for helping me practise!');
    setPhase('done');
  };

  const newDrawing = () => {
    canvasRef.current.clear();
    setRobot({ strokes: [], question: '', thanks: '' });
    setHistory([]);
    setRound(0);
    setLastRound(false);
    setDrawingNum((n) => n + 1);
    setPhase('draw');
    say('pip', 'Can you draw something new for me?');
  };

  const toggleListen = () => {
    if (listening) { recRef.current?.stop(); return; }
    setListening(true);
    recRef.current = listen({
      onText: (t) => { setText(t); setUsedVoice(true); },
      onEnd: () => setListening(false),
      onError: (err) => { setListening(false); setError(`Voice: ${err}`); },
    });
  };

  const addNote = async () => {
    if (!note.trim()) return;
    await api.event({ sessionCode: session.session_code, drawingId, round, type: 'observer_note', note }).catch((e) => setError(e.message));
    setNote('');
  };

  const deleteSession = async () => {
    if (!window.confirm(`Delete every drawing and log for session ${session.session_code}? This cannot be undone.`)) return;
    await api.deleteSession(session.session_code);
    window.location.reload();
  };

  if (!session) return <SessionStart config={config} onStart={start} error={error} />;

  const teaching = phase === 'teach';
  const canSend = teaching && (text.trim() || circlePoints.length > 1 || childChanged);

  return (
    <div className="app">
      <header>
        <h1>Teach Pip to draw</h1>
        <div className="header-right">
          {canSpeak && (
            <label className="check small"><input type="checkbox" checked={talk} onChange={(e) => setTalk(e.target.checked)} /> Pip talks</label>
          )}
          <button type="button" className="link" onClick={() => setShowObserver((s) => !s)}>Adult panel</button>
        </div>
      </header>

      <main className="boards">
        <section className="board">
          <h2>Your drawing</h2>
          <DrawCanvas
            ref={canvasRef}
            disabled={phase === 'thinking' || phase === 'done' || (teaching && !modes.includes('redraw'))}
            onChange={() => { if (phase === 'teach') setChildChanged(true); }}
          />
          {phase === 'draw' && <button type="button" className="big" onClick={showRobot}>Show Pip!</button>}
        </section>

        <section className="board">
          <h2>Pip's drawing {round > 0 && <span className="muted">try {round}</span>}</h2>
          <RobotCanvas
            strokes={robot.strokes}
            drawKey={drawKey}
            thinking={phase === 'thinking'}
            circleMode={circleMode}
            circlePoints={circlePoints}
            onCircle={setCirclePoints}
          />
          {teaching && modes.includes('circle') && (
            <button type="button" className={`tool ${circleMode ? 'is-active' : ''}`} onClick={() => { setCircleMode((c) => !c); setCirclePoints([]); }}>
              {circleMode ? 'Done circling' : 'Circle the wrong part'}
            </button>
          )}
        </section>
      </main>

      <section className="chat">
        <ol className="messages">
          {messages.slice(-6).map((m, i) => <li key={i} className={m.who}>{m.who === 'pip' ? 'Pip: ' : 'You: '}{m.line}</li>)}
        </ol>

        {teaching && (
          <div className="reply">
            {(modes.includes('text') || modes.includes('voice')) && (
              <input
                value={text}
                onChange={(e) => { setText(e.target.value); setUsedVoice(false); }}
                onKeyDown={(e) => { if (e.key === 'Enter') sendCorrection(); }}
                placeholder="Tell Pip what to fix"
                readOnly={!modes.includes('text')}
              />
            )}
            {modes.includes('voice') && canListen && (
              <button type="button" className={`tool ${listening ? 'is-active' : ''}`} onClick={toggleListen}>{listening ? 'Stop' : 'Talk'}</button>
            )}
            <button type="button" className="big" onClick={sendCorrection} disabled={!canSend || lastRound}>Try again, Pip</button>
            <button type="button" className="big yes" onClick={() => finish(true)}>You got it!</button>
            {lastRound && <button type="button" className="tool" onClick={() => finish(false)}>Let's stop here</button>}
          </div>
        )}
        {phase === 'done' && <button type="button" className="big" onClick={newDrawing}>Draw something new</button>}
        {error && <p className="error">{error}</p>}
      </section>

      {showObserver && (
        <aside className="observer">
          <h2>Adult panel</h2>
          <p className="muted">Session {session.session_code} · {session.age_band} · drawing {drawingId}, try {round} · {config?.provider}</p>
          <div className="reply">
            <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Observer note (what you saw)" onKeyDown={(e) => { if (e.key === 'Enter') addNote(); }} />
            <button type="button" className="tool" onClick={addNote}>Save note</button>
          </div>
          <p>
            <a href={api.exportUrl(session.session_code)} download>Export session</a>
            {' · '}
            <button type="button" className="link danger" onClick={deleteSession}>Delete session</button>
          </p>
        </aside>
      )}
    </div>
  );
}
