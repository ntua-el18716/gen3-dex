/**
 * Reads every trainer's team in Colosseum and XD from the discs' files.
 *
 *   npm run orre-teams
 *
 * Needs data-src/orre/colosseum-us/common.fsys, and common.fsys and
 * deck_archive.fsys in data-src/orre/xd-us. Writes the facts to
 * scripts/orre/{colosseum,xd}-us-teams.json; the game files are never
 * committed. Before writing, every Shadow Pokémon in the facts already
 * committed must turn up in its trainer's team, or nothing is written.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

import {
  CLASS_SIZE,
  displayName,
  listFsys,
  must,
  PARTY_SIZE,
  readFsys,
  readKeys,
  readStrings,
  TRAINER_SIZE,
  US_LAYOUT,
  type ShadowFile,
} from "./shadow-pokemon";
import {
  CLASS_NAMES,
  MEMBER_SIZE,
  readDeck,
  SHADOW_SIZE,
  TRAINER_SIZE as XD_TRAINER_SIZE,
  US_LAYOUT as XD_LAYOUT,
  type XdShadowFile,
} from "./xd-shadow-pokemon";

type Keys = ReturnType<typeof readKeys>;

export type TeamMember = {
  pokemon: string;
  level: number;
  item: string | null;
  moves: string[];
  /** Its number in the disc's Shadow table, if it's a Shadow Pokémon. */
  shadow?: number;
};

export type OrreTrainer = {
  /** Its number in its table (Colosseum) or deck (XD). */
  id: number;
  /** XD only: the deck, and the game's own name for the battle. */
  deck?: string;
  battle?: string;
  classId: number;
  /** Null where the files read here only have the number. */
  trainerClass: string | null;
  trainerName: string | null;
  team: TeamMember[];
};

export type TeamsFile = { version: string; trainers: OrreTrainer[] };

/** A key, or "unknown 999": these tables also hold leftovers. */
const keyOf = (keys: Map<number, string>, id: number) =>
  keys.get(id) ?? `unknown ${id}`;

const nameOf = (text: string | undefined) =>
  text === undefined || text === "" ? null : displayName(text);

function member(
  keys: Keys,
  m: { species: number; level: number; item: number; moves: number[] },
  shadow: number,
): TeamMember {
  return {
    pokemon: keyOf(keys.species, m.species),
    level: m.level,
    item: m.item === 0 ? null : keyOf(keys.items, m.item),
    moves: m.moves.filter((id) => id !== 0).map((id) => keyOf(keys.moves, id)),
    ...(shadow === 0 ? {} : { shadow }),
  };
}

export function decodeColosseumTeams(rel: Buffer, keys: Keys): TeamsFile {
  const at = US_LAYOUT;
  if (rel.length !== at.relSize)
    throw new Error("Not the US common_rel: its layout is unknown");
  const strings = readStrings(rel, at.strings);
  const rows = Array.from({ length: at.trainerCount }, (_, id) => {
    const start = at.trainers + id * TRAINER_SIZE;
    return {
      id,
      classId: rel.readUInt8(start + 3),
      firstMember: rel.readUInt16BE(start + 4),
      nameId: rel.readUInt32BE(start + 8),
    };
  });
  // A party runs until the next trainer's begins, and is never more than six.
  const starts = [...new Set(rows.map((r) => r.firstMember))].sort(
    (a, b) => a - b,
  );
  const nextStart = new Map(starts.map((s, i) => [s, starts[i + 1]]));

  const trainers = rows.map((row): OrreTrainer => {
    const next = nextStart.get(row.firstMember) ?? row.firstMember + 6;
    const size = Math.min(6, next - row.firstMember);
    const team: TeamMember[] = [];
    for (let slot = 0; slot < size; slot++) {
      const start = at.party + (row.firstMember + slot) * PARTY_SIZE;
      if (start + PARTY_SIZE > at.shadows) break;
      const species = rel.readUInt16BE(start + 0x0a);
      if (species === 0) continue;
      team.push(
        member(
          keys,
          {
            species,
            level: rel.readUInt8(start + 4),
            item: rel.readUInt16BE(start + 0x12),
            moves: [0, 1, 2, 3].map((i) =>
              rel.readUInt16BE(start + 0x36 + i * 8),
            ),
          },
          rel.readUInt8(start + 3),
        ),
      );
    }
    return {
      id: row.id,
      classId: row.classId,
      trainerClass:
        row.classId < at.classCount
          ? nameOf(
              strings.get(
                rel.readUInt16BE(at.classes + row.classId * CLASS_SIZE + 2),
              ),
            )
          : null,
      trainerName: nameOf(strings.get(row.nameId)),
      team,
    };
  });
  return {
    version: at.version,
    trainers: trainers.filter((t) => t.team.length > 0),
  };
}

