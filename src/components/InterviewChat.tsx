/**
 * InterviewChat — the main chat interface for the mock interview.
 *
 * This is a CLIENT component ('use client') because it manages live React
 * state (messages, input value, loading spinner) and uses browser APIs
 * (scrollIntoView, event listeners).
 *
 * State design:
 *   messages      — the full conversation rendered on screen.
 *   questionCount — mirrors the server's count; drives the progress bar and
 *                   tells the server which mode (interview vs. feedback) to use.
 *   isComplete    — set to true after the server returns the final feedback.
 *                   Hides the input box and shows a "Start new" link.
 *   loading       — prevents double-submits and shows typing indicators.
 *
 * Why stateless server?
 *   The server does not store any conversation state. Instead, the full
 *   `messages` array is sent back on every call. This keeps the API simple
 *   (no DB, no sessions) at the cost of slightly larger request payloads.
 */

'use client';

import { useEffect, useRef, useState } from 'react';
import MessageBubble from './MessageBubble';
import type { Message } from '@/types';

interface Props {
  sessionId: string;
}

export default function InterviewChat({ sessionId }: Props) {
  const [messages, setMessages]           = useState<Message[]>([]);
  const [input, setInput]                 = useState('');
  const [questionCount, setQuestionCount] = useState(0);
  const [isComplete, setIsComplete]       = useState(false);
  const [loading, setLoading]             = useState(false);
  const [error, setError]                 = useState('');

  // Ref pointing to an invisible div at the bottom of the message list.
  // Scrolling it into view auto-scrolls the chat to the latest message.
  const bottomRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // On mount: fire an empty-message call to fetch the interviewer's opening
  // question. Empty message + empty history = "start the interview".
  useEffect(() => {
    sendMessage('', []);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Auto-scroll whenever the messages array grows.
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  /**
   * Core function that handles every chat turn.
   *
   * @param userText       - The candidate's answer. Empty string on the first call.
   * @param currentHistory - The conversation snapshot at the moment of sending.
   *                         We pass the snapshot (not the state directly) to avoid
   *                         React's async state closure gotcha.
   */
  async function sendMessage(userText: string, currentHistory: Message[], isFeedback = false) {
    setLoading(true);
    setError('');

    const updatedHistory = userText
      ? [...currentHistory, { role: 'user' as const, content: userText }]
      : currentHistory;

    if (userText) setMessages(updatedHistory);

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: userText,
          history: currentHistory,
          sessionId,
          isFeedback,
        }),
      });
      const data = await res.json();

      if (data.error && !data.message) {
        setError(data.error || 'Something went wrong.');
        return;
      }

      const assistantMsg: Message = { role: 'assistant', content: data.message };
      setMessages([...updatedHistory, assistantMsg]);
      if (!isFeedback) setQuestionCount((c) => c + (userText ? 1 : 0));
      setIsComplete(data.isComplete);
    } catch {
      setError('Connection error. Is the server running?');
    } finally {
      setLoading(false);
    }
  }

  function handleFinish() {
    sendMessage('', messages, true);
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const text = input.trim();
    if (!text || loading) return;
    setInput('');
    // Pass the current messages snapshot so sendMessage sees a stable array
    // regardless of any pending React re-renders.
    sendMessage(text, messages);
  }

  // Allow Enter to submit, Shift+Enter for a newline (standard chat UX).
  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit(e as unknown as React.FormEvent);
    }
  }

  return (
    <div className="flex flex-col h-screen bg-slate-950">

      {/* ── Header ─────────────────────────────────────────────────────────── */}
      <header className="flex items-center justify-between px-6 py-4 border-b border-slate-800 bg-slate-950">
        <div>
          <h1 className="text-white font-semibold text-lg">Mock Interview</h1>
          <p className="text-slate-400 text-xs mt-0.5">
            {isComplete
              ? 'Interview complete — see feedback below'
              : `Question ${questionCount + 1}`}
          </p>
        </div>

        {!isComplete && (
          <button
            onClick={handleFinish}
            disabled={loading || questionCount === 0}
            className="text-sm bg-slate-700 hover:bg-slate-600 disabled:opacity-40 text-white font-medium py-2 px-4 rounded-lg transition-colors"
          >
            Finish Interview
          </button>
        )}
      </header>

      {/* ── Message list ───────────────────────────────────────────────────── */}
      <div className="flex-1 overflow-y-auto px-4 py-6 space-y-4">

        {/* Loading indicator shown before the very first message arrives */}
        {messages.length === 0 && loading && (
          <div className="flex justify-start">
            <div className="bg-slate-800 border border-slate-700 rounded-2xl rounded-bl-sm px-5 py-3 text-slate-400 text-sm">
              <span className="animate-pulse">Interviewer is thinking…</span>
            </div>
          </div>
        )}

        {messages.map((msg, i) => (
          <MessageBubble key={i} message={msg} />
        ))}

        {/* Loading indicator between messages (waiting for next question) */}
        {loading && messages.length > 0 && (
          <div className="flex justify-start">
            <div className="bg-slate-800 border border-slate-700 rounded-2xl rounded-bl-sm px-5 py-3 text-slate-400 text-sm">
              <span className="animate-pulse">Thinking…</span>
            </div>
          </div>
        )}

        {error && (
          <p className="text-red-400 text-sm text-center bg-red-900/20 border border-red-700 rounded-lg px-4 py-2">
            {error}
          </p>
        )}

        {/* Invisible anchor element — scrolled into view after every new message */}
        <div ref={bottomRef} />
      </div>

      {/* ── Input area (hidden once the interview is complete) ─────────────── */}
      {!isComplete && (
        <form
          onSubmit={handleSubmit}
          className="px-4 py-4 border-t border-slate-800 bg-slate-950"
        >
          <div className="flex gap-3 items-end max-w-4xl mx-auto">
            <textarea
              ref={textareaRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              rows={3}
              disabled={loading}
              placeholder="Type your answer… (Enter to send, Shift+Enter for new line)"
              className="flex-1 bg-slate-800 border border-slate-700 rounded-xl px-4 py-3 text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none text-sm disabled:opacity-50"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              className="bg-blue-600 hover:bg-blue-500 disabled:bg-slate-700 disabled:text-slate-500 text-white font-semibold py-3 px-5 rounded-xl transition-colors h-[72px] shrink-0"
            >
              Send
            </button>
          </div>
        </form>
      )}

      {/* ── Post-interview footer ──────────────────────────────────────────── */}
      {isComplete && (
        <div className="px-4 py-4 border-t border-slate-800 bg-slate-950 text-center">
          <a
            href="/"
            className="inline-block bg-slate-700 hover:bg-slate-600 text-white font-semibold py-2 px-6 rounded-xl transition-colors text-sm"
          >
            Start a new interview
          </a>
        </div>
      )}
    </div>
  );
}
