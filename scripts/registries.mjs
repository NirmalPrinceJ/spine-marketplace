// Federated registry snapshots. Each registry adapter's admitted servers are stored in
// marketplace/registries/<id>/ as an index plus 16 shards, outside the main catalog, so
// catalog consumers load registry data only when they ask for it.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { json } from "./sources.mjs";
import * as officialMcp from "./registry-adapters/official-mcp.mjs";

export const registriesDir = "marketplace/registries";
export const adapters = [officialMcp];

const shardKeys = [..."0123456789abcdef"];
export const lifecycle = {
  stage: "cataloged",
  trust: "unverified",
  note: "Listed for discovery only. A cataloged server is not trusted or executable in Spine until it is compatibility-verified, selected by an organization, registered in its tenant MCP Pool, authorized and activated in the Platform.",
};

export const sha256 = (text) => `sha256:${createHash("sha256").update(text).digest("hex")}`;
export const shardOf = (name) => createHash("sha256").update(name).digest("hex")[0];
export const indexPath = (id) => `${registriesDir}/${id}/index.json`;

// When a schema validator is passed, admitted records it rejects are counted as invalid,
// so a sync never writes a snapshot that catalog generation would refuse.
export function buildSnapshot(adapter, records, { fetchedAt, invalid = 0, validate = () => true }) {
  const admission = adapter.admit(records);
  const admitted = admission.admitted.filter((record) => validate(record));
  const rejected = { invalid: invalid + admission.admitted.length - admitted.length, ...admission.rejected };
  const dir = `${registriesDir}/${adapter.registry.id}`;
  const files = new Map();
  const shards = shardKeys.map((key) => {
    const servers = admitted.filter((record) => shardOf(record.name) === key);
    const file = `servers-${key}.json`;
    const content = serializeShard(adapter.registry.id, key, servers);
    files.set(`${dir}/${file}`, content);
    return { file, servers: servers.length, sha256: sha256(content) };
  });
  const index = {
    registry: adapter.registry.id,
    name: adapter.registry.name,
    source: {
      site: adapter.registry.site, api: adapter.registry.api,
      apiVersion: adapter.registry.apiVersion, terms: adapter.registry.terms,
    },
    fetchedAt,
    lifecycle,
    policy: adapter.policy,
    counts: { fetched: records.length + invalid, admitted: admitted.length, rejected },
    shards,
  };
  files.set(`${dir}/index.json`, json(index));
  return { index, files };
}

// One server per line keeps diffs reviewable and shards fast to parse.
export function serializeShard(registryId, key, servers) {
  const lines = servers.map((server) => `    ${JSON.stringify(server)}`).join(",\n");
  return `{\n  "registry": ${JSON.stringify(registryId)},\n  "shard": ${JSON.stringify(key)},\n  "servers": [\n${lines}${lines ? "\n" : ""}  ]\n}\n`;
}

// Verifies committed snapshots offline: checksums, counts, record schema, uniqueness,
// policy compliance and that the directory holds nothing else.
export function verifyRegistries(root, validate) {
  const base = join(root, registriesDir);
  const found = existsSync(base) ? readdirSync(base).sort() : [];
  assert.deepEqual(found, adapters.map((adapter) => adapter.registry.id).sort(),
    "Registry snapshots must match the registry adapters");
  return adapters.map((adapter) => {
    const id = adapter.registry.id;
    const dir = join(base, id);
    const indexText = readFileSync(join(dir, "index.json"), "utf8");
    const index = JSON.parse(indexText);
    assert.equal(index.registry, id);
    assert.deepEqual(index.policy, adapter.policy, `${id} snapshot was built with a different admission policy`);
    assert.deepEqual(index.lifecycle, lifecycle);
    assert.deepEqual(index.shards.map((shard) => shard.file), shardKeys.map((key) => `servers-${key}.json`),
      `${id} index must list all ${shardKeys.length} shards`);
    assert.deepEqual(readdirSync(dir).sort(), ["index.json", ...index.shards.map((shard) => shard.file)].sort(),
      `Unexpected files in ${registriesDir}/${id}`);
    const names = new Set();
    const perPublisher = new Map();
    const admitted = [];
    let total = 0;
    for (const [position, shard] of index.shards.entries()) {
      const key = shardKeys[position];
      assert.equal(shard.file, `servers-${key}.json`);
      const content = readFileSync(join(dir, shard.file), "utf8");
      assert.equal(sha256(content), shard.sha256, `Checksum mismatch in ${id}/${shard.file}`);
      const parsed = JSON.parse(content);
      assert.equal(content, serializeShard(id, key, parsed.servers), `${id}/${shard.file} is not in canonical form`);
      assert.equal(parsed.servers.length, shard.servers);
      for (const server of parsed.servers) {
        assert(validate(server), `Invalid ${id} server ${server.name}: ${JSON.stringify(validate.errors)}`);
        assert.equal(shardOf(server.name), key, `${server.name} is in the wrong shard`);
        assert(!names.has(server.name), `Duplicate ${id} server ${server.name}`);
        names.add(server.name);
        const publisher = adapter.publisherOf(server.name);
        perPublisher.set(publisher, (perPublisher.get(publisher) ?? 0) + 1);
        admitted.push(server);
      }
      total += parsed.servers.length;
    }
    for (const server of admitted) {
      assert.equal(adapter.rejection(server, perPublisher.get(adapter.publisherOf(server.name))), null,
        `${server.name} does not meet the admission policy`);
    }
    assert.equal(total, index.counts.admitted, `${id} admitted count does not match its shards`);
    const rejected = Object.values(index.counts.rejected).reduce((sum, count) => sum + count, 0);
    assert.equal(index.counts.fetched, total + rejected, `${id} fetched count does not add up`);
    return {
      id, name: index.name, index: indexPath(id), servers: total,
      fetchedAt: index.fetchedAt, trust: lifecycle.trust, checksum: sha256(indexText),
    };
  });
}
