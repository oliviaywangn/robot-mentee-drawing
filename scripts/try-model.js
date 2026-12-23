// Day 0 check: send one drawing to the model and print what it says.
// Usage: npm run try-model -- path/to/drawing.png
import 'dotenv/config';
import fs from 'node:fs';
import { createProvider } from '../server/providers/index.js';
import { firstAttempt } from '../server/robot.js';

const file = process.argv[2];
if (!file) {
  console.error('Usage: npm run try-model -- path/to/drawing.png');
  process.exit(1);
}
const provider = createProvider();
console.log(`Model: ${provider.name}\nSending ${file} ...`);
const sketchPng = fs.readFileSync(file).toString('base64');
const started = Date.now();
const { turn, error } = await firstAttempt(provider, { sketchPng, childStrokes: [], difficulty: 1 });
console.log(`\nTook ${((Date.now() - started) / 1000).toFixed(1)} s`);
if (error) console.log(`Error: ${error}`);
console.log(`Guess:    ${turn.guess}\nMistake:  ${turn.mistake}\nQuestion: ${turn.question}\nStrokes:  ${turn.strokes.length}`);
