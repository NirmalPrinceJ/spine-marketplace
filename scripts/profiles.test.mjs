import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { buildProfiles, profileOrder, profilePath } from "./profiles.mjs";
import { readJson, root } from "./sources.mjs";

const read = (path) => readJson(join(root, path));
const definitions = read("marketplace/sources/profiles.json");
const internal = read("marketplace/internal/marketplace.json");
const external = read("marketplace/external/marketplace.json");
const catalog = read("marketplace/catalog.json");
const declared = [
  ...internal.packages.map((pkg) => ({ ...pkg, market: "internal" })),
  ...external.shelves.flatMap((shelf) => shelf.packages.map((pkg) => ({ ...pkg, market: "external" }))),
];

test("every published listing resolves to the profiles its contract declares", () => {
  const { assign } = buildProfiles({
    definitions,
    packages: declared.map(({ id, market, kind, category, profiles }) => ({ id, market, kind, category, profiles })),
  });
  assert.equal(assign.size, declared.length);
  for (const [id, profiles] of assign) {
    assert(profiles.length > 0, id);
    assert.equal(new Set(profiles).size, profiles.length, id);
    for (const profile of profiles) assert(profileOrder.includes(profile), `${id}: ${profile}`);
    assert.deepEqual(profiles, profileOrder.filter((profile) => profiles.includes(profile)), id);
  }
});

test("generated projections agree with the catalog and with each other", () => {
  const index = read("marketplace/profiles/index.json");
  assert.equal(index.version, definitions.version);
  const documents = new Map(profileOrder.map((id) => [id, read(profilePath(id))]));
  const catalogIds = new Set(declared.map(({ id }) => id));
  for (const [id, doc] of documents) {
    assert.equal(doc.profile, id);
    assert.equal(doc.delivery, "catalog-projection");
    assert.equal(doc.packages.length, index.counts[id]);
    assert.deepEqual(doc.packages, [...doc.packages].sort(), `${id} is not sorted`);
    assert.equal(new Set(doc.packages).size, doc.packages.length, `${id} repeats a package`);
    assert.equal(doc.counts.total, doc.packages.length);
    for (const packageId of doc.packages) assert(catalogIds.has(packageId), `${id} lists unknown package ${packageId}`);
  }
  const development = new Set(documents.get("development").packages);
  const zero = new Set(documents.get("customer_zero").packages);
  const customer = new Set(documents.get("external").packages);
  assert.equal(development.size, catalogIds.size, "Developer must see the whole catalog");
  assert.deepEqual([...zero].filter((id) => !development.has(id)), []);
  assert.deepEqual([...customer].filter((id) => !zero.has(id)), []);
});

test("only an explicit, reasoned override narrows a listing below the default", () => {
  const development = new Set(read(profilePath("development")).packages);
  const customer = new Set(read(profilePath("external")).packages);
  const restricted = [...development].filter((id) => !customer.has(id)).sort();
  assert.deepEqual(restricted, Object.keys(definitions.overrides).sort());
  for (const id of restricted) {
    assert.match(definitions.overrides[id].reason, /^.{20,}$/u, `${id} needs a substantive reason`);
    assert(!definitions.overrides[id].profiles.includes("external"), id);
  }
  const pool = declared.find(({ id }) => id === "tenant-mcp-pool");
  assert.deepEqual(pool.profiles, ["development"]);
  assert.deepEqual(declared.find(({ id }) => id === "spine-tools-mcp").profiles, profileOrder);
});

test("domain skills and workflows are consumable by every profile", () => {
  const customer = new Set(read(profilePath("external")).packages);
  const scoped = declared.filter(({ domainId }) => domainId);
  assert(scoped.length >= 100, "expected the full domain pack projection");
  for (const { id } of scoped) assert(customer.has(id), `External customer cannot discover ${id}`);
});

test("catalog manifest publishes the profile contract and its checksums", () => {
  assert.equal(catalog.profiles, "marketplace/profiles/index.json");
  assert.deepEqual(catalog.counts.profiles, {
    development: read(profilePath("development")).packages.length,
    "customer_zero": read(profilePath("customer_zero")).packages.length,
    "external": read(profilePath("external")).packages.length,
  });
  for (const [key, path] of [
    ["profilesIndex", "marketplace/profiles/index.json"],
    ["profilesDevelopment", profilePath("development")],
    ["profilesCustomerZero", profilePath("customer_zero")],
    ["profilesExternal", profilePath("external")],
  ]) {
    assert.match(catalog.provenance.artifacts[key], /^sha256:[0-9a-f]{64}$/u, key);
    const digest = `sha256:${createHash("sha256").update(readFileSync(join(root, path), "utf8")).digest("hex")}`;
    assert.equal(catalog.provenance.artifacts[key], digest, key);
  }
});

test("profile assignment rejects unknown, empty and inconsistent contracts", () => {
  const packages = [
    { id: "a", market: "internal", kind: "mcp", category: "MCP" },
    { id: "b", market: "external", kind: "connector", category: "Apps" },
  ];
  const base = { ...structuredClone(definitions), overrides: {} };
  assert.throws(() => buildProfiles({ definitions: { ...base, version: "v0" }, packages }), /Unrecognized consumption profile/);
  assert.throws(() => buildProfiles({ definitions: { ...base, overrides: { missing: { profiles: ["development"], reason: "x".repeat(24) } } }, packages }), /unknown package/);
  assert.throws(() => buildProfiles({ definitions: { ...base, overrides: { a: { profiles: ["development"], reason: "" } } }, packages }), /needs a reason/);
  assert.throws(() => buildProfiles({ definitions: base, packages: [{ ...packages[0], profiles: [] }] }), /no consumption profile/);
  assert.throws(() => buildProfiles({ definitions: base, packages: [{ ...packages[0], profiles: ["external"] }] }), /superset/);
  assert.throws(() => buildProfiles({ definitions: base, packages: [{ ...packages[0], profiles: ["admin"] }] }), /Unknown profile/);
  assert.throws(() => buildProfiles({ definitions: { ...base, profiles: base.profiles.slice(0, 2) }, packages }), /must declare/);
});

test("profile identifiers are the canonical runtime profile ids", () => {
  assert.deepEqual(profileOrder, ["development", "customer_zero", "external"]);
  assert.deepEqual(definitions.canonical.identifiers, profileOrder);
  assert.match(definitions.canonical.contract, /RUNTIME_PROFILE_AND_ENTRY_CHANNEL_CONTRACT/);
  assert.equal(definitions.canonical.notModelled.length >= 2, true);
  const index = read("marketplace/profiles/index.json");
  assert.deepEqual(index.profiles.map(({ id }) => id), profileOrder);
  for (const doc of profileOrder.map((id) => read(profilePath(id)))) {
    assert.equal(doc.profile, doc.profile.toLowerCase(), `${doc.profile} must keep canonical casing`);
    assert(!doc.profile.includes("-"), `${doc.profile} must use the canonical underscore form`);
  }
});

test("customer zero cannot require engineering scope", () => {
  const zero = read("marketplace/profiles/index.json").profiles.find(({ id }) => id === "customer_zero");
  assert.equal(zero.credentialScope, "internal-business");
  assert(!zero.releaseChannels.includes("experimental"));
  const externalProfile = read("marketplace/profiles/index.json").profiles.find(({ id }) => id === "external");
  assert.deepEqual(externalProfile.releaseChannels, ["stable"]);
  assert.equal(externalProfile.environment, "production");
});
