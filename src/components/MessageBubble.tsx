import ReactMarkdown from 'react-markdown';
import type { Message } from '@/types';

interface Props {
  message: Message;
}

export default function MessageBubble({ message }: Props) {
  const isUser = message.role === 'user';

  return (
    <div className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}>
      <div
        className={`max-w-[80%] rounded-2xl px-5 py-3 text-sm leading-relaxed ${
          isUser
            ? 'bg-blue-600 text-white rounded-br-sm whitespace-pre-wrap'
            : 'bg-slate-800 text-slate-100 rounded-bl-sm border border-slate-700'
        }`}
      >
        {!isUser && (
          <span className="block text-xs font-semibold text-slate-400 mb-1">Interviewer</span>
        )}
        {isUser ? (
          message.content
        ) : (
          <ReactMarkdown
            components={{
              h2: ({ children }) => (
                <h2 className="text-white font-semibold text-base mt-4 mb-1 first:mt-0">{children}</h2>
              ),
              ul: ({ children }) => <ul className="list-disc list-inside space-y-1 my-1">{children}</ul>,
              li: ({ children }) => <li className="text-slate-200">{children}</li>,
              p:  ({ children }) => <p className="mb-2 last:mb-0">{children}</p>,
              strong: ({ children }) => <strong className="text-white font-semibold">{children}</strong>,
            }}
          >
            {message.content}
          </ReactMarkdown>
        )}
      </div>
    </div>
  );
}
