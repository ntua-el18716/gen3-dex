/**
 * Builds the Battle Frontier map and official Frontier Symbol medals from
 * pokeemerald's Frontier Pass graphics and exact facility coordinates.
 *
 *   npm run frontier-map   (after npm run fetch-sources)
 *
 * Picture: `graphics/frontier_pass/map_screen.png` + `map_screen.bin` is a
 * GBA 4-bit text background (32×20 tiles) using `bg.png`'s 128-colour
 * palette (identical to `map_screen.png`'s PLTE). The island map occupies
 * tiles (2..17, 4..12) = 16×9 tiles (128×72 GBA pixels), drawn with palette
 * slot 6. We crop cleanly to that 16×9 rectangle and scale 4× for crisp
 * pixel art on high-DPI screens.
 *
 * Medals: `graphics/frontier_pass/medals.png` is a 16×112 strip of the 7
 * Frontier Symbols (16×16 each, in FRONTIER_FACILITY_* order: Tower, Dome,
 * Palace, Arena, Factory, Pike, Pyramid), paired with `silver.pal` and
 * `gold.pal` (palette index 0 is transparent on GBA). We slice each symbol,
 * apply both palettes with tRNS index 0 transparent, and scale 4× (64×64).
 *
 * Landmarks: `sMapLandmarks` in `src/frontier_pass.c` gives the exact GBA
 * screen pixel (x, y) and indicator shape for all 7 facilities. Subtracting
 * the crop origin (16, 32) places each facility right on the cropped map.
 *
 * Writes assets/frontier-map/frontier.png, assets/frontier-map/symbols/*.png,
 * src/generated/frontier-map.ts and src/generated/frontier-map-image.ts.
 */
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { deflateSync } from "node:zlib";

import { DATA_SRC_DIR } from "../import/sources";
import {
  chunk,
  parseJascPalette,
  readIndices,
  SPRITE_SCALE,
} from "../sprites/build-sprites";
import { drawText, encodePng } from "../town-map/build-town-map";

const OUT = path.resolve("assets/frontier-map");
const SYMBOLS_OUT = path.join(OUT, "symbols");
const GENERATED = path.resolve("src/generated/frontier-map.ts");
const GENERATED_IMAGE = path.resolve("src/generated/frontier-map-image.ts");

const TILE = 8;
/** Map tilemap width in tiles (GBA 32×32 text BG, 20 rows stored). */
const MAP_COLS = 32;
/** The Battle Frontier island area inside map_screen.bin (all palette 6). */
export const FRONTIER_MAP_CROP = { x: 2, y: 4, cols: 16, rows: 9 } as const;
const MEDAL_SIZE = 16;

export type FrontierFacilityKey =
  "tower" | "dome" | "palace" | "arena" | "factory" | "pike" | "pyramid";

export type FrontierLandmark = {
  key: FrontierFacilityKey;
  /** Center X in GBA pixels within the cropped 128×72 map. */
  x: number;
  /** Center Y in GBA pixels within the cropped 128×72 map. */
  y: number;
  /** Game's map cursor highlight shape (`MAP_INDICATOR_*`). */
  shape: "square" | "rectangle";
};

const FACILITY_MAP: Record<string, FrontierFacilityKey> = {
  FRONTIER_FACILITY_TOWER: "tower",
  FRONTIER_FACILITY_DOME: "dome",
  FRONTIER_FACILITY_PALACE: "palace",
  FRONTIER_FACILITY_ARENA: "arena",
  FRONTIER_FACILITY_FACTORY: "factory",
  FRONTIER_FACILITY_PIKE: "pike",
  FRONTIER_FACILITY_PYRAMID: "pyramid",
};

/** Exact order of frames in graphics/frontier_pass/medals.png (sAnims_Medal). */
export const EXPECTED_KEYS: FrontierFacilityKey[] = [
  "tower",
  "dome",
  "palace",
  "arena",
  "factory",
  "pike",
  "pyramid",
];

/** Extracts the RGB palette from an indexed PNG's PLTE chunk. */
export function readPngPalette(png: Buffer): [number, number, number][] {
  let offset = 8;
  while (offset < png.length) {
    const length = png.readUInt32BE(offset);
    const type = png.toString("ascii", offset + 4, offset + 8);
    if (type === "PLTE") {
      const colors: [number, number, number][] = [];
      for (let i = 0; i < length; i += 3) {
        colors.push([
          png[offset + 8 + i]!,
          png[offset + 8 + i + 1]!,
          png[offset + 8 + i + 2]!,
        ]);
      }
      return colors;
    }
    offset += 12 + length;
  }
  throw new Error("PNG has no PLTE chunk");
}

