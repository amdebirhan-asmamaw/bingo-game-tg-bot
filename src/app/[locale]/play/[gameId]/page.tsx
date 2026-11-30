import { LiveArenaView } from "@/features/games/components/live-arena-view";

interface PlayGamePageProps {
  params: Promise<{ locale: string; gameId: string }>;
}

// Server component: resolves the route param, the client boundary is LiveArenaView.
export default async function PlayGamePage({ params }: PlayGamePageProps) {
  const { gameId } = await params;
  return <LiveArenaView sessionIdProp={gameId} showBackButton />;
}
