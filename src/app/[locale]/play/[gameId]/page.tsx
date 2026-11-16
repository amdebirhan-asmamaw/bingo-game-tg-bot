"use client";

import React, { use } from "react";
import { LiveArenaView } from "@/features/games/components/live-arena-view";

interface PlayGamePageProps {
  params: Promise<{
    locale: string;
    gameId: string;
  }>;
}

export default function PlayGamePage({ params }: PlayGamePageProps) {
  const resolvedParams = use(params);

  return (
    <LiveArenaView
      sessionIdProp={resolvedParams.gameId}
      showBackButton={true}
    />
  );
}
