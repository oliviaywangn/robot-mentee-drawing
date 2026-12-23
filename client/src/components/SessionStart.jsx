import { useState } from 'react';
import { canListen } from '../lib/speech.js';

const MODE_LABELS = { text: 'Typing', voice: 'Talking (voice)', circle: 'Circling the wrong part', redraw: 'Changing their own drawing' };

// Filled in by the adult running the session. No names: a session code and an age band only.
export default function SessionStart({ config, onStart, error }) {
  const [code, setCode] = useState(`S${String(Date.now()).slice(-4)}`);
  const [ageBand, setAgeBand] = useState('');
  const [modes, setModes] = useState(['text', 'circle', 'redraw']);
  const [difficulty, setDifficulty] = useState(1);
  const [consent, setConsent] = useState(false);

  const toggle = (m) => setModes((ms) => (ms.includes(m) ? ms.filter((x) => x !== m) : [...ms, m]));
  const missing = [
    !/^[A-Za-z0-9_-]{1,32}$/.test(code) && 'a session code (letters, numbers, - or _)',
    !ageBand && 'an age band',
    !modes.length && 'at least one way to correct Pip',
    !consent && 'the agreement checkbox',
  ].filter(Boolean);
  const ready = missing.length === 0;

  return (
    <form className="session-start" onSubmit={(e) => { e.preventDefault(); if (ready) onStart({ sessionCode: code, ageBand, modes, difficulty }); }}>
      <h1>Teach Pip to draw</h1>
      <p className="muted">For the adult running the session. Model: {config?.provider || '...'}</p>

      <label>
        Session code (no names)
        <input value={code} onChange={(e) => setCode(e.target.value.trim())} maxLength={32} />
      </label>

      <label>
        Age band
        <select value={ageBand} onChange={(e) => setAgeBand(e.target.value)}>
          <option value="">Choose...</option>
          {(config?.ageBands || []).map((a) => <option key={a} value={a}>{a}</option>)}
        </select>
      </label>

      <fieldset>
        <legend>How the tester can correct Pip</legend>
        {Object.entries(MODE_LABELS).map(([m, label]) => (
          <label key={m} className="check">
            <input type="checkbox" checked={modes.includes(m)} onChange={() => toggle(m)} disabled={m === 'voice' && !canListen} />
            {label}
            {m === 'voice' && (canListen ? ' (Chrome sends audio to Google to transcribe it)' : ' (not supported in this browser)')}
          </label>
        ))}
      </fieldset>

      <label>
        Pip's mistakes
        <select value={difficulty} onChange={(e) => setDifficulty(Number(e.target.value))}>
          <option value={0}>None (copies as well as it can)</option>
          <option value={1}>One small mistake per try</option>
          <option value={2}>One or two mistakes per try</option>
        </select>
      </label>

      <label className="check">
        <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
        The tester agreed (and for a child: a parent agreed, is present, and the child said yes)
      </label>

      {error && <p className="error">{error}</p>}
      {!ready && <p className="muted">To start, fill in: {missing.join(', ')}.</p>}
      <button type="submit" className="big" disabled={!ready}>Start</button>
    </form>
  );
}
