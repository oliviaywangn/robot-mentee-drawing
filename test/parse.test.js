import { test } from 'node:test';
import assert from 'node:assert/strict';
import { extractJson, parseTurn, ParseError } from '../server/parse.js';

test('extracts JSON from fenced reply with chatter', () => {
  const t = 'Sure!\n```json\n{"guess":"house","strokes":[{"d":"M0 0 L10 10","color":"red"}],"question":"Is the roof pointy?"}\n```';
  assert.equal(extractJson(t).guess, 'house');
});

test('handles braces inside strings', () => {
  assert.equal(extractJson('{"a":"x } y","b":1}').b, 1);
});

test('drops unsafe paths and keeps good ones', () => {
  const turn = parseTurn(JSON.stringify({
    guess: 'cat',
    strokes: [
      { d: 'M10 10 L100 100', color: '#ff0000' },
      { d: '<script>alert(1)</script>', color: '#000' },
      { d: 'M0 0 L9999 -9999', color: 'javascript:1' },
    ],
    question: 'How many legs?',
  }));
  assert.equal(turn.strokes.length, 2);
  assert.equal(turn.strokes[1].color, '#222222');
  assert.match(turn.strokes[1].d, /563\.2/); // clamped to the canvas margin
});

test('rejects replies with no usable strokes', () => {
  assert.throws(() => parseTurn('{"strokes":[]}'), ParseError);
  assert.throws(() => parseTurn('no json here'), ParseError);
});

test('defaults the question', () => {
  assert.equal(parseTurn('{"strokes":["M1 1 L2 2"]}').question, 'Did I get it?');
});
