import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { DATA_SRC_DIR } from "../import/sources";
import { parseJascPalette, readIndices } from "../sprites/build-sprites";
import {
  encodeMedalFrame,
  EXPECTED_KEYS,
  FRONTIER_MAP_CROP,
  parseFrontierMapLandmarks,
  readPngPalette,
} from "./build-frontier-map";

// The pret sources aren't cloned in CI (npm run import fetches them).
const hasSources = existsSync(
  path.resolve(DATA_SRC_DIR, "pokeemerald/graphics/frontier_pass"),
);

describe("build-frontier-map", () => {
  it.skipIf(!hasSources)(
    "parses all 7 facility landmarks from pokeemerald's frontier_pass.c",
    () => {
      const source = readFileSync(
        path.resolve(DATA_SRC_DIR, "pokeemerald/src/frontier_pass.c"),
        "utf8",
      );
      const landmarks = parseFrontierMapLandmarks(source, FRONTIER_MAP_CROP);
      expect(landmarks).toHaveLength(7);

      const byKey = new Map(landmarks.map((l) => [l.key, l]));
      expect(byKey.get("tower")).toEqual({
        key: "tower",
        x: 73,
        y: 8,
        shape: "square",
      });
      expect(byKey.get("factory")).toEqual({
        key: "factory",
        x: 9,
        y: 35,
        shape: "rectangle",
      });
      expect(byKey.get("pyramid")).toEqual({
        key: "pyramid",
        x: 118,
        y: 9,
        shape: "square",
      });
    },
  );

  it.skipIf(!hasSources)(
    "extracts the 128-colour palette shared by bg.png and map_screen.png",
    () => {
      const bg = readFileSync(
        path.resolve(DATA_SRC_DIR, "pokeemerald/graphics/frontier_pass/bg.png"),
      );
      const map = readFileSync(
        path.resolve(
          DATA_SRC_DIR,
          "pokeemerald/graphics/frontier_pass/map_screen.png",
        ),
      );
      const p1 = readPngPalette(bg);
      const p2 = readPngPalette(map);
      expect(p1).toHaveLength(128);
      expect(p1).toEqual(p2);
    },
  );

  it.skipIf(!hasSources)(
    "slices and scales all 7 Frontier Symbol medals with transparent index 0",
    () => {
      const strip = readFileSync(
        path.resolve(
          DATA_SRC_DIR,
          "pokeemerald/graphics/frontier_pass/medals.png",
        ),
      );
      const goldPal = parseJascPalette(
        readFileSync(
          path.resolve(
            DATA_SRC_DIR,
            "pokeemerald/graphics/frontier_pass/gold.pal",
          ),
          "utf8",
        ),
      );
      for (let i = 0; i < EXPECTED_KEYS.length; i++) {
        const png = encodeMedalFrame(strip, i, goldPal, 4);
        const { width, height, chunks } = readIndices(png);
        expect(width).toBe(64);
        expect(height).toBe(64);
        expect(chunks.some((c) => c.type === "tRNS")).toBe(true);
      }
    },
  );

  it("throws if a facility is missing or out of bounds", () => {
    expect(() => parseFrontierMapLandmarks("no table here")).toThrow(
      /sMapLandmarks/,
    );
    expect(() =>
      parseFrontierMapLandmarks(
        `sMapLandmarks[NUM_FRONTIER_FACILITIES] = {
          [FRONTIER_FACILITY_TOWER] = {a, b, 999, 40, MAP_INDICATOR_SQUARE},
        };`,
      ),
    ).toThrow(/outside cropped map/);
  });
});
