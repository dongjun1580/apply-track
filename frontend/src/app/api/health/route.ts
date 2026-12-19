import { NextResponse } from "next/server";
import { isBackendReady } from "@/lib/backend-status";

export const dynamic = "force-dynamic";

export async function GET() {
  const ready = await isBackendReady();
  return NextResponse.json(
    { status: ready ? "UP" : "DOWN" },
    { status: ready ? 200 : 503, headers: { "Cache-Control": "no-store" } },
  );
}
