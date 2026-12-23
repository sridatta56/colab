import { describe, expect, it } from "vitest";
import { gradeAttempt } from "./tests";

const qs = [
  { id: "a", correctIndex: 0 },
  { id: "b", correctIndex: 1 },
  { id: "c", correctIndex: 2 },
  { id: "d", correctIndex: 3 },
];

describe("gradeAttempt", () => {
  it("applies +4 / -1 marking and counts skipped questions", () => {
    const r = gradeAttempt(qs, { a: 0, b: 1, c: 0 }, 4, 1);
    expect(r).toEqual({ correct: 2, wrong: 1, skipped: 1, score: 7, totalMarks: 16 });
  });
  it("can go negative", () => {
    expect(gradeAttempt(qs, { a: 1, b: 0 }, 4, 1).score).toBe(-2);
  });
  it("ignores answers to unknown questions", () => {
    expect(gradeAttempt(qs, { zzz: 0 }, 4, 1).skipped).toBe(4);
  });
});
