import { describe, expect, it } from "vitest";

import {
  areaFor,
  areaRects,
  areasAt,
  REGION_MAPS,
  TOWN_MAPS,
} from "./town-map";

describe("Town Map", () => {
  it("places areas where pret puts them (+1 for the picture's margin)", () => {
    expect(areaFor("hoenn", "MAPSEC_ROUTE_119")).toMatchObject({
      name: "Route 119",
      map: "hoenn",
      x: 12,
      y: 1,
      width: 1,
      height: 6,
    });
    expect(areaFor("kanto", "MAPSEC_PALLET_TOWN")).toMatchObject({
      map: "kanto",
      x: 5,
      y: 12,
    });
    // FR/LG's Sevii Islands are on their own maps.
    expect(areaFor("kanto", "MAPSEC_ONE_ISLAND")?.map).toBe("sevii-123");
  });

  it("has no spot for places off the map", () => {
    expect(areaFor("hoenn", "MAPSEC_NAVEL_ROCK")).toBeNull();
  });

  it("lets taps anywhere on Navel Rock and Birth Island match the island", () => {
    // Top tip of Birth Island's triangle sits on (19, 13), one tile above (19, 14).
    expect(areasAt("kanto", "sevii-67", 19, 13).map((a) => a.name)).toEqual([
      "Birth Island",
    ]);
    // Top edge of Navel Rock's circle sits on (11, 8), one tile above (11, 9).
    expect(areasAt("kanto", "sevii-45", 11, 8).map((a) => a.name)).toEqual([
      "Navel Rock",
    ]);
  });

  it("lists a cave before the route it's drawn on", () => {
    const granite = areaFor("hoenn", "MAPSEC_GRANITE_CAVE")!;
    const names = areasAt("hoenn", "hoenn", granite.x, granite.y).map(
      (a) => a.name,
    );
    expect(names[0]).toBe("Granite Cave");
    expect(names.length).toBeGreaterThan(1);
  });

  it("splits Diglett's Cave into its two entrances without covering Route 16", () => {
    const cave = areaFor("kanto", "MAPSEC_DIGLETTS_CAVE")!;
    expect(areaRects(cave)).toEqual([
      { x: 5, y: 6, width: 1, height: 1 },
      { x: 16, y: 10, width: 1, height: 1 },
    ]);
    // Tapping Route 16 (x=9, y=7) only matches Route 16, not Diglett's Cave.
    expect(areasAt("kanto", "kanto", 9, 7).map((a) => a.name)).toEqual([
      "Route 16",
    ]);
    // Both entrances match Diglett's Cave.
    expect(areasAt("kanto", "kanto", 5, 6).map((a) => a.name)).toContain(
      "Diglett's Cave",
    );
    expect(areasAt("kanto", "kanto", 16, 10).map((a) => a.name)).toContain(
      "Diglett's Cave",
    );
  });

  it("keeps every area inside its picture", () => {
    for (const maps of Object.values(REGION_MAPS))
      for (const { id } of maps) {
        const { cols, rows } = TOWN_MAPS[id];
        for (let col = 0; col < cols; col++)
          for (let row = 0; row < rows; row++)
            for (const a of areasAt(
              id === "hoenn" ? "hoenn" : "kanto",
              id,
              col,
              row,
            )) {
              for (const r of areaRects(a)) {
                expect(r.x + r.width).toBeLessThanOrEqual(cols);
                expect(r.y + r.height).toBeLessThanOrEqual(rows);
              }
            }
      }
  });
});
