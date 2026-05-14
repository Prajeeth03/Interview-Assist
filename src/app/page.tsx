import SetupForm from '@/components/SetupForm';

export default function HomePage() {
  return (
    <main className="min-h-screen bg-slate-950 flex items-start justify-center py-16 px-4">
      <div className="w-full max-w-2xl">
        <div className="mb-10 text-center">
          <h1 className="text-3xl font-bold text-white mb-2">Interview Assist</h1>
          <p className="text-slate-400 text-sm">
            Paste the job description and company info — your AI interviewer will conduct a
            personalised mock interview and give you feedback.
          </p>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-8">
          <SetupForm />
        </div>

        <p className="text-center text-slate-600 text-xs mt-6">
          Requires Ollama (qwen3:8b + nomic-embed-text) and ChromaDB running locally.
        </p>
      </div>
    </main>
  );
}
