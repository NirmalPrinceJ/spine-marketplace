import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { buildLiveStatus, EVIDENCE_LEVELS, liveStatusPath, REQUIRED_LEVEL_BY_KIND } from "./live-status.mjs";
import { readJson, root } from "./sources.mjs";

const read = (path) => readJson(join(root, path));
const proofs = read("marketplace/sources/live-proofs.json");
const catalog = read("marketplace/catalog.json");
const status = read(liveStatusPath);
const internal = read("marketplace/internal/marketplace.json");
const external = read("marketplace/external/marketplace.json");
const listings = [
  ...internal.packages.map((pkg) => ({ ...pkg, market: "internal" })),
  ...external.shelves.flatMap((shelf) => shelf.packages.map((pkg) => ({ ...pkg, market: "external" }))),
];

const ALL_PREDICATES = ["contract-verified", "tenant-isolation", "governance-enforced",
  "readback-verified", "credential-scope", "usage-recorded"];
const proof = (overrides = {}) => ({
  id: "p",
  predicates: ALL_PREDICATES,
  kind: "platform-endpoint",
  url: "https://example.test",
  expect: [200],
  status: 200,
  ok: true,
  latencyMs: 1,
  proves: "something observed",
  covers: [],
  level: 2,
  ttlHours: 24,
  expiresAt: new Date(Date.parse(proofs.checkedAt) + 24 * 3600_000).toISOString(),
  ...overrides,
});
const doc = (probes, checkedAt = proofs.checkedAt) => ({
  version: "spine-marketplace-live-proofs.v1",
  checkedAt,
  proofs: probes,
  counts: {},
});
const pkg = (overrides = {}) => ({ id: "a", market: "internal", kind: "mcp", category: "MCP", ...overrides });

test("every committed probe states its level, window and validated outcome", () => {
  assert.equal(proofs.version, "spine-marketplace-live-proofs.v1");
  assert.match(proofs.checkedAt, /^\d{4}-\d{2}-\d{2}T/u);
  for (const probe of proofs.proofs) {
    assert(EVIDENCE_LEVELS[probe.level], `${probe.id} has no evidence level`);
    assert.equal(probe.ok, probe.expect.includes(probe.status), `${probe.id} ok flag disagrees with its status`);
    assert(probe.ttlHours > 0, `${probe.id} has no expiry window`);
    const expiry = Date.parse(probe.expiresAt) - Date.parse(proofs.checkedAt);
    assert.equal(expiry, probe.ttlHours * 3600_000, `${probe.id} expiry does not match its window`);
    assert.match(probe.proves, /^.{10,}$/u, `${probe.id} must state what it proves`);
  }
});

test("an mcp listing cannot be installed from tools/list alone", () => {
  const discovery = buildLiveStatus({ proofs: doc([proof({ level: 3, covers: ["a"], predicates: [] })]), packages: [pkg()] });
  assert.equal(discovery.assign.get("a").evidenceLevel, 3);
  assert.deepEqual(discovery.assign.get("a").installableFor, []);
  assert.equal(discovery.live.length, 0, "authentication is not execution");

  const invoked = buildLiveStatus({ proofs: doc([proof({ level: 5, covers: ["a"] })]), packages: [pkg()] });
  assert.deepEqual(invoked.assign.get("a").installableFor, ["development", "customer_zero", "external"]);
  assert.equal(invoked.live.length, 1);
});

test("profile requirements gate below the kind requirement", () => {
  const service = pkg({ id: "svc", kind: "service" });
  const bound = buildLiveStatus({ proofs: doc([proof({ level: 4, covers: ["svc"] })]), packages: [service] });
  assert.deepEqual(bound.assign.get("svc").installableFor, ["development", "customer_zero"], "external needs execution");
  assert.equal(bound.counts.byProfile.external, 0);
  assert.equal(bound.counts.byProfile.development, 1);

  const authenticated = buildLiveStatus({ proofs: doc([proof({ level: 3, covers: ["svc"] })]), packages: [service] });
  assert.deepEqual(authenticated.assign.get("svc").installableFor, [], "a service requires a bound tenant");
});

