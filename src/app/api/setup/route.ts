/**
 * POST /api/setup
 *
 * This is the first API call in the flow. It receives the raw job description
 * and company information, splits them into overlapping chunks, embeds every
 * chunk into a vector using Ollama (nomic-embed-text), and stores everything in
 * ChromaDB under a newly generated session ID.
 *
 * After this call succeeds the client has a sessionId it can use to:
 *   a) Navigate to /interview/[sessionId]
 *   b) Include in every /api/chat request so the server knows which ChromaDB
 *      collection to retrieve context from.
 */

import { NextRequest, NextResponse } from 'next/server';
import { v4 as uuidv4 } from 'uuid';
import { createVectorStore, deleteAllSessions } from '@/lib/chromadb';
import type { SetupRequest, SetupResponse } from '@/types';

/**
 * Splits a long string into smaller overlapping chunks suitable for embedding.
 *
 * Why chunking?  Embedding models have a token limit (~512 tokens for
 * nomic-embed-text). If we tried to embed the whole JD as one piece, it would
 * be truncated and we'd lose the tail. Chunking also means similarity search
 * can return just the relevant paragraph rather than the entire document.
 *
 * Why overlap?  A sentence split across two chunk boundaries would be cut in
 * half. An 80-character overlap ensures no sentence is completely lost.
 *
 * @param text  - The raw string to chunk.
 * @param size  - Target chunk length in characters (default 600 ≈ ~120 tokens).
 * @param overlap - How many characters the end of one chunk shares with the
 *                  start of the next (default 80).
 */
function chunkText(text: string, size = 600, overlap = 80): string[] {
  const chunks: string[] = [];
  let i = 0;
  while (i < text.length) {
    chunks.push(text.slice(i, i + size));
    i += size - overlap; // advance by (size - overlap) so consecutive chunks share `overlap` chars
  }
  // Discard any chunks that are almost empty (e.g. trailing whitespace at end of doc).
  return chunks.filter((c) => c.trim().length > 20);
}

export async function POST(req: NextRequest) {
  try {
    const { jd, companyInfo }: SetupRequest = await req.json();

    if (!jd?.trim() || !companyInfo?.trim()) {
      return NextResponse.json<SetupResponse>(
        { sessionId: '', success: false, error: 'Job description and company information are required.' },
        { status: 400 }
      );
    }

    // Clear any stale collections from previous sessions before starting fresh.
    await deleteAllSessions();

    // Generate a UUID to uniquely identify this interview session.
    // It becomes the ChromaDB collection name and the URL segment for the chat page.
    const sessionId = uuidv4();

    // Prefix each section so retrieved chunks carry a label (e.g. "JOB DESCRIPTION:")
    // which helps the LLM understand which part of the context it's reading.
    const chunks = [
      ...chunkText(`JOB DESCRIPTION:\n${jd}`),
      ...chunkText(`COMPANY INFORMATION:\n${companyInfo}`),
    ];

    // Embed all chunks and persist them to ChromaDB. This is the slow step —
    // nomic-embed-text must run an inference pass for every chunk.
    await createVectorStore(sessionId, chunks);

    return NextResponse.json<SetupResponse>({ sessionId, success: true });
  } catch (err) {
    console.error('[setup]', err);
    return NextResponse.json<SetupResponse>(
      { sessionId: '', success: false, error: 'Failed to process documents. Is ChromaDB running?' },
      { status: 500 }
    );
  }
}
