# Teach Pip to draw

A web demo where a child draws, an AI "robot student" called Pip tries to copy the drawing,
and the child teaches Pip by correcting its mistakes. It is a working prototype of the
**mentee condition**: the robot is the learner and the child is the teacher.

Pip copies each drawing as a few simple strokes, makes one small mistake on purpose, and asks
one question. The child corrects it by typing, talking, circling the wrong part, or changing
their own drawing. Pip redraws, for up to 5 tries per drawing. Every turn is logged for later analysis.

## Quick start

You need [Node.js](https://nodejs.org) 20 or newer.

```bash
npm install
cp .env.example .env        # Windows PowerShell: copy .env.example .env
npm run dev
```

Open http://localhost:5173. With the default `PROVIDER=mock`, Pip needs no AI and no key: it
traces your strokes and leaves one out, so you can try the whole loop straight away.

## Choosing a model

Set `PROVIDER` in `.env` and fill in that provider's lines. Only the backend talks to the model,
so your key never reaches the browser. Never commit `.env`.

| PROVIDER | What it is | Cost | Data |
| --- | --- | --- | --- |
| `mock` | No AI. Traces the child's strokes. | Free | Stays on your laptop |
| `gemini` | Google AI Studio, default model `gemma-4-26b-a4b-it` (open Gemma 4) | Free tier with rate limits | Free tier inputs are used to improve Google's products |
| `openrouter` | Many hosted open models; free ones end in `:free` | Free models: 50 requests a day without credits | Depends on the model's host |
| `ollama` | An open vision model running on your own computer | Free | Stays on your laptop |

Check a model works before a session (Day 0 test):

```bash
npm run try-model -- path/to/a-drawing.png
```

**Ollama setup:** install [Ollama](https://ollama.com), run `ollama pull qwen2.5vl:7b`, and set
`PROVIDER=ollama`. It needs about 16 GB of RAM on an Apple Silicon Mac, or an NVIDIA GPU with 8 GB or more.

If Google answers "high demand" (503), the server waits and retries, then tries the next model listed in `GEMINI_MODEL` (comma-separated). You can add a Gemini Flash model there as a backup; check the exact name in Google AI Studio.

Model names and free limits change often. Check the provider's site if a model name is rejected.

**Use `ollama` (or a paid tier that does not train on inputs) for any session with a child.**

## Running a session

1. The adult fills in the start screen: a session code (no names), an age band, which correction
   modes to allow, and how many mistakes Pip makes. Tick that the tester (and a parent) agreed.
2. The tester draws and presses **Show Pip!**
3. Pip draws its copy stroke by stroke and asks a question. The tester corrects it, then presses
   **Try again, Pip**, or presses **You got it!** to finish the drawing.
4. Open **Adult panel** to type observer notes, export the session, or delete it if a parent asks.

Voice input uses the browser's speech recognition. In Chrome that sends audio to Google, so it is
off by default. Only turn it on for a child if the parent agreed.

## What is logged

Each session gets a folder `logs/<session_code>/` (ignored by git) with:

- `session.json`: age band, correction modes, mistake setting, model
- `turns.jsonl`: one line per turn or event
- `D1_r1_child.png`, `D1_r1_robot.svg`, `D1_r2_robot_prev_marked.png` ...: what each side drew

Main fields in `turns.jsonl`: `drawing_id`, `round`, `latency_ms`, `child_strokes`, `robot_guess`,
`robot_mistake`, `robot_question`, `robot_thanks`, `correction_mode` (voice, text, circle, redraw),
`correction_text`, `has_circle`, `child_redrew`, `fallback`, plus `accepted`, `gave_up` and
`observer_note` events. No names, faces or audio are stored.

Summarise all sessions:

```bash
npm run summarize
```

## Project layout

```
client/                 React front end (Vite)
  src/App.jsx           The teaching loop
  src/components/       Child canvas, Pip's canvas, session start screen
  src/lib/              API calls, speech, rendering Pip's drawing to PNG
server/
  index.js              Express API: sessions, attempt, revise, events, export, delete
  prompts.js            Pip's persona and task prompts (tune these on Day 4)
  robot.js              One robot turn: call the model, validate, retry, fall back
  parse.js              Turns the model's reply into safe SVG strokes
  logger.js             Session logs on disk
  providers/            gemini, openrouter, ollama, mock
scripts/                try-model and summarize-logs
test/                   Tests (npm test)
```

## Other commands

```bash
npm test        # parser and API tests, using the mock model
npm start       # build the front end and serve everything from http://localhost:8787
```

## Next steps (Day 4)

- Tune `server/prompts.js` so mistakes are small and fixable and Pip never sounds like a teacher.
- Try each mistake setting with adult testers first.
- Pilot only with a parent present and their consent, and keep children's sessions on `ollama`.