/** One of XD's decks. Shadow Pokémon always live in the story deck. */
export function decodeXdDeck(
  name: string,
  deck: Buffer,
  storyDeck: Buffer,
  shadowDeck: Buffer,
  strings: ReadonlyMap<number, string>,
  keys: Keys,
): OrreTrainer[] {
  const section = readDeck(deck);
  const trainers = section("DTNR");
  const battleNames = section("DSTR").data;
  const own = section("DPKM").data;
  const story = readDeck(storyDeck)("DPKM").data;
  const shadows = readDeck(shadowDeck)("DDPK").data;

  const readMember = (data: Buffer, index: number, shadow: number) => {
    const at = index * MEMBER_SIZE;
    return member(
      keys,
      {
        species: data.readUInt16BE(at),
        level: data.readUInt8(at + 2),
        item: data.readUInt16BE(at + 4),
        moves: [0, 1, 2, 3].map((i) => data.readUInt16BE(at + 0x14 + i * 2)),
      },
      shadow,
    );
  };

  return Array.from({ length: trainers.count }, (_, id): OrreTrainer => {
    const start = id * XD_TRAINER_SIZE;
    const row = trainers.data.subarray(start, start + XD_TRAINER_SIZE);
    const flags = row.readUInt8(4);
    const classId = row.readUInt8(5);
    const nameAt = row.readUInt16BE(0);
    return {
      id,
      deck: name,
      battle: battleNames.toString(
        "latin1",
        nameAt,
        battleNames.indexOf(0, nameAt),
      ),
      classId,
      trainerClass: CLASS_NAMES[classId] ?? null,
      trainerName: nameOf(strings.get(row.readUInt16BE(6))),
      team: [0, 1, 2, 3, 4, 5].flatMap((slot) => {
        const index = row.readUInt16BE(0x1c + slot * 2);
        if (index === 0) return [];
        return (flags >> slot) & 1
          ? [
              readMember(
                story,
                shadows.readUInt16BE(index * SHADOW_SIZE + 6),
                index,
              ),
            ]
          : [readMember(own, index, 0)];
      }),
    };
  }).filter((t) => t.team.length > 0);
}

/**
 * Where three species stand at equal distances, as in a Poké Spot's table,
 * with the bytes of each row from four before the species. For finding the
 * odds, whose place in the file isn't known yet.
 */
export function findRows(rel: Buffer, species: readonly number[]) {
  const [first = 0, ...rest] = species;
  const found: { at: number; stride: number; rows: number[][] }[] = [];
  for (let at = 4; at + 2 <= rel.length; at += 2) {
    if (rel.readUInt16BE(at) !== first) continue;
    for (let stride = 8; stride <= 32; stride += 2) {
      const end = at + stride * species.length;
      if (end > rel.length) break;
      if (rest.every((s, i) => rel.readUInt16BE(at + stride * (i + 1)) === s))
        found.push({
          at,
          stride,
          rows: species.map((_, i) => [
            ...rel.subarray(at - 4 + stride * i, at - 4 + stride * (i + 1)),
          ]),
        });
    }
  }
  return found;
}

type KnownShadow = {
  trainerId: number;
  pokemon: string;
  level: number;
  item: string | null;
  moves: string[];
};

/** The facts committed earlier that these teams don't have. */
export function missingShadows(
  trainers: readonly OrreTrainer[],
  known: readonly KnownShadow[],
): string[] {
  const byId = new Map(trainers.map((t) => [t.id, t]));
  return known
    .filter(
      (k) =>
        !byId
          .get(k.trainerId)
          ?.team.some(
            (m) =>
              m.shadow !== undefined &&
              m.pokemon === k.pokemon &&
              m.level === k.level &&
              m.item === k.item &&
              m.moves.join() === k.moves.join(),
          ),
    )
    .map((k) => `${k.pokemon} of trainer ${k.trainerId}`);
}

