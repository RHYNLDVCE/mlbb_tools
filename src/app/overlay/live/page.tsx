"use client";

import React, { useEffect, useState } from "react";
import { DraftOverlay } from "@/components/overlays/DraftOverlay";
import { HighlightOverlay } from "@/components/overlays/HighlightOverlay";
import { MvpOverlay } from "@/components/overlays/MvpOverlay";
import { PostDraftOverlay } from "@/components/overlays/PostDraftOverlay";
import { PostGameOverlay } from "@/components/overlays/PostGameOverlay";
import { ScheduleOverlay } from "@/components/overlays/ScheduleOverlay";
import { ScoreboardOverlay } from "@/components/overlays/ScoreboardOverlay";
import { UpcomingOverlay } from "@/components/overlays/UpcomingOverlay";
import { useRealtimeState } from "@/hooks/useRealtimeState";
import type { FullState, PhaseType } from "@/types/tournament";

function renderPhaseOverlay(phase: PhaseType, state: FullState) {
  switch (phase) {
    case "draft":
      return <DraftOverlay data={state.draft} />;
    case "postdraft":
      return <PostDraftOverlay data={state.postdraft} />;
    case "scoreboard":
      return <ScoreboardOverlay data={state.scoreboard} />;
    case "postgame":
      return <PostGameOverlay data={state.postgame} />;
    case "mvp":
      return <MvpOverlay data={state.mvp} />;
    case "highlight":
      return <HighlightOverlay data={state.highlight} />;
    case "upcoming":
      return <UpcomingOverlay data={state.upcoming} />;
    case "schedule":
      return <ScheduleOverlay data={state.schedule} />;
    default:
      return null;
  }
}

export default function LiveBroadcastOverlayPage() {
  const { state } = useRealtimeState();
  const activePhase: PhaseType = state?.sequence.activePhase ?? "upcoming";

  const [renderedPhase, setRenderedPhase] = useState<PhaseType>(activePhase);
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    if (activePhase === renderedPhase) return;

    setVisible(false);
    const swapTimer = setTimeout(() => {
      setRenderedPhase(activePhase);
      setVisible(true);
    }, 280);

    return () => clearTimeout(swapTimer);
  }, [activePhase, renderedPhase]);

  if (!state) {
    return <div className="h-screen w-screen bg-transparent" />;
  }

  return (
    <div
      className={`h-screen w-screen overflow-hidden bg-transparent transition-opacity duration-300 ease-in-out ${
        visible ? "opacity-100" : "opacity-0"
      }`}
    >
      {renderPhaseOverlay(renderedPhase, state)}
    </div>
  );
}
