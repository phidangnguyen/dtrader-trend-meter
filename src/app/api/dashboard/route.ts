import { NextResponse } from "next/server";
import { resolveAssetParam } from "@/data/assets";
import { getDashboard } from "@/data/market";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(request: Request) {
  const url = new URL(request.url);
  const fresh = url.searchParams.get("fresh") === "1";
  const resolved = resolveAssetParam(url.searchParams.get("asset"));
  if (!resolved.ok) {
    return NextResponse.json({ ok: false, error: "Không có tài sản này." }, { status: 400 });
  }
  try {
    const data = await getDashboard({ fresh, asset: resolved.id });
    return NextResponse.json(data);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Không lấy được dữ liệu.";
    return NextResponse.json({ ok: false, error: message }, { status: 503 });
  }
}
