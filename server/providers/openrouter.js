// OpenRouter: one OpenAI-style API for many hosted open models. Free models end in ":free".
const URL = 'https://openrouter.ai/api/v1/chat/completions';

export function createOpenRouter({ apiKey, model }) {
  if (!apiKey) throw new Error('OPENROUTER_API_KEY is missing. Add it to your .env file.');
  return {
    name: `openrouter:${model}`,
    async generate({ system, prompt, images }) {
      const content = [{ type: 'text', text: prompt }];
      for (const data of images) content.push({ type: 'image_url', image_url: { url: `data:image/png;base64,${data}` } });
      const res = await fetch(URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
          'X-Title': 'Robot mentee drawing demo',
        },
        body: JSON.stringify({
          model,
          temperature: 0.7,
          max_tokens: 4096,
          messages: [{ role: 'system', content: system }, { role: 'user', content }],
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(`OpenRouter error ${res.status}: ${json?.error?.message || res.statusText}`);
      const out = json.choices?.[0]?.message?.content;
      if (!out) throw new Error('OpenRouter returned no text');
      return typeof out === 'string' ? out : out.map((p) => p.text || '').join('');
    },
  };
}
