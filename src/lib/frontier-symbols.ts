import { FRONTIER_FACILITIES, type FrontierFacility } from "@/db/schema";

export type SymbolTier = "none" | "silver" | "gold";
export type FrontierSymbolsState = Record<FrontierFacility, SymbolTier>;

export const EMPTY_FRONTIER_SYMBOLS: FrontierSymbolsState = {
  tower: "none",
  dome: "none",
  palace: "none",
  arena: "none",
  factory: "none",
  pike: "none",
  pyramid: "none",
};

const VALID_TIERS = new Set<string>(["none", "silver", "gold"]);

export function nextSymbolTier(tier: SymbolTier): SymbolTier {
  if (tier === "none") return "silver";
  if (tier === "silver") return "gold";
  return "none";
}

export function frontierSymbolSummary(state: FrontierSymbolsState) {
  let earned = 0;
  let gold = 0;
  for (const facility of FRONTIER_FACILITIES) {
    const tier = state[facility];
    if (tier === "silver" || tier === "gold") earned += 1;
    if (tier === "gold") gold += 1;
  }
  return { earned, gold, total: FRONTIER_FACILITIES.length };
}

export function parseFrontierSymbols(raw: string | null): FrontierSymbolsState {
  if (!raw) return EMPTY_FRONTIER_SYMBOLS;
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== "object") return EMPTY_FRONTIER_SYMBOLS;
    const next: FrontierSymbolsState = { ...EMPTY_FRONTIER_SYMBOLS };
    for (const facility of FRONTIER_FACILITIES) {
      const value = parsed[facility];
      if (typeof value === "string" && VALID_TIERS.has(value)) {
        next[facility] = value as SymbolTier;
      }
    }
    return next;
  } catch {
    return EMPTY_FRONTIER_SYMBOLS;
  }
}

export function serializeFrontierSymbols(state: FrontierSymbolsState): string {
  return JSON.stringify(state);
}
