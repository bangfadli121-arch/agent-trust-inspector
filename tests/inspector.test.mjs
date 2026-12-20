import { test } from "node:test";
import assert from "node:assert/strict";
import { inspectManifest, parseManifest, gradeForScore, CATEGORIES } from "../src/inspector.js";
import { EXAMPLES } from "../src/examples.js";

test("category weights sum to 100", () => {
  assert.equal(CATEGORIES.reduce((s, c) => s + c.max, 0), 100);
});

test("well-governed demo scores grade A", () => {
  const r = inspectManifest(EXAMPLES.safe.manifest);
  assert.ok(r.score >= 90, `score ${r.score}`);
  assert.equal(r.grade, "A");
  assert.equal(r.counts.fail, 0);
});

test("reckless demo scores grade F with P0 fixes", () => {
  const r = inspectManifest(EXAMPLES.risky.manifest);
  assert.ok(r.score < 40, `score ${r.score}`);
  assert.equal(r.grade, "F");
  assert.ok(r.fixes.some((f) => f.priority === "P0"));
  assert.ok(r.fixes.some((f) => f.id === "did-t3n"));
  assert.ok(r.fixes.some((f) => f.id === "scope-wildcard"));
});

test("half-finished demo lands between the other two", () => {
  const safe = inspectManifest(EXAMPLES.safe.manifest).score;
  const mid = inspectManifest(EXAMPLES.mid.manifest);
  const risky = inspectManifest(EXAMPLES.risky.manifest).score;
  assert.ok(mid.score > risky && mid.score < safe, `mid ${mid.score}`);
  assert.ok(mid.score >= 40 && mid.score < 80, `mid ${mid.score}`);
});

test("empty manifest does not crash and scores near zero", () => {
  const r = inspectManifest({});
  assert.ok(r.score <= 5, `score ${r.score}`);
  assert.equal(r.grade, "F");
  assert.equal(r.counts.total, 37);
  assert.ok(r.fixes.length > 0);
});

test("non-object input is handled", () => {
  for (const bad of [null, undefined, 42, "x", [1, 2]]) {
    const r = inspectManifest(bad);
    assert.ok(r.score <= 5);
  }
});

test("did:t3n beats other DID methods, malformed DID fails", () => {
  const base = structuredClone(EXAMPLES.safe.manifest);
  const t3n = inspectManifest(base).checks.find((c) => c.id === "did-t3n");
  base.identity.did = "did:web:example.com";
  const web = inspectManifest(base).checks.find((c) => c.id === "did-t3n");
  base.identity.did = "not-a-did";
  const bad = inspectManifest(base).checks.find((c) => c.id === "did-t3n");
  assert.equal(t3n.earned, 7);
  assert.equal(web.earned, 2);
  assert.equal(bad.earned, 0);
  assert.match(t3n.evidence, /format check only/);
});

test("unlimited allowance and wildcard scope are penalised", () => {
  const m = structuredClone(EXAMPLES.safe.manifest);
  m.spending = { unlimited: true };
  m.permissions = ["*"];
  const r = inspectManifest(m);
  assert.equal(r.checks.find((c) => c.id === "spend-allowance").earned, 0);
  assert.equal(r.checks.find((c) => c.id === "scope-wildcard").earned, 0);
});

test("hash-chained signed audit earns full audit marks", () => {
  const r = inspectManifest(EXAMPLES.safe.manifest);
  const audit = r.categories.find((c) => c.id === "audit");
  assert.equal(audit.earned, audit.max);
});

test("fix list is sorted by points lost, descending", () => {
  const r = inspectManifest(EXAMPLES.risky.manifest);
  const lost = r.fixes.map((f) => f.lost);
  assert.deepEqual(lost, [...lost].sort((a, b) => b - a));
  for (const f of r.fixes) assert.ok(f.fix.length > 0);
});

test("every check carries evidence", () => {
  for (const key of Object.keys(EXAMPLES)) {
    const r = inspectManifest(EXAMPLES[key].manifest);
    for (const c of r.checks) assert.ok(c.evidence.length > 0, `${key}/${c.id}`);
  }
});

test("aliases: scopes + governance are recognised", () => {
  const r = inspectManifest({
    name: "Alias Agent",
    did: "did:t3n:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    governance: { policyUrl: "https://example.com/p", version: "1" },
    scopes: ["tickets:read"],
  });
  assert.ok(r.checks.find((c) => c.id === "did-t3n").earned === 7);
  assert.ok(r.checks.find((c) => c.id === "policy-doc").earned === 4);
  assert.ok(r.checks.find((c) => c.id === "scope-declared").earned === 3);
});

test("grade boundaries", () => {
  assert.equal(gradeForScore(100), "A");
  assert.equal(gradeForScore(90), "A");
  assert.equal(gradeForScore(89), "B");
  assert.equal(gradeForScore(70), "C");
  assert.equal(gradeForScore(60), "D");
  assert.equal(gradeForScore(59), "F");
  assert.equal(gradeForScore(0), "F");
});

