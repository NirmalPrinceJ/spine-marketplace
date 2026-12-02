import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { buildCanonicalShelves } from "./canonical-catalog.mjs";
import { readJson, root } from "./sources.mjs";

const read = (path) => readJson(join(root, path));
const source = read("marketplace/sources/canonical-catalog.json");
const catalog = read("marketplace/catalog.json");
const mcp = read("marketplace/internal/internal-mcp.json");
const packages = read("marketplace/internal/packages.json");

test("the canonical inventory records where it came from", () => {
  assert.equal(source.version, "spine-marketplace-canonical-catalog.v1");
  assert.equal(source.source.repository, "SpineInnovTech/spineworkspace-live");
  assert.match(source.source.revision, /^[0-9a-f]{7,40}$/u);
  assert.match(source.source.extractedAt, /^\d{4}-\d{2}-\d{2}$/u);
  assert.equal(
    catalog.provenance.artifacts.canonicalCatalog,
    `sha256:${createHash("sha256").update(readFileSync(join(root, "marketplace/sources/canonical-catalog.json"), "utf8")).digest("hex")}`,
  );
});

test("internal MCP services are listed as definitions, not deployments", () => {
  assert.equal(mcp.packages.length, source.services.length);
  const ids = new Set();
  for (const entry of mcp.packages) {
    assert.equal(entry.kind, "mcp");
    assert.equal(entry.category, "Internal MCP");
    assert.match(entry.id, /^mcp-service-[a-z0-9-]+$/u);
    assert(!ids.has(entry.id), `duplicate ${entry.id}`);
    ids.add(entry.id);
    assert.match(entry.path, /^services\//u);
    assert.match(entry.worker, /^spine/u);
    assert.match(entry.note, /definition is not a deployment/u);
    assert.equal(entry.evidenceLevel, 1, "a source definition is level 1");
    assert.equal(entry.installable, false);
    assert.deepEqual(entry.profiles, ["development", "customer_zero", "external"]);
  }
});

test("publishable packages are listed with their real names and versions", () => {
  assert.equal(packages.packages.length, source.packages.length);
  for (const entry of packages.packages) {
    assert.equal(entry.kind, "package");
    assert.equal(entry.category, "SDKs and contracts");
    assert.match(entry.id, /^pkg-[a-z0-9-]+$/u);
    assert.match(entry.path, /^packages\//u);
    assert.equal(entry.evidenceLevel, 1);
    assert.equal(entry.installable, false);
  }
  const names = packages.packages.map((entry) => entry.name).sort();
  assert.deepEqual(names, source.packages.map((pkg) => pkg.name).sort());
});

test("the builder refuses an inventory it cannot trust", () => {
  const base = structuredClone(source);
  assert.throws(() => buildCanonicalShelves({ catalog: { ...base, version: "v0" } }), /Unrecognized canonical catalog/);
  assert.throws(() => buildCanonicalShelves({ catalog: { ...base, source: { ...base.source, revision: "" } } }), /source revision/);
  assert.throws(() => buildCanonicalShelves({ catalog: { ...base, services: [] } }), /No internal MCP services/);
  assert.throws(() => buildCanonicalShelves({ catalog: { ...base, packages: [] } }), /No publishable packages/);
  assert.throws(
    () => buildCanonicalShelves({ catalog: { ...base, services: [{ ...base.services[0], worker: "" }] } }),
    /no Worker name/,
  );
  assert.throws(
    () => buildCanonicalShelves({ catalog: { ...base, packages: [{ ...base.packages[0], private: true }] } }),
    /not publishable/,
  );
});

test("the catalog publishes both new shelves", () => {
  const ids = catalog.counts.internal;
  assert.equal(ids, 208, "194 pre-existing internal listings plus 8 services and 6 packages");
  assert.equal(mcp.packages.length, 8);
  assert.equal(packages.packages.length, 6);
});
