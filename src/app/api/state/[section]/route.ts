import { NextRequest, NextResponse } from "next/server";
import {
  getSectionState,
  isValidSection,
  resetSectionState,
  setSectionState,
} from "@/lib/db";
import { broadcastStateUpdate } from "@/lib/eventBus";
import { syncAfterSectionUpdate } from "@/lib/syncMatchData";
import type {
  DraftState,
  FullState,
  ScoreboardState,
  StateSection,
  UpcomingState,
} from "@/types/tournament";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * Stamps timer start/update timestamps using the server's authoritative clock
 * so countdown and match timers never drift or break due to clock skew between
 * different laptops/OBS machines on the network.
 */
function stampServerTimerTimestamps<K extends StateSection>(
  section: K,
  prev: FullState[K],
  next: FullState[K]
): FullState[K] {
  const now = Date.now();

  if (section === "draft") {
    const prevDraft = prev as DraftState;
    const nextDraft = next as DraftState;
    if (
      nextDraft.timerRunning &&
      (!prevDraft.timerRunning ||
        nextDraft.timerUpdatedAt !== prevDraft.timerUpdatedAt ||
        !nextDraft.timerUpdatedAt)
    ) {
      return {
        ...nextDraft,
        timerUpdatedAt: now,
      } as FullState[K];
    }
  } else if (section === "scoreboard") {
    const prevSb = prev as ScoreboardState;
    const nextSb = next as ScoreboardState;
    if (
      nextSb.timer?.running &&
      (!prevSb.timer?.running ||
        nextSb.timer.updatedAt !== prevSb.timer?.updatedAt ||
        !nextSb.timer.updatedAt)
    ) {
      return {
        ...nextSb,
        timer: {
          ...nextSb.timer,
          updatedAt: now,
        },
      } as FullState[K];
    }
  } else if (section === "upcoming") {
    const prevUp = prev as UpcomingState;
    const nextUp = next as UpcomingState;
    if (
      nextUp.timer?.running &&
      (!prevUp.timer?.running ||
        nextUp.timer.updatedAt !== prevUp.timer?.updatedAt ||
        !nextUp.timer.updatedAt)
    ) {
      return {
        ...nextUp,
        timer: {
          ...nextUp.timer,
          updatedAt: now,
        },
      } as FullState[K];
    }
  }

  return next;
}

interface RouteContext {
  params: Promise<{ section: string }>;
}

export async function GET(_request: NextRequest, context: RouteContext) {
  const { section } = await context.params;
  if (!isValidSection(section)) {
    return NextResponse.json(
      { error: `Invalid section: ${section}` },
      { status: 400 }
    );
  }

  try {
    const data = getSectionState(section);
    return NextResponse.json(data);
  } catch (error) {
    console.error(`[GET /api/state/${section}] Error:`, error);
    return NextResponse.json(
      { error: "Failed to read section state" },
      { status: 500 }
    );
  }
}

export async function PUT(request: NextRequest, context: RouteContext) {
  const { section } = await context.params;
  if (!isValidSection(section)) {
    return NextResponse.json(
      { error: `Invalid section: ${section}` },
      { status: 400 }
    );
  }

  try {
    const prev = getSectionState(section);
    const rawBody = (await request.json()) as FullState[StateSection];
    const body = stampServerTimerTimestamps(section, prev, rawBody);
    const saved = setSectionState(section, body);
    const eventType =
      section === "sequence" ? "sequence_change" : "section_update";
    broadcastStateUpdate(section, saved, eventType);
    syncAfterSectionUpdate(section, saved);
    return NextResponse.json(saved);
  } catch (error) {
    console.error(`[PUT /api/state/${section}] Error:`, error);
    return NextResponse.json(
      { error: "Failed to update section state" },
      { status: 500 }
    );
  }
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  const { section } = await context.params;
  if (!isValidSection(section)) {
    return NextResponse.json(
      { error: `Invalid section: ${section}` },
      { status: 400 }
    );
  }

  try {
    const prev = getSectionState(section);
    const partial = (await request.json()) as Partial<FullState[StateSection]>;
    const merged = stampServerTimerTimestamps(section, prev, {
      ...prev,
      ...partial,
    } as FullState[StateSection]);
    const saved = setSectionState(section, merged);
    const eventType =
      section === "sequence" ? "sequence_change" : "section_update";
    broadcastStateUpdate(section, saved, eventType);
    syncAfterSectionUpdate(section, saved);
    return NextResponse.json(saved);
  } catch (error) {
    console.error(`[PATCH /api/state/${section}] Error:`, error);
    return NextResponse.json(
      { error: "Failed to patch section state" },
      { status: 500 }
    );
  }
}

export async function DELETE(_request: NextRequest, context: RouteContext) {
  const { section } = await context.params;
  if (!isValidSection(section)) {
    return NextResponse.json(
      { error: `Invalid section: ${section}` },
      { status: 400 }
    );
  }

  try {
    const reset = resetSectionState(section);
    const eventType =
      section === "sequence" ? "sequence_change" : "section_update";
    broadcastStateUpdate(section, reset, eventType);
    return NextResponse.json(reset);
  } catch (error) {
    console.error(`[DELETE /api/state/${section}] Error:`, error);
    return NextResponse.json(
      { error: "Failed to reset section state" },
      { status: 500 }
    );
  }
}
