# Interview Assist

An AI-powered mock interview trainer that runs entirely on your machine — no API keys, no internet, no cost per token. Paste a job description and company information, and a personalised AI interviewer asks you contextually grounded questions, then gives you structured feedback when you're ready.

---

## How it works

```
You paste JD + company info
        │
        ▼
  /api/setup chunks the text into ~600-char pieces,
  embeds each chunk via nomic-embed-text (Ollama),
  and stores them in ChromaDB under a session UUID.
        │
        ▼
  You are redirected to /interview/[sessionId]
        │
        ▼
  For each question turn:
    1. Your answer is used as a search query against ChromaDB
       → retrieves the 4 most relevant JD/company chunks (RAG)
    2. Those chunks + full conversation history are injected into
       the system prompt sent to Qwen3:8b (Ollama)
    3. The model generates the next interview question
        │
        ▼
  When you click "Finish Interview":
    → Structured feedback: Overall Performance / Strengths /
      Areas for Improvement / Tips for the Real Interview
```

---

## Prerequisites

| Requirement | Install |
|---|---|
| Node.js ≥ 18 | https://nodejs.org |
| Python 3 | https://python.org |
| Ollama | https://ollama.com |

---

## Quick start

```bash
# Clone the repo, then:
cp .env.local.example .env.local
./run.sh
```

The startup script handles everything automatically:
- Checks Node, Python, Ollama are installed
- Installs `node_modules` if missing
- Starts `ollama serve` if it isn't already running
- Pulls `qwen3:8b` and `nomic-embed-text` if not yet downloaded
- Installs the `chromadb` Python package if missing
- Starts the ChromaDB server on port 8000
- Starts the Next.js dev server on port 3000

Then open **http://localhost:3000**.

> **Note:** On macOS, if `chroma` is not found, add it to your PATH:
> ```bash
> echo 'export PATH="$HOME/Library/Python/3.9/bin:$PATH"' >> ~/.zshrc
> source ~/.zshrc
> ```

---

## Manual start (if you prefer)

```bash
# Terminal 1 — Ollama
ollama serve
ollama pull qwen3:8b
ollama pull nomic-embed-text

# Terminal 2 — ChromaDB
pip install chromadb
chroma run --path ./chroma-data --port 8000

# Terminal 3 — Next.js
npm install
npm run dev
```

---

## Configuration

Copy `.env.local.example` to `.env.local` and adjust if needed:

| Variable | Default | What it does |
|---|---|---|
| `OLLAMA_URL` | `http://localhost:11434` | Ollama server address |
| `CHAT_MODEL` | `qwen3:8b` | Model used for interview questions and feedback |
| `EMBED_MODEL` | `nomic-embed-text` | Model used to create text embeddings for ChromaDB |
| `CHROMA_URL` | `http://localhost:8000` | ChromaDB server address |

To use a larger model (better quality, slower):
```
CHAT_MODEL=qwen3:14b
```

---

## Project structure

```
src/
├── app/
│   ├── page.tsx                        # Setup page (paste JD + company info)
│   ├── interview/[sessionId]/page.tsx  # Interview chat page
│   └── api/
│       ├── setup/route.ts              # Chunks + embeds JD into ChromaDB
│       └── chat/route.ts               # RAG + LLM: next question or feedback
├── components/
│   ├── SetupForm.tsx                   # Landing page form
│   ├── InterviewChat.tsx               # Chat UI with state management
│   └── MessageBubble.tsx               # Single message bubble (markdown-aware)
├── lib/
│   ├── chromadb.ts                     # Vector store helpers (embed, retrieve, delete)
│   ├── llm.ts                          # ChatOllama setup + thinking mode disabled
│   └── prompts.ts                      # System prompt builder (interview vs. feedback mode)
└── types/
    └── index.ts                        # Shared TypeScript interfaces
```

---

## Libraries used

### Next.js 14
Full-stack React framework. We use the **App Router** with server-side page components and `'use client'` components for interactive chat. The API routes (`/app/api/*/route.ts`) run as Node.js serverless functions — they handle LLM and ChromaDB calls without needing a separate backend process.

### LangChain (`langchain`, `@langchain/core`, `@langchain/ollama`, `@langchain/community`)
LangChain is a framework for building LLM applications. We use three parts:
- **`@langchain/ollama` → `ChatOllama`** — sends structured message arrays (SystemMessage / HumanMessage / AIMessage) to a local Ollama model and returns a typed response.
- **`@langchain/ollama` → `OllamaEmbeddings`** — converts text into float vectors using a local embedding model (nomic-embed-text).
- **`@langchain/community` → `Chroma`** — LangChain's adapter for ChromaDB.

### Ollama
A local LLM runtime. It downloads models once and exposes a REST API at `localhost:11434`. We use two models:
- **`qwen3:8b`** — an 8-billion-parameter instruction-tuned chat model by Alibaba. Used for generating interview questions and feedback.
- **`nomic-embed-text`** — a 137M-parameter embedding model. Used to convert text chunks into vectors.

### ChromaDB
An open-source vector database. Stores each chunk of the JD/company info as `(vector, text, metadata)`. At chat time, the candidate's answer is embedded and ChromaDB returns the 4 most similar stored chunks (cosine similarity). Those chunks are injected into the LLM's system prompt so questions are grounded in the actual JD.

### Tailwind CSS
Utility-first CSS framework. All styling is done with Tailwind class names directly in JSX.

### `react-markdown`
Renders the structured feedback (headings, bullet points, bold text) as proper HTML instead of raw markdown syntax.

### `uuid`
Generates a UUID for each interview session. The UUID becomes the ChromaDB collection name and the URL segment (`/interview/[sessionId]`).

---

## RAG explained simply

**Without RAG:** You'd have to paste the entire JD and company info into every single LLM request — wasting tokens and hitting context limits on long JDs.

**With RAG:** The JD is pre-processed and stored as searchable vectors. Each question turn retrieves only the 4 most relevant paragraphs and gives those to the model. The model gets focused, relevant context rather than noise.

---

## Troubleshooting

| Symptom | Fix |
|---|---|
| "Is ChromaDB running?" error | Run `chroma run --path ./chroma-data` in a separate terminal |
| "Is Ollama running?" error | Run `ollama serve` in a separate terminal |
| `chroma: command not found` | Add `$HOME/Library/Python/3.9/bin` to your PATH (see Quick start) |
| First question takes 30+ seconds | Normal on first run — Qwen3:8b needs to load into memory |
