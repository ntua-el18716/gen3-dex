/** Words and rules for the Shadow Pokémon pages. */

type Battle = {
  battle: number;
  item: string | null;
  moves: { name: string }[];
};

/**
 * What's different in later battles compared with the first, e.g.
 * "Battle 3: knows Hydro Pump instead of Surf". Empty when nothing changes.
 */
export function battleChanges(battles: readonly Battle[]): string[] {
  const [first, ...later] = battles;
  if (!first) return [];
  return later.flatMap((b) => {
    const parts = b.moves.flatMap((m, i) => {
      const before = first.moves[i]?.name;
      return before === m.name
        ? []
        : [before ? `knows ${m.name} instead of ${before}` : `knows ${m.name}`];
    });
    if (b.item !== first.item)
      parts.push(b.item ? `holds ${b.item}` : "holds nothing");
    return parts.length > 0 ? [`Battle ${b.battle}: ${parts.join(", ")}`] : [];
  });
}

/** Whether a Shadow Pokémon is easier or harder to catch than usual. */
export function catchRateNote(rate: number, usual: number): string {
  if (rate === usual) return "Same as usual";
  return `${rate > usual ? "Easier" : "Harder"} than usual (${usual})`;
}
