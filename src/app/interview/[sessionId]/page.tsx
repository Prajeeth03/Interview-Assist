import InterviewChat from '@/components/InterviewChat';

interface Props {
  params: { sessionId: string };
}

export default function InterviewPage({ params }: Props) {
  return <InterviewChat sessionId={params.sessionId} />;
}