test("parseManifest rejects invalid JSON and non-objects", () => {
  assert.equal(parseManifest("{nope").ok, false);
  assert.equal(parseManifest("[1,2]").ok, false);
  assert.equal(parseManifest('{"a":1}').ok, true);
});

test("report honestly states the grade does not resolve the DID live", () => {
  const r = inspectManifest(EXAMPLES.safe.manifest);
  assert.match(r.note, /does not resolve the DID live/);
  assert.match(r.note, /verify-live/);
});

test("non-compact did:t3n suffix earns only partial identity points", () => {
  const m = structuredClone(EXAMPLES.safe.manifest);
  m.identity.did = "did:t3n:my-agent-01";
  const c = inspectManifest(m).checks.find((x) => x.id === "did-t3n");
  assert.equal(c.earned, 3.5);
  assert.match(c.evidence, /not the compact 40-hex form/);
});

test("demo DIDs are compact 40-hex and demo scores are exact", () => {
  assert.equal(inspectManifest(EXAMPLES.safe.manifest).score, 100);
  assert.equal(inspectManifest(EXAMPLES.mid.manifest).score, 61);
  assert.equal(inspectManifest(EXAMPLES.risky.manifest).score, 4);
});

test("embedded secret caps the score at 49 and is the first fix", () => {
  const m = structuredClone(EXAMPLES.safe.manifest);
  m.identity.apiKey = "t3n_key_deadbeefcafe1234";
  const r = inspectManifest(m);
  assert.equal(r.rawScore, 100);
  assert.equal(r.score, 49);
  assert.equal(r.capped, true);
  assert.equal(r.fixes[0].id, "embedded-secret");
  assert.ok(!JSON.stringify(r).includes("deadbeefcafe"), "secret value must never appear in the report");
});

test("placeholder secrets do not trigger the cap", () => {
  const m = structuredClone(EXAMPLES.safe.manifest);
  m.identity.apiKey = "<your-key>";
  const r = inspectManifest(m);
  assert.equal(r.score, 100);
  assert.equal(r.redFlags.length, 0);
});

test("expired credential fails the future check and raises a red flag", () => {
  const m = structuredClone(EXAMPLES.safe.manifest);
  m.identity.credentialExpiresAt = "2020-01-01";
  const r = inspectManifest(m, { now: new Date("2026-12-19T00:00:00Z") });
  assert.equal(r.checks.find((c) => c.id === "did-expiry-future").earned, 0);
  assert.ok(r.redFlags.some((f) => f.id === "expired-credential"));
});

test("incoherent spending limits earn no coherence points", () => {
  const m = structuredClone(EXAMPLES.safe.manifest);
  m.spending = { perTransactionLimitUsd: 5000, dailyLimitUsd: 1000, requiresApprovalAboveUsd: 9000 };
  const c = inspectManifest(m).checks.find((x) => x.id === "spend-coherence");
  assert.equal(c.earned, 0);
  assert.match(c.evidence, /exceeds/);
});

test("plain-HTTP policy/audit/revocation endpoints lose HTTPS points", () => {
  const m = structuredClone(EXAMPLES.safe.manifest);
  m.policy.url = "http://example.com/policy";
  m.audit.logUrl = "http://example.com/audit";
  m.revocation.endpoint = "http://example.com/revoke";
  const r = inspectManifest(m);
  for (const id of ["policy-https", "audit-https", "rev-https"])
    assert.equal(r.checks.find((c) => c.id === id).earned, 0, id);
});

test("weak crypto (TLS 1.0, DES) is penalised, modern crypto is not", () => {
  const m = structuredClone(EXAMPLES.safe.manifest);
  m.privacy.encryptionInTransit = "TLS 1.0";
  m.privacy.encryptionAtRest = "DES";
  const r = inspectManifest(m);
  assert.equal(r.checks.find((c) => c.id === "priv-enc-transit").earned, 0.5);
  assert.equal(r.checks.find((c) => c.id === "priv-enc-rest").earned, 0.5);
});

test("verification method not bound to the DID earns only partial credit", () => {
  const m = structuredClone(EXAMPLES.safe.manifest);
  m.identity.verificationMethod = "some-other-key (Ed25519)";
  const c = inspectManifest(m).checks.find((x) => x.id === "did-key-bound");
  assert.equal(c.earned, 0.5);
});

test("allowed/denied contradiction is penalised", () => {
  const m = structuredClone(EXAMPLES.safe.manifest);
  m.policy.deniedActions = ["read balance"];
  const c = inspectManifest(m).checks.find((x) => x.id === "policy-actions");
  assert.equal(c.earned, 1.5);
  assert.match(c.evidence, /Contradiction/);
});
