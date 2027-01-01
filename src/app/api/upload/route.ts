import fs from "node:fs/promises";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const ALLOWED_EXTS = new Set([
  ".png",
  ".jpg",
  ".jpeg",
  ".webp",
  ".gif",
  ".svg",
  ".mp4",
  ".webm",
  ".mov",
]);

function sanitizeFilename(rawName: string): string {
  const parsed = path.parse(rawName);
  const safeBase = parsed.name
    .replace(/[^a-zA-Z0-9_-]/g, "_")
    .replace(/_+/g, "_")
    .slice(0, 60);
  const ext = parsed.ext.toLowerCase();
  return `${safeBase || "upload"}_${Date.now()}${ext}`;
}

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const file = formData.get("file");
    const category = String(formData.get("category") ?? "general");

    if (!(file instanceof File)) {
      return NextResponse.json({ error: "No file uploaded" }, { status: 400 });
    }

    const ext = path.extname(file.name).toLowerCase();
    if (!ALLOWED_EXTS.has(ext)) {
      return NextResponse.json(
        { error: `Unsupported file type: ${ext}` },
        { status: 400 }
      );
    }

    const isHighlightVideo =
      category === "highlight" && [".mp4", ".webm", ".mov"].includes(ext);

    const targetDir = isHighlightVideo
      ? path.join(process.cwd(), "public", "assets", "highlights")
      : path.join(process.cwd(), "public", "uploads");

    await fs.mkdir(targetDir, { recursive: true });

    const filename = sanitizeFilename(file.name);
    const buffer = Buffer.from(await file.arrayBuffer());
    await fs.writeFile(path.join(targetDir, filename), buffer);

    const url = isHighlightVideo
      ? `/api/media/highlights/${encodeURIComponent(filename)}`
      : `/api/media/uploads/${encodeURIComponent(filename)}`;

    return NextResponse.json({
      url,
      filename,
      size: buffer.length,
      category,
    });
  } catch (error) {
    console.error("[POST /api/upload] Error:", error);
    return NextResponse.json(
      { error: "Failed to upload file" },
      { status: 500 }
    );
  }
}
