// ─── Shared TypeScript interfaces used across API routes and React components ──

/** A single turn in the chat conversation. */
export interface Message {
  role: 'user' | 'assistant'; // 'user' = candidate, 'assistant' = AI interviewer
  content: string;
}

// ─── /api/setup ───────────────────────────────────────────────────────────────

/** Body sent by SetupForm when the user clicks "Start Mock Interview". */
export interface SetupRequest {
  jd: string;          // full job description text
  companyInfo: string; // company overview, values, culture notes
}

/** Response from /api/setup. sessionId is used as the URL param for the interview page. */
export interface SetupResponse {
  sessionId: string; // UUID that identifies this candidate's ChromaDB collection
  success: boolean;
  error?: string;
}

// ─── /api/chat ────────────────────────────────────────────────────────────────

/** Body sent on every chat turn by InterviewChat. */
export interface ChatRequest {
  message: string;       // the candidate's answer (empty string on the very first call to get Q1)
  history: Message[];    // full conversation so far, sent back each time (stateless server)
  sessionId: string;     // which ChromaDB collection to retrieve context from
  isFeedback: boolean;   // true when the user clicks "Finish Interview" to trigger feedback mode
}

/** Response from /api/chat. */
export interface ChatResponse {
  message: string;      // the interviewer's next question, or the final feedback block
  isComplete: boolean;  // true once the user has requested feedback
  error?: string;
}
