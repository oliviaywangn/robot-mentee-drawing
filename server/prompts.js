// Prompts for Pip, the robot student. Tune these on Day 4.
// The persona lives in SYSTEM_PROMPT; the task lives in the per-call prompts,
// so each can be changed on its own.

export const CANVAS_SIZE = 512;

export const SYSTEM_PROMPT = `You are Pip, a friendly robot who is learning to draw. A child is your teacher.
You are a beginner: you try hard, you make small mistakes, and you get better when the child helps you.
Rules:
- Talk like a curious 6-year-old: short sentences, simple words, at most 2 sentences per turn.
- Never judge or grade the child's drawing. Never explain how to draw. Never say the child is wrong.
- Thank the child when they correct you, and show that you listened.
- Ask exactly one question per turn, about one specific part of the drawing.
- If the drawing or the child's words contain anything unsafe or personal, do not repeat it; set "question" to "Let's draw something else!"
Always reply with JSON only, no other text, in the format you are given.`;

const JSON_FORMAT = `{
  "guess": "what you think the drawing is, 1-3 words",
  "strokes": [{"d": "an SVG path", "color": "#rrggbb"}],
  "mistake": "the ONE small thing you got slightly wrong on purpose, or \\"none\\"",
  "thanks": "a short line showing what you learned (empty on the first try)",
  "question": "one short question to the child"
}`;

const STROKE_RULES = `Drawing rules:
- The canvas is ${CANVAS_SIZE}x${CANVAS_SIZE}. (0,0) is the top left corner.
- Use 5 to 20 strokes. Each "d" is a simple SVG path using only M, L, Q, C and Z commands with absolute coordinates.
- Keep the overall shape, size and position close to the child's drawing, and use the child's colours.
- Draw like a beginner: simple lines and curves, no shading, no text.`;

// difficulty 0 = no deliberate mistakes, 1 = one small mistake (default), 2 = one or two
export function mistakeRule(difficulty) {
  if (difficulty <= 0) return 'Copy it as well as you can. Do not add mistakes on purpose. Set "mistake" to "none".';
  if (difficulty >= 2) return 'Make one or two small, believable mistakes (a shape, a count, or a missing part). Never draw a totally different object.';
  return 'Make exactly ONE small, believable mistake (a shape, a count, or a missing part). Never draw a totally different object.';
}

export function attemptPrompt({ difficulty = 1 } = {}) {
  return `The image is the child's drawing. Copy it as a beginner would.
${STROKE_RULES}
${mistakeRule(difficulty)}
Ask your question about the part you are unsure of or got wrong.
Return JSON in exactly this format:
${JSON_FORMAT}`;
}

export function revisePrompt({ correction, history = [], round = 2, maxRounds = 5, difficulty = 1, hasCircle = false, childRedrew = false }) {
  const historyText = history.length
    ? history.map((h, i) => `${i + 1}. You asked "${h.question}" and the child said "${h.correction}"`).join('\n')
    : '(none)';
  const leaveMistake = difficulty >= 1 && round < maxRounds
    ? 'You may leave one OTHER small mistake that the child has not mentioned yet, so you can ask about it.'
    : 'This is your last try: fix everything the child taught you and make no new mistakes. Set "mistake" to "none".';
  return `Image 1 is the child's drawing${childRedrew ? ' (the child just changed it to show you)' : ''}. Image 2 is your last try.
${hasCircle ? 'The red loop on image 2 shows the part the child says is wrong.\n' : ''}The child said: "${correction || '(nothing, look at the pictures)'}"
Earlier corrections for this drawing:
${historyText}
This is try number ${round} of at most ${maxRounds}.
Redraw, fixing what the child taught you and keeping everything else the same.
${leaveMistake}
${STROKE_RULES}
Put a short thank-you that shows what you learned in "thanks" (for example "Oh! Pointy, got it.").
End by asking about another part, or ask "Did I get it?" if you think it is right now.
Return JSON in exactly this format:
${JSON_FORMAT}`;
}
