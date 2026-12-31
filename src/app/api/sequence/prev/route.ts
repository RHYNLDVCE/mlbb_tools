import { NextResponse } from "next/server";
import { getSectionState, setSectionState } from "@/lib/db";
import { broadcastStateUpdate } from "@/lib/eventBus";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST() {
  try {
    const seq = getSectionState("sequence");
    const enabledSteps = seq.steps.filter((s) => s.enabled);

    if (enabledSteps.length === 0) {
      return NextResponse.json(seq);
    }

    const currentIdx = enabledSteps.findIndex((s) => s.id === seq.activeStepId);
    const prevStep =
      currentIdx === -1
        ? enabledSteps[enabledSteps.length - 1]
        : enabledSteps[
            (currentIdx - 1 + enabledSteps.length) % enabledSteps.length
          ];

    const updated = setSectionState("sequence", {
      ...seq,
      activeStepId: prevStep.id,
      activePhase: prevStep.phase,
    });

    broadcastStateUpdate("sequence", updated, "sequence_change");
    return NextResponse.json(updated);
  } catch (error) {
    console.error("[POST /api/sequence/prev] Error:", error);
    return NextResponse.json(
      { error: "Failed to go to previous sequence step" },
      { status: 500 }
    );
  }
}
