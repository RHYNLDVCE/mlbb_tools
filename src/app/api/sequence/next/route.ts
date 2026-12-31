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
    const nextStep =
      currentIdx === -1
        ? enabledSteps[0]
        : enabledSteps[(currentIdx + 1) % enabledSteps.length];

    const updated = setSectionState("sequence", {
      ...seq,
      activeStepId: nextStep.id,
      activePhase: nextStep.phase,
    });

    broadcastStateUpdate("sequence", updated, "sequence_change");
    return NextResponse.json(updated);
  } catch (error) {
    console.error("[POST /api/sequence/next] Error:", error);
    return NextResponse.json(
      { error: "Failed to advance sequence" },
      { status: 500 }
    );
  }
}
