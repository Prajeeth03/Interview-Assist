/**
 * chromadb.ts — Vector store helpers
 *
 * ChromaDB is a local vector database. We use it to store the job description
 * and company information as numerical vectors (embeddings) so that, at chat
 * time, we can retrieve only the most relevant chunks for each question —
 * this is the "Retrieval" step in RAG (Retrieval-Augmented Generation).
 *
 * Each interview session gets its own isolated ChromaDB collection so that
 * multiple sessions never mix context.
 */

import { Chroma } from '@langchain/community/vectorstores/chroma';
import { OllamaEmbeddings } from '@langchain/ollama';
import { ChromaClient } from 'chromadb';

// Read connection settings from .env.local with sensible defaults.
const CHROMA_URL = process.env.CHROMA_URL || 'http://localhost:8000';
const EMBED_MODEL = process.env.EMBED_MODEL || 'nomic-embed-text';
const OLLAMA_URL  = process.env.OLLAMA_URL  || 'http://localhost:11434';

/**
 * Returns an OllamaEmbeddings instance.
 * OllamaEmbeddings calls the local Ollama server to turn a piece of text into
 * a fixed-size float vector. nomic-embed-text is a lightweight 137M-param model
 * designed specifically for creating embeddings (not chat).
 */
function getEmbeddings() {
  return new OllamaEmbeddings({
    model: EMBED_MODEL, // nomic-embed-text by default
    baseUrl: OLLAMA_URL,
  });
}

/**
 * Derives a ChromaDB collection name from the session UUID.
 * ChromaDB collection names must be alphanumeric, so we strip the hyphens from
 * the UUID and prepend a fixed prefix to avoid collisions with other collections.
 */
export function collectionName(sessionId: string) {
  return `interview-${sessionId.replace(/-/g, '')}`;
}

/**
 * Embeds an array of text chunks and writes them into a new ChromaDB collection.
 * Called once during setup after the JD and company info have been chunked.
 *
 * Chroma.fromTexts() handles:
 *   1. Calling getEmbeddings() on every chunk in parallel.
 *   2. Creating the collection in ChromaDB (or replacing it if it already exists).
 *   3. Storing each (embedding, text, metadata) triple.
 */
export async function createVectorStore(sessionId: string, texts: string[]) {
  const embeddings = getEmbeddings();
  return Chroma.fromTexts(
    texts,
    texts.map((_, i) => ({ chunk: i })), // metadata: just the index
    embeddings,
    { collectionName: collectionName(sessionId), url: CHROMA_URL }
  );
}

/**
 * Finds the k text chunks most semantically similar to `query` and returns
 * them joined as a single string. This is what gets injected into the system
 * prompt so the LLM only sees the relevant slice of the JD/company info.
 *
 * similaritySearch() works by:
 *   1. Embedding `query` into a vector.
 *   2. Computing cosine similarity against every stored chunk vector.
 *   3. Returning the top-k matches.
 */
export async function retrieveContext(sessionId: string, query: string, k = 4): Promise<string> {
  const embeddings = getEmbeddings();
  const store = new Chroma(embeddings, {
    collectionName: collectionName(sessionId),
    url: CHROMA_URL,
  });
  const docs = await store.similaritySearch(query, k);
  return docs.map((d) => d.pageContent).join('\n\n');
}

/**
 * Deletes the ChromaDB collection for a session.
 * Not called automatically — available for manual cleanup or future use.
 */
export async function deleteSession(sessionId: string) {
  const client = new ChromaClient({ path: CHROMA_URL });
  try {
    await client.deleteCollection({ name: collectionName(sessionId) });
  } catch {
    // silently ignore — collection may already be gone
  }
}

/**
 * Deletes all interview-* collections from ChromaDB.
 * Called at the start of each new setup so stale session data doesn't accumulate.
 */
export async function deleteAllSessions() {
  const client = new ChromaClient({ path: CHROMA_URL });
  const collections = await client.listCollections();
  await Promise.all(
    collections
      .filter((c) => (typeof c === 'string' ? c : c.name).startsWith('interview-'))
      .map((c) => client.deleteCollection({ name: typeof c === 'string' ? c : c.name }).catch(() => {}))
  );
}