test("a drifted contract installs nothing and trust is never taken from the ok flag", () => {
  const drifted = buildLiveStatus({
    proofs: doc([proof({ level: 5, contractDrift: "contract lists 29, server listed 2", covers: ["a"] })]),
    packages: [pkg()],
  });
  assert.equal(drifted.assign.get("a").evidenceLevel, 2, "drift caps evidence at deployed");
  assert.deepEqual(drifted.assign.get("a").installableFor, []);
  assert.deepEqual(drifted.live, []);

  assert.throws(
    () => buildLiveStatus({ proofs: doc([proof({ expect: [200], status: 503, ok: true })]), packages: [pkg()] }),
    /disagrees with its own observation/,
  );
  assert.throws(
    () => buildLiveStatus({ proofs: doc([proof({ ttlHours: undefined, expiresAt: undefined })]), packages: [pkg()] }),
    /expiry window/,
  );
  assert.throws(
    () => buildLiveStatus({ proofs: doc([proof({ level: 9 })]), packages: [pkg()] }),
    /no valid level/,
  );
});

test("expired evidence stops counting and is reported", () => {
  const checkedAt = "2026-12-05T00:00:00.000Z";
  const expired = proof({
    level: 5,
    covers: ["a"],
    expiresAt: "2026-12-03T00:00:00.000Z",
  });
  const result = buildLiveStatus({ proofs: doc([expired], checkedAt), packages: [pkg()] });
  assert.deepEqual(result.live, []);
  assert.deepEqual(result.file.staleProofs, ["p"]);
  assert.equal(result.counts.proofsStale, 1);
});

test("the gate refuses claims its evidence cannot support", () => {
  assert.throws(
    () => buildLiveStatus({ proofs: doc([proof({ covers: ["missing"] })]), packages: [pkg()] }),
    /unknown listing/,
  );
  assert.throws(
    () => buildLiveStatus({ proofs: doc([]), packages: [pkg()] }),
    /at least one probe/,
  );
  assert.throws(
    () => buildLiveStatus({ proofs: doc([proof()]), packages: [pkg({ liveState: "live" })] }),
    /claims live without a passing proof/,
  );
  assert.throws(
    () => buildLiveStatus({ proofs: doc([proof()]), packages: [pkg({ installable: true })] }),
    /claims installable without evidence/,
  );
  assert.throws(
    () => buildLiveStatus({ proofs: doc([proof()]), packages: [pkg({ kind: "unknown-kind" })] }),
    /No evidence requirement for kind/,
  );
});

test("levels do not authorize: predicates must be evidenced separately", () => {
  const mcp = pkg(); // kind mcp requires contract-verified
  const bare = buildLiveStatus({ proofs: doc([proof({ level: 5, covers: ["a"], predicates: [] })]), packages: [mcp] });
  assert.equal(bare.assign.get("a").evidenceLevel, 5);
  assert.deepEqual(bare.assign.get("a").installableFor, [], "an invocation alone proves no contract");
  assert.deepEqual(bare.assign.get("a").missingPredicates, ["contract-verified", "tenant-isolation", "readback-verified"]);

  const contract = buildLiveStatus({
    proofs: doc([proof({ level: 5, covers: ["a"], predicates: ["contract-verified"] })]),
    packages: [mcp],
  });
  assert.deepEqual(contract.assign.get("a").installableFor, ["development"], "customer audiences need isolation evidence");
  assert.deepEqual(contract.assign.get("a").missingPredicates, ["tenant-isolation", "readback-verified"]);

  const isolated = buildLiveStatus({
    proofs: doc([proof({ level: 5, covers: ["a"], predicates: ["contract-verified", "tenant-isolation"] })]),
    packages: [mcp],
  });
  assert.deepEqual(isolated.assign.get("a").installableFor, ["development", "customer_zero"]);
  assert.deepEqual(isolated.assign.get("a").missingPredicates, ["readback-verified"]);

  const readback = buildLiveStatus({
    proofs: doc([proof({ level: 5, covers: ["a"], predicates: ["contract-verified", "tenant-isolation", "readback-verified"] })]),
    packages: [mcp],
  });
  assert.deepEqual(readback.assign.get("a").installableFor, ["development", "customer_zero", "external"]);
  assert.deepEqual(readback.assign.get("a").missingPredicates, []);
});

