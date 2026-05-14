/**
 * SetupForm — the landing page form.
 *
 * Collects the job description and company information from the user, POSTs
 * them to /api/setup (which chunks and embeds them into ChromaDB), then
 * navigates to /interview/[sessionId] on success.
 *
 * All state is local — no global store needed because the session ID returned
 * by the API is encoded directly in the URL, making it shareable and
 * bookmark-friendly.
 */

'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

export default function SetupForm() {
  const router = useRouter();

  // Controlled inputs — React owns the textarea values.
  const [jd, setJd] = useState('');
  const [companyInfo, setCompanyInfo] = useState('');

  // UI state
  const [loading, setLoading] = useState(false); // true while waiting for /api/setup
  const [error, setError] = useState('');        // displayed below the form on failure

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');

    if (jd.trim().length < 100) {
      setError('Job description is too short. Please paste the full job description (at least 100 characters).');
      return;
    }
    if (companyInfo.trim().length < 50) {
      setError('Company information is too short. Please add more detail (at least 50 characters).');
      return;
    }

    setLoading(true);

    try {
      const res = await fetch('/api/setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jd, companyInfo }),
      });
      const data = await res.json();

      if (!data.success) {
        setError(data.error || 'Setup failed.');
        return;
      }

      // Navigate to the interview page. The sessionId in the URL tells
      // InterviewChat which ChromaDB collection to query.
      router.push(`/interview/${data.sessionId}`);
    } catch {
      setError('Failed to connect to the server.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div>
        <label className="block text-sm font-medium text-slate-300 mb-2">
          Job Description
        </label>
        <textarea
          value={jd}
          onChange={(e) => setJd(e.target.value)}
          rows={10}
          required
          placeholder="Paste the full job description here…"
          className="w-full bg-slate-800 border border-slate-700 rounded-lg px-4 py-3 text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none text-sm"
        />
      </div>

      <div>
        <label className="block text-sm font-medium text-slate-300 mb-2">
          Company Information
        </label>
        <textarea
          value={companyInfo}
          onChange={(e) => setCompanyInfo(e.target.value)}
          rows={6}
          required
          placeholder="Paste company overview, values, mission, recent news, culture notes…"
          className="w-full bg-slate-800 border border-slate-700 rounded-lg px-4 py-3 text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none text-sm"
        />
      </div>

      {error && (
        <p className="text-red-400 text-sm bg-red-900/20 border border-red-700 rounded-lg px-4 py-3">
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={loading}
        className="w-full bg-blue-600 hover:bg-blue-500 disabled:bg-slate-700 disabled:text-slate-500 text-white font-semibold py-3 px-6 rounded-lg transition-colors"
      >
        {loading ? 'Preparing your interview…' : 'Start Mock Interview'}
      </button>
    </form>
  );
}
