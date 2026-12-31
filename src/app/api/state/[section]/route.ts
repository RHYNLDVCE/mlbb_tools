import { NextRequest, NextResponse } from "next/server";
import {
  getSectionState,
  isValidSection,
  patchSectionState,
  resetSectionState,
  setSectionState,
} from "@/lib/db";
import { broadcastStateUpdate } from "@/lib/eventBus";
import { syncAfterSectionUpdate } from "@/lib/syncMatchData";
import type { FullState, StateSection } from "@/types/tournament";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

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
    const body = (await request.json()) as FullState[StateSection];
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
    const partial = (await request.json()) as Partial<FullState[StateSection]>;
    const saved = patchSectionState(section, partial);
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
