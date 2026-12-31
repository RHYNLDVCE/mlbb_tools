import { NextResponse } from "next/server";
import { getFullState } from "@/lib/db";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  try {
    const state = getFullState();
    return NextResponse.json(state);
  } catch (error) {
    console.error("[GET /api/state] Error:", error);
    return NextResponse.json(
      { error: "Failed to load state" },
      { status: 500 }
    );
  }
}
