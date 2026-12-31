import { NextRequest, NextResponse } from "next/server";
import { getSectionState, setSectionState } from "@/lib/db";
import { broadcastStateUpdate } from "@/lib/eventBus";
import { PHASE_TYPES, type PhaseType } from "@/types/tournament";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

interface GotoBody {
  stepId?: string;
  phase?: PhaseType;
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as GotoBody;
    const seq = getSectionState("sequence");

    let targetStep = body.stepId
      ? seq.steps.find((s) => s.id === body.stepId)
      : undefined;

    if (!targetStep && body.phase) {
      targetStep =
        seq.steps.find((s) => s.phase === body.phase && s.enabled) ??
        seq.steps.find((s) => s.phase === body.phase);
    }

    if (targetStep) {
      const updated = setSectionState("sequence", {
        ...seq,
        activeStepId: targetStep.id,
        activePhase: targetStep.phase,
      });
      broadcastStateUpdate("sequence", updated, "sequence_change");
      return NextResponse.json(updated);
    }

    if (body.phase && (PHASE_TYPES as readonly string[]).includes(body.phase)) {
      const updated = setSectionState("sequence", {
        ...seq,
        activePhase: body.phase,
      });
      broadcastStateUpdate("sequence", updated, "sequence_change");
      return NextResponse.json(updated);
    }

    return NextResponse.json(
      { error: "Valid stepId or phase is required" },
      { status: 400 }
    );
  } catch (error) {
    console.error("[POST /api/sequence/goto] Error:", error);
    return NextResponse.json(
      { error: "Failed to jump to sequence step" },
      { status: 500 }
    );
  }
}
