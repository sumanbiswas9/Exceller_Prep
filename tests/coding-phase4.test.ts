import { describe, expect, it } from "vitest";
import { computeLineDiff, countChangedLines } from "@/lib/coding/diff";
import {
  scorePromptQualityClient,
  shingleJaccardSimilarity,
  validateApproachStep,
  validateDataStructuresStep,
  validateDescribeStep,
  validateReviewStep,
} from "@/lib/coding/scaffold";
import {
  getLedgerSnapshot,
  releaseReservation,
  reserveTokens,
  resetTokenLedgers,
  settleTokens,
} from "@/lib/coding/token-ledger";

describe("AI-Assisted Scaffold Gates & Heuristics", () => {
  it("blocks copied problem statements via shingle-Jaccard similarity >= 0.6", () => {
    const stmt =
      "Given an integer array nums of size n and an integer target return the indices of two distinct elements whose sum equals target in ascending order.";
    const copy = validateDescribeStep(stmt, stmt);
    expect(copy.passed).toBe(false);
    expect(copy.similarity).toBeGreaterThanOrEqual(0.6);

    const own = validateDescribeStep(
      "We receive a list of numbers and a desired sum. We must output two different zero-based positions sorted smallest first whose values add up to that target exactly once.",
      stmt
    );
    expect(own.passed).toBe(true);
    expect(shingleJaccardSimilarity(stmt, "completely different text here")).toBeLessThan(0.2);
  });

  it("validates DS, approach, and review step gates accurately", () => {
    expect(validateDataStructuresStep([], "Using a map helps lookup quickly in linear time overall.").passed).toBe(false);
    expect(
      validateDataStructuresStep(
        ["hash map"],
        "A hash map allows constant time lookup for each complement while scanning the array once safely."
      ).passed
    ).toBe(true);

    expect(validateApproachStep("short plan", "O(n)", "O(n)").passed).toBe(false);
    expect(
      validateApproachStep(
        "1. Create an empty hash map to remember seen numbers and indices. 2. Iterate through the array and compute target minus current element. 3. Check if that complement exists before storing the current value and return both sorted indices immediately.",
        "O(n)",
        "O(n)"
      ).passed
    ).toBe(true);

    expect(
      validateReviewStep({
        sampleTrace: "For 2 7 11 15 target 9 we find 2 at 0 then 7 matches index 0",
        edgeCases: "duplicate numbers, negative values",
        complexityConfirmed: true,
        verificationNote: "Verified complement check runs before inserting current element.",
      }).passed
    ).toBe(true);
  });

  it("penalizes vague prompts and rewards structured prompts", () => {
    const vague = scorePromptQualityClient("write the code");
    const strong = scorePromptQualityClient(
      "Implement using a hash map with steps: loop array, check complement before insert, handle duplicate and negative constraints, return sorted indices."
    );
    expect(strong.score).toBeGreaterThan(vague.score);
    expect(vague.warnings.length).toBeGreaterThan(0);
  });
});

describe("Concurrent-Safe Token Ledger", () => {
  it("prevents concurrent overspend and refunds failed reservations completely", () => {
    resetTokenLedgers();
    const r1 = reserveTokens("att-1", 400, 600); // reserves 1000
    const r2 = reserveTokens("att-1", 400, 600); // reserves remaining 1000
    const r3 = reserveTokens("att-1", 100, 200); // blocked!

    expect(r1.allowed).toBe(true);
    expect(r2.allowed).toBe(true);
    expect(r3.allowed).toBe(false);

    // r1 settles only 250 tokens -> 750 freed
    settleTokens(r1.reservationId!, 250);
    // r2 fails -> 1000 refunded
    releaseReservation(r2.reservationId!);

    const snap = getLedgerSnapshot("att-1");
    expect(snap.used).toBe(250);
    expect(snap.reserved).toBe(0);
    expect(snap.remaining).toBe(1750);
  });
});

describe("Line Diff Helper", () => {
  it("counts changed lines accurately between buggy and fixed snippets", () => {
    const a = "int x = 0;\nfor (int i = 0; i <= n; i++) {}\nreturn x;";
    const b = "int x = 0;\nfor (int i = 0; i < n; i++) {}\nreturn x;";
    expect(countChangedLines(a, b)).toBe(2);
    expect(computeLineDiff(a, b).some((l) => l.type === "removed")).toBe(true);
  });
});
