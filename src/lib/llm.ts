/**
 * llm.ts — Language model setup
 *
 * ChatOllama is LangChain's wrapper around Ollama's chat API. It formats
 * messages as a conversation (system / human / ai turns) and returns a
 * structured response object rather than raw text.
 *
 * We use Qwen3:8b — a 8-billion parameter instruction-tuned model that runs
 * entirely on-device via Ollama. No API keys or internet required.
 */

import { ChatOllama } from '@langchain/ollama';

const OLLAMA_URL  = process.env.OLLAMA_URL  || 'http://localhost:11434';
const CHAT_MODEL  = process.env.CHAT_MODEL  || 'qwen3:8b';

/**
 * Creates and returns a configured ChatOllama instance.
 *
 * temperature: 0.7  — A value between 0 and 1. Lower = more deterministic and
 *   factual; higher = more creative and varied. 0.7 keeps interview questions
 *   natural without being repetitive.
 *
 * numCtx: 8192  — The context window size in tokens. Qwen3:8b supports up to
 *   32k but 8192 is enough for a full interview + JD context while keeping
 *   memory usage reasonable.
 */
export function getChatModel() {
  return new ChatOllama({
    model: CHAT_MODEL,
    baseUrl: OLLAMA_URL,
    temperature: 0.7,
    numCtx: 8192,
    think: false,
  });
}

/**
 * Strips Qwen3's chain-of-thought reasoning blocks before showing the response
 * to the user. When Qwen3's "thinking" mode is active, the model wraps its
 * internal reasoning inside <think>...</think> tags before writing the final
 * answer. We discard that block — users should only see the interviewer's words.
 */
export function stripThinking(text: string): string {
  // Remove complete <think>...</think> blocks first.
  let result = text.replace(/<think>[\s\S]*?<\/think>/gi, '');
  // Remove any unclosed <think> block — Qwen3 sometimes omits the closing tag.
  result = result.replace(/<think>[\s\S]*/gi, '');
  return result.trim();
}
