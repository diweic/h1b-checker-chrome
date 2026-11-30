import assert from "node:assert/strict";
import test from "node:test";

import { normalizeResult, researchStage } from "../extension/result.js";

test("accepts the three verdicts and removes unsafe evidence", () => {
  for (const answer of ["yes", "no", "unsure"]) {
    const result = normalizeResult({
      answer,
      summary: " Researched answer. ",
      recentFilings: [{ year: 2025, count: 12, label: "H-1B petition decisions" }],
      evidence: [
        { title: "USCIS", url: "https://uscis.gov/example", note: "Employer record" },
        { title: "Unsafe", url: "javascript:alert(1)", note: "Ignored" }
      ],
      limitations: ["Past filings do not guarantee this role."]
    });
    assert.equal(result.answer, answer);
    assert.equal(result.summary, "Researched answer.");
    assert.equal(result.recentFilings[0].count, 12);
    assert.equal(result.evidence.length, 1);
  }
});

test("rejects an unknown verdict", () => {
  assert.throws(() => normalizeResult({ answer: "maybe", summary: "No", recentFilings: [], evidence: [], limitations: [] }));
});

test("advances through honest estimated research stages", () => {
  assert.equal(researchStage(0), "Searching sources…");
  assert.equal(researchStage(8_000), "Reviewing evidence…");
  assert.equal(researchStage(18_000), "Preparing result…");
});
