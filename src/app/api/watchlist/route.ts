import { NextResponse } from "next/server";
import { getWatchlist } from "@/data/market";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(request: Request) {
  const fresh = new URL(request.url).searchParams.get("fresh") === "1";
  try {
    const data = await getWatchlist({ fresh });
    return NextResponse.json(data);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Không lấy được dữ liệu.";
    return NextResponse.json({ ok: false, error: message }, { status: 503 });
  }
}
