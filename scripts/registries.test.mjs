import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import Ajv from "ajv/dist/2020.js";
import * as officialMcp from "./registry-adapters/official-mcp.mjs";
import { buildSnapshot, indexPath, shardOf, verifyRegistries } from "./registries.mjs";
import { readJson, root } from "./sources.mjs";

const validate = new Ajv({ allErrors: true }).compile(readJson(join(root, "marketplace/schemas/registry-server.schema.json")));
const meta = (status = "active", updatedAt = "2026-11-30T00:00:00Z") => ({
  "io.modelcontextprotocol.registry/official": { status, updatedAt, isLatest: true },
});
const entry = (name, server = {}, status) => ({
  server: {
    name, description: `${name} server`, version: "1.0.0",
    repository: { url: `https://github.com/example/${name.split("/")[1]}`, source: "github" },
    remotes: [{ type: "streamable-http", url: `https://mcp.example.com/${name.split("/")[1]}` }],
    ...server,
  },
  _meta: meta(status),
});

test("normalizes registry entries to public discovery metadata", () => {
  const record = officialMcp.normalizeServer({
    server: {
      $schema: "https://static.modelcontextprotocol.io/schemas/2025-12-11/server.schema.json",
      name: "com.example/crm", title: " Example CRM ", description: "CRM records", version: "2.1.0",
      websiteUrl: "https://example.com", repository: { url: "https://github.com/example/crm", source: "github", subfolder: "mcp" },
      icons: [{ src: "https://example.com/icon.png" }],
      remotes: [{ type: "streamable-http", url: "https://mcp.example.com",
        headers: [{ name: "Authorization", description: "Bearer token", isSecret: true }] }],
      packages: [{ registryType: "npm", identifier: "@example/crm-mcp", version: "2.1.0", transport: { type: "stdio" },
        environmentVariables: [{ name: "CRM_URL", description: "Instance URL" }] }],
    },
    _meta: meta(),
  });
  assert.deepEqual(record, {
    name: "com.example/crm", title: "Example CRM", description: "CRM records", version: "2.1.0", status: "active",
    websiteUrl: "https://example.com", repository: "https://github.com/example/crm",
    remotes: [{ type: "streamable-http", url: "https://mcp.example.com" }],
    packages: [{ registryType: "npm", identifier: "@example/crm-mcp", transport: "stdio" }],
    declaresSecrets: true, updatedAt: "2026-11-30T00:00:00Z",
  });
  assert(validate(record), JSON.stringify(validate.errors));
  assert.equal(officialMcp.normalizeServer(entry("com.example/open")).declaresSecrets, false);
  assert.throws(() => officialMcp.normalizeServer({ server: { name: "com.example/x", version: "1" } }), /Missing description/);

  const messy = officialMcp.normalizeServer(entry("com.example/messy", {
    websiteUrl: "Https://Example.com/Path", repository: { url: "git@github.com:example/messy.git" },
    remotes: [{ type: "ws", url: "wss://x" }, { type: "sse", url: "http://insecure" }, { type: "sse", url: "HTTPS://ok.example.com" }],
    packages: [{ registryType: "npm", identifier: "messy", transport: { type: "carrier-pigeon" } }],
  }));
  assert.equal(messy.websiteUrl, "https://Example.com/Path");
  assert.equal(messy.repository, undefined);
  assert.deepEqual(messy.remotes, [{ type: "sse", url: "https://ok.example.com" }]);
  assert.equal(messy.packages, undefined);
  assert(validate(messy), JSON.stringify(validate.errors));

  const { records, invalid } = officialMcp.normalizeEntries([entry("com.example/a"), { server: { name: "com.example/b" } }]);
  assert.deepEqual([records.length, invalid], [1, 1]);
});