/**
 * Slices a 16×16 medal frame from `medals.png`, applies `palette` with index 0
 * transparent (tRNS), and upscales by `factor` as an 8-bit indexed PNG.
 */
export function encodeMedalFrame(
  stripPng: Buffer,
  frameIndex: number,
  palette: [number, number, number][],
  factor = SPRITE_SCALE,
): Buffer {
  const { width, height, indices } = readIndices(stripPng);
  const y0 = frameIndex * MEDAL_SIZE;
  if (width !== MEDAL_SIZE || y0 + MEDAL_SIZE > height) {
    throw new Error(
      `Medal frame ${frameIndex} out of range for ${width}×${height}`,
    );
  }
  const outSize = MEDAL_SIZE * factor;
  const raw = Buffer.alloc((outSize + 1) * outSize);
  for (let y = 0; y < outSize; y++) {
    const sy = y0 + Math.floor(y / factor);
    const row = y * (outSize + 1);
    for (let x = 0; x < outSize; x++) {
      const sx = Math.floor(x / factor);
      raw[row + 1 + x] = indices[sy * width + sx]!;
    }
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(outSize, 0);
  header.writeUInt32BE(outSize, 4);
  header.set([8, 3, 0, 0, 0], 8); // 8-bit indexed
  const plte = Buffer.alloc(palette.length * 3);
  palette.forEach((c, i) => plte.set(c, i * 3));
  // Index 0 is transparent bg; indices 2–3 are the GBA Frontier Pass paper
  // drop shadow (gray pixels around the bottom-right rim), which look jagged
  // on dark surfaces — make them transparent so the medals float cleanly.
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", header),
    chunk("PLTE", plte),
    chunk("tRNS", Buffer.from([0, 255, 0, 0])),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

/**
 * Parses `sMapLandmarks` from pokeemerald's `src/frontier_pass.c` and shifts
 * coordinates into the cropped map's pixel frame.
 */
export function parseFrontierMapLandmarks(
  source: string,
  crop: {
    x: number;
    y: number;
    cols: number;
    rows: number;
  } = FRONTIER_MAP_CROP,
): FrontierLandmark[] {
  const blockMatch = source.match(
    /sMapLandmarks\[NUM_FRONTIER_FACILITIES\]\s*=\s*\{([\s\S]*?)\};/,
  );
  if (!blockMatch) {
    throw new Error("Could not find sMapLandmarks in frontier_pass.c");
  }

  const originX = crop.x * TILE;
  const originY = crop.y * TILE;
  const maxW = crop.cols * TILE;
  const maxH = crop.rows * TILE;

  const entryRe =
    /\[(FRONTIER_FACILITY_\w+)\]\s*=\s*\{[^,]+,\s*[^,]+,\s*(-?\d+),\s*(-?\d+),\s*MAP_INDICATOR_(SQUARE|RECTANGLE)\s*\}/g;

  const found = new Map<FrontierFacilityKey, FrontierLandmark>();
  for (const m of blockMatch[1]!.matchAll(entryRe)) {
    const key = FACILITY_MAP[m[1]!];
    if (!key) continue;
    const x = Number(m[2]) - originX;
    const y = Number(m[3]) - originY;
    if (x < 0 || x >= maxW || y < 0 || y >= maxH) {
      throw new Error(
        `Landmark ${key} (${x}, ${y}) falls outside cropped map (${maxW}×${maxH})`,
      );
    }
    found.set(key, {
      key,
      x,
      y,
      shape: m[4] === "SQUARE" ? "square" : "rectangle",
    });
  }

  const missing = EXPECTED_KEYS.filter((k) => !found.has(k));
  if (missing.length > 0) {
    throw new Error(`Missing frontier landmarks: ${missing.join(", ")}`);
  }

  return EXPECTED_KEYS.map((k) => found.get(k)!);
}

const read = (file: string) =>
  readFileSync(path.resolve(DATA_SRC_DIR, "pokeemerald", file));

function main() {
  const tiles = read("graphics/frontier_pass/map_screen.png");
  const tilemap = read("graphics/frontier_pass/map_screen.bin");
  const bgPng = read("graphics/frontier_pass/bg.png");
  const palette = readPngPalette(bgPng);

  const picture = drawText(
    tiles,
    tilemap,
    palette,
    MAP_COLS,
    FRONTIER_MAP_CROP,
  );

  const medalsPng = read("graphics/frontier_pass/medals.png");
  const silverPal = parseJascPalette(
    read("graphics/frontier_pass/silver.pal").toString("utf8"),
  );
  const goldPal = parseJascPalette(
    read("graphics/frontier_pass/gold.pal").toString("utf8"),
  );

  const passSource = read("src/frontier_pass.c").toString("utf8");
  const landmarks = parseFrontierMapLandmarks(passSource, FRONTIER_MAP_CROP);

  rmSync(OUT, { recursive: true, force: true });
  mkdirSync(SYMBOLS_OUT, { recursive: true });
  writeFileSync(
    path.join(OUT, "frontier.png"),
    encodePng(picture, SPRITE_SCALE),
  );

  EXPECTED_KEYS.forEach((key, index) => {
    writeFileSync(
      path.join(SYMBOLS_OUT, `${key}-silver.png`),
      encodeMedalFrame(medalsPng, index, silverPal, SPRITE_SCALE),
    );
    writeFileSync(
      path.join(SYMBOLS_OUT, `${key}-gold.png`),
      encodeMedalFrame(medalsPng, index, goldPal, SPRITE_SCALE),
    );
  });

  const header =
    "// Generated by scripts/frontier-map/build-frontier-map.ts. Do not edit.\n";

  const symbolLines = EXPECTED_KEYS.map(
    (key) =>
      `  ${key}: {\n` +
      `    silver: require("../../assets/frontier-map/symbols/${key}-silver.png"),\n` +
      `    gold: require("../../assets/frontier-map/symbols/${key}-gold.png"),\n` +
      `  },`,
  );

  writeFileSync(
    GENERATED_IMAGE,
    header +
      `import type { ImageSourcePropType } from "react-native";\n\n` +
      `import type { FrontierFacility } from "@/db/schema";\n\n` +
      `/** The Battle Frontier Pass island map, stored at ${SPRITE_SCALE}×. */\n` +
      `export const FRONTIER_MAP_IMAGE: ImageSourcePropType = require("../../assets/frontier-map/frontier.png");\n\n` +
      `/** Official Silver and Gold Frontier Symbol medals, stored at ${SPRITE_SCALE}× (64×64). */\n` +
      `export const FRONTIER_SYMBOL_IMAGES: Record<\n` +
      `  FrontierFacility,\n` +
      `  { silver: ImageSourcePropType; gold: ImageSourcePropType }\n` +
      `> = {\n` +
      `${symbolLines.join("\n")}\n` +
      `};\n`,
  );

  const landmarkLines = landmarks.map(
    (l) => `  { key: "${l.key}", x: ${l.x}, y: ${l.y}, shape: "${l.shape}" },`,
  );

  writeFileSync(
    GENERATED,
    header +
      `import type { FrontierFacility } from "@/db/schema";\n\n` +
      `export type FrontierMapLandmark = {\n` +
      `  key: FrontierFacility;\n` +
      `  /** Center X in GBA pixels within the cropped map. */\n` +
      `  x: number;\n` +
      `  /** Center Y in GBA pixels within the cropped map. */\n` +
      `  y: number;\n` +
      `  /** Game's map cursor highlight shape. */\n` +
      `  shape: "square" | "rectangle";\n` +
      `};\n\n` +
      `/** Cropped Battle Frontier map dimensions in GBA pixels. */\n` +
      `export const FRONTIER_MAP_SIZE = { width: ${picture.width}, height: ${picture.height} } as const;\n\n` +
      `/** Exact facility locations from pokeemerald's sMapLandmarks. */\n` +
      `export const FRONTIER_MAP_LANDMARKS: readonly FrontierMapLandmark[] = [\n` +
      `${landmarkLines.join("\n")}\n` +
      `];\n`,
  );

  console.log(
    `Wrote assets/frontier-map/frontier.png (${picture.width * SPRITE_SCALE}×${picture.height * SPRITE_SCALE}), ${EXPECTED_KEYS.length * 2} symbol medals, and ${landmarks.length} landmarks`,
  );
}

if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(__filename)
) {
  main();
}