test("a workflow needs governance and readback, not only a level", () => {
  const workflow = pkg({ id: "wf", kind: "workflow" });
  const executed = buildLiveStatus({ proofs: doc([proof({ level: 6, covers: ["wf"], predicates: [] })]), packages: [workflow] });
  assert.deepEqual(executed.assign.get("wf").installableFor, [], "an execution without governance evidence installs nothing");
  const governed = buildLiveStatus({
    proofs: doc([proof({ level: 6, covers: ["wf"], predicates: ["governance-enforced", "readback-verified", "tenant-isolation"] })]),
    packages: [workflow],
  });
  assert.deepEqual(governed.assign.get("wf").installableFor, ["development", "customer_zero", "external"]);
});

test("predicates accumulate across proofs and unknown ones are refused", () => {
  const mcp = pkg();
  const split = buildLiveStatus({
    proofs: doc([
      proof({ id: "p1", level: 5, covers: ["a"], predicates: ["contract-verified"] }),
      proof({ id: "p2", level: 4, covers: ["a"], predicates: ["tenant-isolation", "readback-verified"] }),
    ]),
    packages: [mcp],
  });
  assert.equal(split.assign.get("a").evidenceLevel, 5, "the highest level wins");
  assert.deepEqual(split.assign.get("a").evidencePredicates, ["contract-verified", "readback-verified", "tenant-isolation"]);
  assert.deepEqual(split.assign.get("a").installableFor, ["development", "customer_zero", "external"]);

  assert.throws(
    () => buildLiveStatus({ proofs: doc([proof({ level: 5, predicates: ["vibes-are-good"] })]), packages: [mcp] }),
    /unknown predicate/,
  );
});

test("the committed catalog matches the published gate", () => {
  const byId = new Map(listings.map((listing) => [listing.id, listing]));
  for (const listing of listings) {
    assert.equal(typeof listing.evidenceLevel, "number", listing.id);
    assert.equal(listing.installable, (listing.installableFor ?? []).length > 0, listing.id);
    if (!listing.installable) assert.equal(listing.evidenceLevel, 1, `${listing.id} has evidence but is not installable`);
    if (listing.installable) {
      const required = Math.max(REQUIRED_LEVEL_BY_KIND[listing.kind] ?? 0, 3);
      assert(listing.evidenceLevel >= required, listing.id);
    }
  }
  assert.deepEqual(status.live, listings.filter((l) => l.installable).map((l) => l.id).sort());
  assert.equal(status.counts.listings, byId.size);
  assert.equal(status.counts.live + status.counts.catalogOnly, byId.size);
  assert.equal(status.evaluatedAt, proofs.checkedAt);
  assert.equal(catalog.liveStatus, liveStatusPath);
  assert.deepEqual(catalog.counts.liveStatus, {
    live: status.counts.live,
    catalogOnly: status.counts.catalogOnly,
    proofsPassed: proofs.counts.passed,
    staleProofs: status.counts.proofsStale,
    byProfile: status.counts.byProfile,
  });
  const digest = `sha256:${createHash("sha256").update(readFileSync(join(root, liveStatusPath), "utf8")).digest("hex")}`;
  assert.equal(catalog.provenance.artifacts.liveStatus, digest);
});