test("counts malformed entries as invalid instead of failing the sync", () => {
  const entries = [
    entry("com.example/good"),
    entry("com.example/remotes-object", { remotes: {} }),
    entry("com.example/packages-object", { packages: {} }),
    entry("no-slash-name"),
    { ...entry("com.example/bad-time"), _meta: { "io.modelcontextprotocol.registry/official": { status: "active", updatedAt: 123 } } },
    entry("com.example/null-remote", { remotes: [null, { type: "streamable-http", url: "https://ok.example.com" }] }),
    null,
  ];
  const { records, invalid, examples } = officialMcp.normalizeEntries(entries);
  assert.deepEqual(records.map(({ name }) => name), ["com.example/good", "com.example/null-remote"]);
  assert.deepEqual(records[1].remotes, [{ type: "streamable-http", url: "https://ok.example.com" }]);
  assert.equal(invalid, 5);
  assert.match(examples.join("\n"), /Invalid remotes in com.example\/remotes-object/);

  // Schema validation applies to admitted records only, after the admission policy, so
  // deprecated or uninstallable servers keep their own rejection reasons.
  const candidates = [entry("com.example/keep"), entry("com.example/schema-reject"), entry("com.example/old", {}, "deprecated")]
    .map((item) => officialMcp.normalizeServer(item));
  const { index } = buildSnapshot(officialMcp, candidates, {
    fetchedAt: "2026-12-02T00:00:00Z", invalid, validate: (record) => record.name !== "com.example/schema-reject",
  });
  assert.equal(index.counts.admitted, 1);
  assert.deepEqual([index.counts.rejected.invalid, index.counts.rejected.inactive], [invalid + 1, 1]);
});

test("detects secrets in nested input variables and package transport inputs", () => {
  const secretVariable = { name: "Authorization", value: "Bearer {token}", variables: { token: { isSecret: true } } };
  const cases = [
    { remotes: [{ type: "streamable-http", url: "https://x.example.com", headers: [secretVariable] }] },
    { remotes: [{ type: "streamable-http", url: "https://{tenant}.example.com", variables: { tenant: { isSecret: true } } }] },
    { packages: [{ registryType: "npm", identifier: "a", transport: { type: "streamable-http", url: "http://localhost", headers: [{ name: "X-Key", isSecret: true }] } }] },
    { packages: [{ registryType: "npm", identifier: "a", transport: { type: "stdio" }, packageArguments: [{ type: "named", name: "--key", variables: { key: { isSecret: true } } }] }] },
  ];
  for (const [position, server] of cases.entries()) {
    assert.equal(officialMcp.normalizeServer(entry(`com.example/s${position}`, server)).declaresSecrets, true, `case ${position}`);
  }
  const plain = { packages: [{ registryType: "npm", identifier: "a", transport: { type: "stdio" }, environmentVariables: [{ name: "MODE", variables: { m: {} } }] }] };
  assert.equal(officialMcp.normalizeServer(entry("com.example/plain", plain)).declaresSecrets, false);
});

test("deduplicates by name and applies each admission rule", () => {
  const bulk = Array.from({ length: 11 }, (_, i) => entry(`io.github.bulk/server-${i}`));
  const older = { ...entry("com.example/dup"), _meta: meta("active", "2026-01-01T00:00:00Z") };
  const newer = entry("com.example/dup", { version: "2.0.0" });
  const records = [
    entry("com.example/ok"),
    older, newer,
    entry("com.example/old", {}, "deprecated"),
    entry("com.example/nosource", { repository: undefined }),
    entry("com.example/noinstall", { remotes: undefined }),
    ...bulk,
  ].map((item) => officialMcp.normalizeServer(item));
  const { admitted, rejected } = officialMcp.admit(records);
  assert.deepEqual(admitted.map(({ name }) => name), ["com.example/dup", "com.example/ok"]);
  assert.equal(admitted[0].version, "2.0.0");
  assert.deepEqual(rejected, { duplicate: 1, inactive: 1, noSource: 1, notInstallable: 1, bulkPublisher: 11 });
  const precise = [
    { ...entry("com.example/time"), _meta: meta("active", "2026-11-30T00:00:00.100Z") },
    { ...entry("com.example/time", { version: "0.9.0" }), _meta: meta("active", "2026-11-30T00:00:00Z") },
  ].map((item) => officialMcp.normalizeServer(item));
  assert.equal(officialMcp.admit(precise).admitted[0].updatedAt, "2026-11-30T00:00:00.100Z");

  const snapshot = buildSnapshot(officialMcp, records, { fetchedAt: "2026-12-02T00:00:00Z", invalid: 2 });
  assert.deepEqual(snapshot.index.counts, {
    fetched: records.length + 2, admitted: 2,
    rejected: { invalid: 2, duplicate: 1, inactive: 1, noSource: 1, notInstallable: 1, bulkPublisher: 11 },
  });
});

