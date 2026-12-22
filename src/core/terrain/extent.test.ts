import { describe, expect, it } from "vitest";
import { clampToTerrain, TERRAIN_SIZE } from "./extent";

const HALF = TERRAIN_SIZE / 2;

describe("clampToTerrain", () => {
  it("keeps a point on the terrain", () => {
    expect(clampToTerrain({ x: 100, z: -200 })).toEqual({ x: 100, z: -200 });
  });

  it("keeps a point on the edge", () => {
    expect(clampToTerrain({ x: HALF, z: -HALF })).toEqual({
      x: HALF,
      z: -HALF,
    });
  });

  it("moves a point past one edge straight onto it", () => {
    expect(clampToTerrain({ x: HALF + 5, z: 10 })).toEqual({ x: HALF, z: 10 });
  });

  it("moves a point past a corner onto the corner", () => {
    expect(clampToTerrain({ x: -HALF - 5, z: HALF + 1 })).toEqual({
      x: -HALF,
      z: HALF,
    });
  });
});
