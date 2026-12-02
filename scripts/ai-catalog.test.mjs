import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import Ajv2020 from "ajv/dist/2020.js";
import { buildLiveStatus } from "./live-status.mjs";
import { readJson, root } from "./sources.mjs";

const read = (path) => readJson(join(root, path));
const providers = read("marketplace/sources/ai-providers.json");
const models = read("marketplace/sources/ai-models.json");
const providerPackages = read("marketplace/external/ai-providers.json").packages;
const modelPackages = read("marketplace/external/ai-models.json").packages;
const catalog = read("marketplace/catalog.json");
const proofs = read("marketplace/sources/live-proofs.json");
const schema = read("marketplace/schemas/package.schema.json");
const validate = new Ajv2020({ allErrors: true, strict: false }).compile(schema);

test("providers are catalogued without asserting a capability or a credential", () => {
  assert.equal(providers.version, "spine-marketplace-ai-providers.v1");
  assert.equal(providers.verified, false);
  assert.equal(providerPackages.length, providers.providers.length);
  const ids = new Set();
  for (const pkg of providerPackages) {
    assert.equal(pkg.kind, "provider");
    assert(!ids.has(pkg.id), `duplicate provider listing ${pkg.id}`);
    ids.add(pkg.id);
    assert.deepEqual(pkg.profiles, ["development", "customer_zero", "external"]);
    assert.equal(pkg.verified, false, `${pkg.id} must not claim verification`);
    assert.deepEqual(pkg.capabilities, [], `${pkg.id} must not assert capabilities it has not proven`);
    assert.deepEqual(pkg.deploymentModes, [...pkg.deploymentModes].sort(), `${pkg.id} modes must be sorted`);
    assert.equal(pkg.liveState, "catalog-only");
    assert.equal(pkg.installable, false);
    assert.equal(pkg.evidenceLevel, 1);
  }
  const tiers = new Set(providerPackages.map((pkg) => pkg.tier));
  assert.deepEqual([...tiers].sort(), ["cloud", "foundation", "gateway", "self-hosted"]);
});

test("models come from a recorded public inventory, not from assumptions", () => {
  assert.equal(models.version, "spine-marketplace-ai-models.v1");
  assert.match(models.source.url, /^https:\/\//u);
  assert.match(models.source.fetchedAt, /^\d{4}-\d{2}-\d{2}T/u);
  assert.equal(models.count, models.models.length);
  assert.equal(modelPackages.length, models.models.length);
  const digest = `sha256:${createHash("sha256").update(JSON.stringify(models.models)).digest("hex")}`;
  assert.equal(models.digest, digest, "the recorded digest must describe the committed inventory");
  assert.equal(catalog.provenance.artifacts.aiModels,
    `sha256:${createHash("sha256").update(readFileSync(join(root, "marketplace/sources/ai-models.json"), "utf8")).digest("hex")}`);

  const providerIds = new Set(providerPackages.map((pkg) => pkg.providerId));
  const listed = new Set();
  for (const pkg of modelPackages) {
    assert.equal(pkg.kind, "model");
    assert.match(pkg.id, /^[a-z0-9][a-z0-9_-]*$/u, `${pkg.id} is not a valid catalog id`);
    assert(!listed.has(pkg.id), `duplicate model listing ${pkg.id}`);
    listed.add(pkg.id);
    assert.equal(pkg.upstreamModelId.includes("/"), true, `${pkg.id} lost its upstream id`);
    assert(["preview", "stable", "deprecated"].includes(pkg.lifecycle), pkg.id);
    assert.equal(typeof pkg.pricingPerToken.prompt, "number");
    assert.equal(pkg.liveState, "catalog-only", "a listed model has not been invoked");
    if (pkg.providerId) assert(providerIds.has(pkg.providerId), `${pkg.id} points at an unlisted provider`);
  }
  const unlisted = modelPackages.filter((pkg) => !pkg.providerId);
  assert(unlisted.length > 0, "expected vendors with no provider listing to stay vendor-only");
  assert(unlisted.every((pkg) => pkg.vendorId), "an unlisted vendor must keep its vendor id");
});

test("every generated listing still satisfies the package contract after assignment", () => {
  const sample = [...providerPackages.slice(0, 3), ...modelPackages.slice(0, 3),
    read("marketplace/internal/mcp.json").packages[0]];
  for (const pkg of sample) {
    assert(validate(pkg), `${pkg.id}: ${JSON.stringify(validate.errors)}`);
  }
});

test("providers need a bound credential and models need an invocation", () => {
  const doc = (probes) => ({ version: "spine-marketplace-live-proofs.v1", checkedAt: proofs.checkedAt, proofs: probes, counts: {} });
  const ALL = ["contract-verified", "tenant-isolation", "governance-enforced",
    "readback-verified", "credential-scope", "usage-recorded"];
  const p = (level) => ({
    id: "p", kind: "platform-endpoint", url: "https://example.test", expect: [200], status: 200, ok: true,
    latencyMs: 1, proves: "observed", covers: ["x"], level, predicates: ALL, ttlHours: 24,
    expiresAt: new Date(Date.parse(proofs.checkedAt) + 3600_000).toISOString(),
  });
  const provider = { id: "x", market: "external", kind: "provider", category: "AI providers" };
  const model = { id: "x", market: "external", kind: "model", category: "AI models" };

  assert.deepEqual(buildLiveStatus({ proofs: doc([p(3)]), packages: [provider] }).assign.get("x").installableFor, []);
  assert.deepEqual(buildLiveStatus({ proofs: doc([p(4)]), packages: [provider] }).assign.get("x").installableFor,
    ["development", "customer_zero"], "an external customer needs more than a bound credential");
  assert.deepEqual(buildLiveStatus({ proofs: doc([p(5)]), packages: [provider] }).assign.get("x").installableFor,
    ["development", "customer_zero", "external"]);
  assert.equal(buildLiveStatus({ proofs: doc([p(4)]), packages: [model] }).live.length, 0,
    "a model listed by a provider catalog is not a running model");
  assert.equal(buildLiveStatus({ proofs: doc([p(5)]), packages: [model] }).live.length, 1);
});
