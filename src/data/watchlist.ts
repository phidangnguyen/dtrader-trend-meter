import type { AssetDefinition, AssetId } from "@/data/assets";
import type { DashboardView } from "@/engine/reading";

export interface WatchlistFailure {
  ok: false;
  asset: AssetId;
  symbol: string;
  mark: string;
  title: string;
  error: string;
}

export type WatchlistRow = { ok: true; view: DashboardView } | WatchlistFailure;

export interface WatchlistPayload {
  ok: true;
  rows: WatchlistRow[];
}

function failureText(error: unknown): string {
  const message = error instanceof Error ? error.message : "Không lấy được dữ liệu.";
  return message.slice(0, 220);
}

/** One asset throwing does not reject the others. Order matches the config. */
export async function settleRows(
  assets: AssetDefinition[],
  load: (asset: AssetDefinition) => Promise<DashboardView>,
): Promise<WatchlistRow[]> {
  return Promise.all(
    assets.map(async (asset) => {
      try {
        const view = await load(asset);
        return { ok: true as const, view };
      } catch (error) {
        return {
          ok: false as const,
          asset: asset.id,
          symbol: asset.symbol,
          mark: asset.mark,
          title: asset.title,
          error: failureText(error),
        };
      }
    }),
  );
}
