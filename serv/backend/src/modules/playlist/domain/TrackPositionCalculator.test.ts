import { describe, expect, test } from "bun:test";
import { TrackPositionCalculator } from "./TrackPositionCalculator";

describe("TrackPositionCalculator", () => {
  test("returns initial step position (1000) when playlist is empty", () => {
    expect(TrackPositionCalculator.computeAppendPosition([])).toBe(1000);
  });

  test("appends a track after the last position using step 1000", () => {
    expect(TrackPositionCalculator.computeAppendPosition([1000, 2000])).toBe(3000);
  });

  test("computes midpoint when moving a track between two existing tracks", () => {
    const result = TrackPositionCalculator.computeMovePosition({
      prevPosition: 1000,
      nextPosition: 2000,
    });
    expect(result).toEqual({ position: 1500, needsRebalance: false });
  });

  test("computes position before the first track", () => {
    const result = TrackPositionCalculator.computeMovePosition({
      prevPosition: null,
      nextPosition: 1000,
    });
    expect(result).toEqual({ position: 500, needsRebalance: false });
  });

  test("flags needsRebalance when gap between neighbors becomes too small", () => {
    const result = TrackPositionCalculator.computeMovePosition({
      prevPosition: 1000,
      nextPosition: 1000.0001,
    });
    expect(result.needsRebalance).toBe(true);
  });

  test("flags needsRebalance when moving to the start repeatedly shrinks the position below threshold", () => {
      const result = TrackPositionCalculator.computeMovePosition({
        prevPosition: null,
        nextPosition: 0.001,
      });
      expect(result.position).toBe(0.0005);
      expect(result.needsRebalance).toBe(true);
    });
});