test("snapshots are deterministic, sharded by name hash and verifiable", () => {
  const records = ["com.a/one", "com.b/two", "com.c/three", "com.d/four"]
    .map((name) => officialMcp.normalizeServer(entry(name)));
  const first = buildSnapshot(officialMcp, records, { fetchedAt: "2026-12-02T00:00:00Z" });
  const second = buildSnapshot(officialMcp, [...records].reverse(), { fetchedAt: "2026-12-02T00:00:00Z" });
  assert.deepEqual([...first.files], [...second.files]);
  assert.equal(first.index.shards.length, 16);
  assert.equal(first.index.shards.reduce((sum, shard) => sum + shard.servers, 0), 4);
  for (const record of records) {
    const file = `marketplace/registries/official-mcp/servers-${shardOf(record.name)}.json`;
    assert(first.files.get(file).includes(JSON.stringify(record)), record.name);
  }

  const dir = mkdtempSync(join(tmpdir(), "registry-"));
  try {
    for (const [path, content] of first.files) {
      mkdirSync(join(dir, path, ".."), { recursive: true });
      writeFileSync(join(dir, path), content);
    }
    assert.equal(verifyRegistries(dir, validate)[0].servers, 4);
    const shard = join(dir, "marketplace/registries/official-mcp", first.index.shards.find((s) => s.servers).file);
    const original = readFileSync(shard, "utf8");
    writeFileSync(shard, original.replace("com.", "org."));
    assert.throws(() => verifyRegistries(dir, validate), /Checksum mismatch/);
    writeFileSync(shard, original);

    const index = join(dir, indexPath("official-mcp"));
    const truncated = { ...first.index, shards: [], counts: { ...first.index.counts, fetched: 0, admitted: 0 } };
    for (const { file } of first.index.shards) rmSync(join(dir, "marketplace/registries/official-mcp", file));
    writeFileSync(index, JSON.stringify(truncated));
    assert.throws(() => verifyRegistries(dir, validate), /must list all 16 shards/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("committed registry snapshot is verified, unverified for trust and summarized in the catalog", () => {
  const [summary] = verifyRegistries(root, validate);
  const catalog = readJson(join(root, "marketplace/catalog.json"));
  const external = readJson(join(root, "marketplace/external/marketplace.json"));
  assert.equal(summary.id, "official-mcp");
  assert.equal(catalog.counts.registryServers, summary.servers);
  assert.equal(catalog.provenance.artifacts["registry.official-mcp"], summary.checksum);
  assert.deepEqual(catalog.registries, [summary.index]);
  const [listed] = external.registries;
  assert.deepEqual([listed.id, listed.servers, listed.trust], ["official-mcp", summary.servers, "unverified"]);
  assert(external.shelves.every((shelf) => shelf.packages.every((pkg) => !pkg.id.includes("/"))),
    "Registry servers must stay out of the Gateway shelves");
});

test("sync refuses a single-page capture that still has a continuation cursor", () => {
  const dir = mkdtempSync(join(tmpdir(), "capture-"));
  const output = join(dir, "out");
  const sync = (capture) => spawnSync(process.execPath, [join(root, "scripts/sync-registry.mjs"), "--from", capture],
    { encoding: "utf8", env: { ...process.env, REGISTRY_SNAPSHOT_ROOT: output } });
  try {
    const page = join(dir, "page.json");
    const servers = [entry("com.example/one")];
    writeFileSync(page, JSON.stringify({ servers, metadata: { count: 1, nextCursor: "com.example/one:1.0.0" } }));
    const refused = sync(page);
    assert.notEqual(refused.status, 0);
    assert.match(refused.stderr, /still has metadata.nextCursor/);
    assert.throws(() => readFileSync(join(output, indexPath("official-mcp"))), /ENOENT/);

    const complete = join(dir, "complete.json");
    writeFileSync(complete, JSON.stringify({ servers, metadata: { count: 1, fetchedAt: "2026-12-02T00:00:00Z" } }));
    assert.equal(sync(complete).status, 0);
    assert.equal(JSON.parse(readFileSync(join(output, indexPath("official-mcp")), "utf8")).counts.admitted, 1);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
