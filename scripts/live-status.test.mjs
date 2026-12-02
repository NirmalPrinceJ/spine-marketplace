import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { buildLiveStatus, liveStatusPath } from "./live-status.mjs";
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

test("every probe records an observed status and an expectation", () => {
  assert.equal(proofs.version, "spine-marketplace-live-proofs.v1");
  assert.match(proofs.checkedAt, /^\d{4}-\d{2}-\d{2}T/u);
  for (const proof of proofs.proofs) {
    assert.match(proof.url, /^https:\/\//u, proof.id);
    assert(Array.isArray(proof.expect) && proof.expect.length > 0, proof.id);
    assert.equal(proof.ok, proof.expect.includes(proof.status), `${proof.id} ok flag disagrees with its status`);
    assert.match(proof.proves, /^.{10,}$/u, `${proof.id} must state what it proves`);
    if (proof.status === null) assert(proof.error, `${proof.id} has no status and no error`);
  }
  assert.equal(proofs.counts.passed, proofs.proofs.filter((p) => p.ok).length);
  assert.equal(proofs.counts.failed, proofs.proofs.filter((p) => !p.ok).length);
});

test("a listing is installable only when a passing probe covers it", () => {
  const covered = new Set(proofs.proofs.filter((p) => p.ok).flatMap((p) => p.covers));
  for (const listing of listings) {
    assert(["live", "catalog-only"].includes(listing.liveState), listing.id);
    assert.equal(listing.installable, listing.liveState === "live", listing.id);
    assert.equal(listing.liveState === "live", covered.has(listing.id), `${listing.id} disagrees with its evidence`);
  }
  assert.deepEqual(status.live, [...covered].filter((id) => listings.some((l) => l.id === id)).sort());
  assert.equal(status.counts.live, status.live.length);
  assert.equal(status.counts.catalogOnly, listings.length - status.live.length);
  assert.equal(status.counts.listings, listings.length);
});

test("the catalog manifest publishes the gate and its checksum", () => {
  assert.equal(catalog.liveStatus, liveStatusPath);
  assert.deepEqual(catalog.counts.liveStatus, {
    live: status.counts.live,
    catalogOnly: status.counts.catalogOnly,
    proofsPassed: proofs.counts.passed,
  });
  const digest = `sha256:${createHash("sha256").update(readFileSync(join(root, liveStatusPath), "utf8")).digest("hex")}`;
  assert.equal(catalog.provenance.artifacts.liveStatus, digest);
  assert.equal(status.evidence, "marketplace/sources/live-proofs.json");
  assert.equal(status.checkedAt, proofs.checkedAt);
});

test("the gate refuses evidence it cannot support", () => {
  const packages = [
    { id: "a", market: "internal", kind: "mcp", category: "MCP" },
    { id: "b", market: "external", kind: "connector", category: "Apps" },
  ];
  const proof = (overrides = {}) => ({
    id: "p", kind: "platform-endpoint", url: "https://example.test", expect: [200],
    status: 200, ok: true, latencyMs: 1, proves: "something observed", covers: [], ...overrides,
  });
  const doc = (probes) => ({ version: "spine-marketplace-live-proofs.v1", checkedAt: proofs.checkedAt, proofs: probes, counts: {} });

  const passed = buildLiveStatus({ proofs: doc([proof({ covers: ["a"] })]), packages });
  assert.equal(passed.assign.get("a").liveState, "live");
  assert.equal(passed.assign.get("b").liveState, "catalog-only");
  assert.deepEqual(passed.live, ["a"]);

  const failed = buildLiveStatus({ proofs: doc([proof({ status: 503, ok: false, covers: ["a"] })]), packages });
  assert.equal(failed.assign.get("a").liveState, "catalog-only", "a failing probe must not install anything");
  assert.deepEqual(failed.live, []);

  assert.throws(() => buildLiveStatus({ proofs: doc([proof({ covers: ["missing"] })]), packages }), /unknown listing/);
  assert.throws(
    () => buildLiveStatus({ proofs: doc([]), packages }),
    /at least one probe/,
  );
  assert.throws(
    () => buildLiveStatus({ proofs: doc([proof()]), packages: [{ ...packages[0], liveState: "live" }] }),
    /claims live without a passing proof/,
  );
  assert.throws(
    () => buildLiveStatus({ proofs: doc([proof()]), packages: [{ ...packages[0], installable: true }] }),
    /claims installable without a passing proof/,
  );
});

test("no listing is published as installable while its capability is unproven", () => {
  // The catalog currently has zero bound proofs. This test documents that state
  // rather than asserting it stays empty: it fails loudly once a listing claims
  // live without evidence reaching the manifest.
  const claimed = listings.filter((listing) => listing.installable || listing.liveState === "live").map((l) => l.id);
  assert.deepEqual(claimed.sort(), status.live);
  for (const id of claimed) {
    const listing = listings.find((l) => l.id === id);
    assert(Array.isArray(listing.liveProofs) && listing.liveProofs.length > 0, `${id} is live with no proof reference`);
  }
});
