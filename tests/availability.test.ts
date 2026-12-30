import { describe, expect, it } from "vitest";
import { busySpans, fitsAt, freeSpans, openPieces, partsOf, startTimes, totalMin } from "@/lib/availability";

const day = { start: 540, end: 1080 }; // 9 to 6
const colour = partsOf([{ name: "Root colour", applyMin: 45, developMin: 35, finishMin: 40 }]);
const trim = partsOf([{ name: "Fringe trim", applyMin: 30, developMin: 0, finishMin: 0 }]);

describe("availability", () => {
  it("splits a colour into hands-on and developing time", () => {
    expect(totalMin(colour)).toBe(120);
    expect(busySpans(colour, 600, true)).toEqual([{ start: 600, end: 645 }, { start: 680, end: 720 }]);
    expect(busySpans(colour, 600, false)).toEqual([{ start: 600, end: 720 }]);
  });

  it("joins back-to-back hands-on work", () => {
    const visit = partsOf([
      { name: "Root colour", applyMin: 45, developMin: 35, finishMin: 40 },
      { name: "Cut", applyMin: 45, developMin: 0, finishMin: 0 },
    ]);
    expect(busySpans(visit, 780, true)).toEqual([{ start: 780, end: 825 }, { start: 860, end: 945 }]);
  });

  it("fits a short service inside developing time, and only when it is open", () => {
    expect(fitsAt(day, busySpans(colour, 600, true), trim, 645, true)).toBe(true);
    expect(fitsAt(day, busySpans(colour, 600, true), trim, 655, true)).toBe(false);
    expect(fitsAt(day, busySpans(colour, 600, false), trim, 645, false)).toBe(false);
  });

  it("never runs past closing, even while colour develops", () => {
    const starts = startTimes(day, [], colour, true);
    expect(starts[0]).toBe(540);
    expect(starts.at(-1)).toBe(960);
  });

  it("respects the notice a salon asks for", () => {
    expect(startTimes(day, [], trim, true, 607)[0]).toBe(615);
    expect(startTimes(null, [], trim, true)).toEqual([]);
  });

  it("offers the exact minute a gap opens", () => {
    expect(startTimes(day, [{ start: 540, end: 620 }, { start: 650, end: 1080 }], trim, true)).toEqual([620]);
  });

  it("reports what is left of the day", () => {
    expect(freeSpans(day, [{ start: 500, end: 560 }, { start: 700, end: 760 }, { start: 740, end: 800 }])).toEqual([
      { start: 560, end: 700 },
      { start: 800, end: 1080 },
    ]);
    expect(openPieces([540, 555, 900], 30)).toEqual([{ start: 540, end: 585 }, { start: 900, end: 930 }]);
  });
});
