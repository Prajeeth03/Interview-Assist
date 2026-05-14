/**
 * POST /api/chat
 *
 * This is the core RAG (Retrieval-Augmented Generation) endpoint. Every time
 * the candidate sends an answer — or the page loads and needs the first question
 * — this route:
 *
 *   1. RETRIEVE  — Searches ChromaDB for the JD/company chunks most relevant to
 *                  the candidate's latest message.
 *   2. AUGMENT   — Injects those chunks into the system prompt alongside the
 *                  full conversation history.
 *   3. GENERATE  — Sends everything to Qwen3:8b via Ollama and returns the
 *                  next interviewer question (or the final feedback block).
 *
 * The server is intentionally stateless — the client sends the full message
 * history on every request, so no session state needs to be stored server-side.
 */

import { NextRequest, NextResponse } from 'next/server';
import { HumanMessage, SystemMessage, AIMessage } from '@langchain/core/messages';
import { getChatModel, stripThinking } from '@/lib/llm';
import { retrieveContext } from '@/lib/chromadb';
import { buildSystemPrompt } from '@/lib/prompts';
import type { ChatRequest, ChatResponse, Message } from '@/types';

export async function POST(req: NextRequest) {
  try {
    const { message, history, sessionId, isFeedback }: ChatRequest = await req.json();

    // Skip RAG retrieval in feedback phase — context isn't used in the feedback prompt.
    const context = isFeedback
      ? ''
      : await retrieveContext(sessionId, message || 'job requirements responsibilities skills experience');

    const systemPrompt = buildSystemPrompt(context, isFeedback);
    const model = getChatModel();

    // LangChain expects messages as typed objects, not plain strings.
    // SystemMessage  → the hidden instruction block (never shown to the user).
    // HumanMessage   → candidate turn.
    // AIMessage      → interviewer turn.
    const langchainMessages = [
      new SystemMessage(systemPrompt),
      // Replay the full history so the model has conversation context.
      ...history.map((m: Message) =>
        m.role === 'user' ? new HumanMessage(m.content) : new AIMessage(m.content)
      ),
    ];

    // Append the candidate's latest answer (if this isn't the opening turn).
    if (message) langchainMessages.push(new HumanMessage(message));

    const response = await Promise.race([
      model.invoke(langchainMessages),
      new Promise((_, reject) =>
        setTimeout(() => reject(new Error('LLM request timed out after 120s')), 120_000)
      ),
    ]) as Awaited<ReturnType<typeof model.invoke>>;
    const raw = response.content as string;

    // Qwen3 may prepend a <think>…</think> reasoning block. Strip it so the
    // user only sees the clean interviewer response.
    const assistantMessage = stripThinking(raw);

    return NextResponse.json<ChatResponse>({
      message: assistantMessage,
      isComplete: isFeedback,
    });
  } catch (err) {
    console.error('[chat]', err);
    return NextResponse.json<ChatResponse>(
      {
        message: 'Something went wrong. Is Ollama running with qwen3:8b?',
        isComplete: false,
        questionCount: 0,
        error: String(err),
      },
      { status: 500 }
    );
  }
}
