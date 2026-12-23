// Ollama: runs an open vision model on this computer. Nothing leaves the laptop.
export function createOllama({ url, model }) {
  return {
    name: `ollama:${model}`,
    async generate({ system, prompt, images }) {
      let res;
      try {
        res = await fetch(`${url.replace(/\/$/, '')}/api/chat`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            model,
            stream: false,
            format: 'json',
            options: { temperature: 0.7 },
            messages: [{ role: 'system', content: system }, { role: 'user', content: prompt, images }],
          }),
        });
      } catch (e) {
        throw new Error(`Could not reach Ollama at ${url}. Is the Ollama app running? (${e.message})`);
      }
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(`Ollama error ${res.status}: ${json?.error || res.statusText}`);
      const out = json.message?.content;
      if (!out) throw new Error('Ollama returned no text');
      return out;
    },
  };
}
