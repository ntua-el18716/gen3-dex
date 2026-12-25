import { useMemo } from "react";

import { useDb } from "@/db";
import { getTypeChart } from "@/db/damage-queries";
import { listShadowPokemon, withEvolutions } from "@/db/shadow-queries";
import { listSpecies } from "@/db/team-queries";
import { POKE_SPOT_SPECIES } from "@/lib/poke-spots";
import { chamberMatcher, describeSet } from "@/lib/purify-chamber";
import { usePurifyChamber } from "@/state/purify-chamber";

const EEVEE = 133;

export type SpeciesOption = ReturnType<typeof listSpecies>[number];

/** Everything the Purify Chamber screens need: the plan, species and matchups. */
export function useChamber() {
  const db = useDb();
  const { sets, replaceSets } = usePurifyChamber();
  const data = useMemo(() => {
    const species = listSpecies(db);
    const shadows = listShadowPokemon(db, "xd");
    return {
      match: chamberMatcher(getTypeChart(db)),
      species,
      byId: new Map(species.map((p) => [p.id, p])),
      shadows,
      shadowById: new Map(shadows.map((s) => [s.pokemonId, s])),
      /** What XD can give you without the GBA games, evolutions included. */
      inXd: withEvolutions(db, [
        EEVEE,
        ...POKE_SPOT_SPECIES,
        ...shadows.map((s) => s.pokemonId),
      ]),
    };
  }, [db]);
  const described = useMemo(
    () =>
      sets.map((set) =>
        describeSet(set, data.byId, data.shadowById, data.match),
      ),
    [sets, data],
  );
  return { ...data, sets, described, replaceSets };
}
