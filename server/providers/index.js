import { createGemini } from './gemini.js';
import { createOpenRouter } from './openrouter.js';
import { createOllama } from './ollama.js';
import { createMock } from './mock.js';

export function createProvider(env = process.env) {
  const which = (env.PROVIDER || 'mock').toLowerCase();
  switch (which) {
    case 'gemini':
      return createGemini({ apiKey: env.GEMINI_API_KEY, model: env.GEMINI_MODEL || 'gemma-4-26b-a4b-it,gemma-4-31b-it' });
    case 'openrouter':
      if (!env.OPENROUTER_MODEL) throw new Error('OPENROUTER_MODEL is missing. Copy a model name from openrouter.ai into .env.');
      return createOpenRouter({ apiKey: env.OPENROUTER_API_KEY, model: env.OPENROUTER_MODEL });
    case 'ollama':
      return createOllama({ url: env.OLLAMA_URL || 'http://localhost:11434', model: env.OLLAMA_MODEL || 'qwen2.5vl:7b' });
    case 'mock':
      return createMock();
    default:
      throw new Error(`Unknown PROVIDER "${which}". Use gemini, openrouter, ollama or mock.`);
  }
}
