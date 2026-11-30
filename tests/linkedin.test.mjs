import assert from "node:assert/strict";
import test from "node:test";
import { jobIDFromURL } from "../extension/linkedin.js";

test("recognizes only coherent LinkedIn job URLs", () => {
  assert.equal(jobIDFromURL("https://www.linkedin.com/jobs/view/example-12345/"), "12345");
  assert.equal(jobIDFromURL("https://www.linkedin.com/jobs/search/?currentJobId=12345"), "12345");
  assert.equal(jobIDFromURL("https://www.linkedin.com/feed/?currentJobId=12345"), null);
  assert.equal(jobIDFromURL("https://www.linkedin.com/jobs/view/12345/?currentJobId=67890"), null);
  assert.equal(jobIDFromURL("https://example.com/jobs/view/12345"), null);
});
