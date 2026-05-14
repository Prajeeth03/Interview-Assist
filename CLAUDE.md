# Interview Assist — AI context

This file gives an AI assistant the context it needs to work on this project without having to re-derive everything from scratch.

---

## What this project does

A **mock interview trainer** web app. The user pastes a job description and company info, and an AI interviewer (running locally via Ollama) conducts a 6-question mock interview grounded in that specific JD, then gives structured feedback.

Everything runs locally — no cloud APIs, no API keys.

---

## Tech stack

| Layer | Technology |
|---|---|
| Frontend + API | Next.js 14 (App Router, TypeScript) |
| LLM | Qwen3:8b via Ollama, wrapped with LangChain's `ChatOllama` |
| Embeddings | nomic-embed-text via Ollama, wrapped with `OllamaEmbeddings` |
| Vector store | ChromaDB (local server, port 8000) via LangChain's `Chroma` adapter |
| Styling | Tailwind CSS |
| Session IDs | `uuid` v4 |

---

## Architecture: how a session works

```
1. User fills SetupForm → POST /api/setup
   ├── Chunks JD + company info (~600 chars, 80-char overlap)
   ├── Embeds every chunk with nomic-embed-text (Ollama)
   ├── Stores all (vector, text) pairs in ChromaDB collection "interview-{uuid}"
   └── Returns sessionId (UUID)

2. Browser navigates to /interview/[sessionId]
   └── InterviewChat mounts → calls POST /api/chat with empty message

3. Each chat turn → POST /api/chat
   ├── Embeds the candidate's answer as a query vector
   ├── Retrieves top-4 similar JD chunks from ChromaDB (RAG)
   ├── Injects chunks into system prompt via buildSystemPrompt()
   ├── Sends full conversation history to Qwen3:8b via ChatOllama
   ├── Strips <think>…</think> blocks from Qwen3's response
   └── Returns { message, questionCount, isComplete }

4. After 6 answers → isComplete = true
   ├── buildSystemPrompt() switches to feedback mode
   └── Model returns structured performance review
```

---

## Key files and responsibilities

```
src/lib/chromadb.ts   — createVectorStore(), retrieveContext(), deleteSession()
                        All ChromaDB operations. collectionName() derives the
                        collection name from the sessionId.

src/lib/llm.ts        — getChatModel() returns a configured ChatOllama instance.
                        stripThinking() removes <think> blocks from Qwen3 output.

src/lib/prompts.ts    — buildSystemPrompt(context, questionCount):
                        Returns the interview prompt (questionCount < TOTAL_QUESTIONS)
                        or the feedback prompt (questionCount >= TOTAL_QUESTIONS).
                        TOTAL_QUESTIONS is exported and read from .env.local.

src/app/api/setup/    — POST: chunks text, embeds it, stores in ChromaDB.
src/app/api/chat/     — POST: retrieves context, builds messages, invokes LLM.

src/components/
  SetupForm.tsx       — Landing page form. POSTs to /api/setup, redirects on success.
  InterviewChat.tsx   — Main chat UI. Manages messages[], questionCount, isComplete.
                        Stateless server: sends full history on every call.
  MessageBubble.tsx   — Single message bubble. User = right/blue, AI = left/dark.

src/types/index.ts    — Shared interfaces: Message, SetupRequest/Response, ChatRequest/Response.
```

---

## Important design decisions

### Stateless server
The server stores no session state. The full conversation `history: Message[]` is sent by the client on every `/api/chat` call. This keeps the API simple (no Redis, no in-memory store) at the cost of slightly larger request payloads.

### RAG (Retrieval-Augmented Generation)
Rather than injecting the entire JD into every prompt, we retrieve the 4 most semantically relevant chunks per turn. This keeps the context focused, avoids token waste, and works on long JDs that would otherwise overflow the context window.

### Qwen3 `<think>` stripping
Qwen3 models optionally output their chain-of-thought inside `<think>...</think>` tags before the final answer. `stripThinking()` in `src/lib/llm.ts` removes this so the user only sees the clean interviewer response.

### Client-side question counter
`questionCount` lives in React state in `InterviewChat.tsx` and is passed to the server on each call. The server returns the updated count. The client mirrors this count for the progress bar. The authoritative switch from interview → feedback mode happens server-side in `buildSystemPrompt()`.

---

## Environment variables (`.env.local`)

```
OLLAMA_URL=http://localhost:11434
CHAT_MODEL=qwen3:8b
EMBED_MODEL=nomic-embed-text
CHROMA_URL=http://localhost:8000
TOTAL_QUESTIONS=6
```

---

## Running the project

```bash
./run.sh          # starts Ollama, ChromaDB, and Next.js; handles model pulling
```

Or manually:
```bash
ollama serve
chroma run --path ./chroma-data --port 8000
npm run dev
```

---

## What not to change without care

- `TOTAL_QUESTIONS` — must match between `src/lib/prompts.ts` and the hardcoded constant in `src/components/InterviewChat.tsx` (used only for the progress bar display, not the actual cutoff).
- ChromaDB collection names (`collectionName()` in `chromadb.ts`) — must be alphanumeric; the UUID hyphens are stripped for this reason.
- The `history` array passed to `/api/chat` must be the snapshot *before* appending the user's current message — the server appends it internally. Sending the already-appended history would duplicate the last user message.

---

## Potential improvements (not yet built)

- Streaming responses (Next.js `ReadableStream` + `TextDecoder` on the client)
- Saving sessions to disk so interviews can be resumed
- Difficulty levels (junior / senior / staff)
- Resume upload and parsing alongside the JD
- Voice input/output via the Web Speech API
