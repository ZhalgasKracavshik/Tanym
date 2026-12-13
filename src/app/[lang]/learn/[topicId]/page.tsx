import { LearnClient } from './LearnClient';

export default async function LearnPage({ params }: PageProps<'/[lang]/learn/[topicId]'>) {
  const { topicId } = await params;
  return <LearnClient topicId={topicId} />;
}
