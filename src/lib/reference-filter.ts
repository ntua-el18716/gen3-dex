import type { BAG_POCKETS, PokemonType } from "@/db/schema";

import { damageClass } from "./damage-class";

export type BagPocket = (typeof BAG_POCKETS)[number];

export type MoveCategoryFilter =
  "all" | "physical" | "special" | "status" | "tm";

export type MoveFilter = {
  query: string;
  type: PokemonType | "all";
  category: MoveCategoryFilter;
};

export type ReferenceMoveRow = {
  id: number;
  name: string;
  type: PokemonType;
  power: number;
  machine: string | null;
};

export type ItemPocketFilter = "all" | "hold" | BagPocket;

export type ItemFilter = {
  query: string;
  pocket: ItemPocketFilter;
};

export type ReferenceItemRow = {
  id: number;
  name: string;
  pocket: BagPocket | null;
  holdEffect: string | null;
  teaches: string | null;
};

/**
 * Filters the Reference Moves list by search text (move name or TM/HM label),
 * type, and Gen 3 damage category / TM flag.
 */
export function filterReferenceMoves<T extends ReferenceMoveRow>(
  moves: readonly T[],
  filter: MoveFilter,
): T[] {
  const q = filter.query.trim().toLowerCase();
  return moves.filter((m) => {
    if (filter.type !== "all" && m.type !== filter.type) return false;
    if (filter.category === "tm") {
      if (m.machine === null) return false;
    } else if (filter.category !== "all") {
      if (damageClass(m) !== filter.category) return false;
    }
    if (q) {
      const nameHit = m.name.toLowerCase().includes(q);
      const tmHit = m.machine !== null && m.machine.toLowerCase().includes(q);
      if (!nameHit && !tmHit) return false;
    }
    return true;
  });
}

/**
 * Filters the Reference Items list by search text (item name or the move a
 * TM/HM teaches) and pocket (with a dedicated "hold" bucket for competitive
 * non-berry hold items).
 */
export function filterReferenceItems<T extends ReferenceItemRow>(
  items: readonly T[],
  filter: ItemFilter,
): T[] {
  const q = filter.query.trim().toLowerCase();
  return items.filter((i) => {
    if (filter.pocket === "hold") {
      if (i.pocket !== "items" || i.holdEffect === null) return false;
    } else if (filter.pocket !== "all") {
      if (i.pocket !== filter.pocket) return false;
    }
    if (q) {
      const nameHit = i.name.toLowerCase().includes(q);
      const teachesHit =
        i.teaches !== null && i.teaches.toLowerCase().includes(q);
      if (!nameHit && !teachesHit) return false;
    }
    return true;
  });
}