/** One trainer per line, so changes are easy to see. */
export function formatTeams(file: TeamsFile & Record<string, unknown>) {
  const { trainers, ...head } = file;
  const lines = trainers.map((t) => `    ${JSON.stringify(t)}`).join(",\n");
  return `${JSON.stringify({ ...head, trainers: [] }, null, 2).replace(
    /\[\]\n\}$/,
    () => `[\n${lines}\n  ]\n}`,
  )}\n`;
}

function save(
  name: string,
  file: TeamsFile & Record<string, unknown>,
  missing: string[],
) {
  if (missing.length > 0)
    throw new Error(
      `${name}: nothing written, these known Shadow Pokémon don't match: ${missing.join("; ")}`,
    );
  writeFileSync(path.join(__dirname, name), formatTeams(file));
  console.log(`✓ ${file.trainers.length} teams → scripts/orre/${name}`);
}

const facts = (name: string): unknown =>
  JSON.parse(readFileSync(path.join(__dirname, name), "utf8"));

function main() {
  const folder = path.resolve(__dirname, "../../data-src/orre");
  const files = {
    colosseum: path.join(folder, "colosseum-us/common.fsys"),
    xd: path.join(folder, "xd-us/common.fsys"),
    decks: path.join(folder, "xd-us/deck_archive.fsys"),
  };
  const absent = Object.values(files).filter((f) => !existsSync(f));
  if (absent.length > 0) throw new Error(`Not found: ${absent.join(", ")}`);
  const keys = readKeys();

  const colosseum = decodeColosseumTeams(
    readFsys(readFileSync(files.colosseum), "common_rel"),
    keys,
  );
  save(
    "colosseum-us-teams.json",
    colosseum,
    missingShadows(
      colosseum.trainers,
      (facts("colosseum-us.json") as ShadowFile).shadows.flatMap((s) =>
        s.battles.map((b) => ({ ...b, pokemon: s.pokemon, level: s.level })),
      ),
    ),
  );

  const rel = readFsys(readFileSync(files.xd), "common_rel");
  if (rel.length !== XD_LAYOUT.relSize)
    throw new Error("Not the US common_rel: its layout is unknown");
  const strings = readStrings(rel, XD_LAYOUT.strings);
  const archive = readFileSync(files.decks);
  const story = readFsys(archive, "DeckData_Story.bin");
  const shadowDeck = readFsys(archive, "DeckData_DarkPokemon.bin");
  // The archive also has the European decks under other names.
  const names = [...new Set(listFsys(archive))];
  const skipped: string[] = [];
  const trainers = names.flatMap((file) => {
    if (file === "DeckData_DarkPokemon.bin") return [];
    try {
      return decodeXdDeck(
        file.replace(/^DeckData_|\.bin$/g, ""),
        readFsys(archive, file),
        story,
        shadowDeck,
        strings,
        keys,
      );
    } catch (error) {
      skipped.push(`${file}: ${String(error)}`);
      return [];
    }
  });
  const number = (key: string) =>
    must(
      [...keys.species].find(([, k]) => k === key)?.[0],
      `species number of ${key}`,
    );
  save(
    "xd-us-teams.json",
    {
      version: XD_LAYOUT.version,
      files: names,
      skipped,
      pokeSpotRows: findRows(
        rel,
        ["SPECIES_SANDSHREW", "SPECIES_GLIGAR", "SPECIES_TRAPINCH"].map(number),
      ),
      trainers,
    },
    missingShadows(
      trainers.filter((t) => t.deck === "Story"),
      (facts("xd-us.json") as XdShadowFile).shadows.flatMap((s) =>
        s.battles.map((b) => ({
          ...s,
          trainerId: b.trainerId,
          level: s.battleLevel,
        })),
      ),
    ),
  );
  if (skipped.length > 0) console.log(`Skipped: ${skipped.join("; ")}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) main();
