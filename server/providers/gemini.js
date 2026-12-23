// Google AI Studio / Gemini API (also serves open Gemma models such as gemma-4-26b-a4b-it).
// GEMINI_MODEL may list several models, comma-separated. When one is overloaded (503) or
// rate limited (429), we wait briefly, retry, then move on to the next model in the list.
const BASE = 'https://generativelanguage.googleapis.com/v1beta/models';
const BUSY = new Set([429, 500, 503]);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

class BusyError extends Error {}

export function createGemini({ apiKey, model, log = console }) {
  if (!apiKey) throw new Error('GEMINI_API_KEY is missing. Add it to your .env file.');
  const models = String(model).split(',').map((m) => m.trim()).filter(Boolean);
  const mergeSystem = new Set(); // models that reject systemInstruction; we inline it instead

  async function callOnce(m, { system, prompt, images }) {
    const inline = mergeSystem.has(m);
    const parts = [{ text: inline ? `${system}\n\n${prompt}` : prompt }];
    for (const data of images) parts.push({ inline_data: { mime_type: 'image/png', data } });
    const body = {
      contents: [{ role: 'user', parts }],
      generationConfig: { temperature: 0.7, maxOutputTokens: 4096 },
    };
    if (!inline) body.systemInstruction = { parts: [{ text: system }] };
    const res = await fetch(`${BASE}/${encodeURIComponent(m)}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify(body),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      const msg = json?.error?.message || res.statusText;
      if (!inline && res.status === 400 && /system/i.test(msg)) {
        mergeSystem.add(m);
        return callOnce(m, { system, prompt, images });
      }
      const err = BUSY.has(res.status) ? new BusyError(`${m} busy (${res.status}): ${msg}`) : new Error(`Gemini API error ${res.status} (${m}): ${msg}`);
      throw err;
    }
    const out = (json.candidates?.[0]?.content?.parts || [])
      .filter((p) => typeof p.text === 'string' && !p.thought)
      .map((p) => p.text)
      .join('');
    if (!out) throw new Error(`Gemini API returned no text (${m})`);
    return out;
  }

  return {
    name: `gemini:${models.join(',')}`,
    async generate(request) {
      let lastError;
      for (const m of models) {
        for (const wait of [0, 1500, 4000]) {
          if (wait) await sleep(wait);
          try {
            return await callOnce(m, request);
          } catch (e) {
            lastError = e;
            if (!(e instanceof BusyError)) throw e;
            log.warn?.(`[gemini] ${e.message.slice(0, 120)}`);
          }
        }
      }
      throw new Error(`All Gemini models are busy right now. Try again in a minute, or add another model to GEMINI_MODEL. Last error: ${lastError?.message}`);
    },
  };
}
