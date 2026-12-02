import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { gunzipSync } from "node:zlib";
import { adapters, buildSnapshot, indexPath, registriesDir } from "./registries.mjs";
import { root } from "./sources.mjs";

const [mode, path, ...extra] = process.argv.slice(2);
assert(
  extra.length === 0 && (mode === "--from" ? path : mode === undefined && !path),
  "Usage: npm run sync:registry -- [--from <registry-servers.json[.gz]>]",
);
assert.equal(adapters.length, 1, "--from supports one registry adapter");

for (const adapter of adapters) {
  const capture = mode === "--from" ? readCapture(path) : null;
  const entries = capture?.servers ?? await adapter.fetchServers({ log: (line) => console.log(line) });
  const fetchedAt = capture?.fetchedAt ?? new Date().toISOString();
  const { records, invalid } = adapter.normalizeEntries(entries);
  const { index, files } = buildSnapshot(adapter, records, { fetchedAt, invalid });

  // Keep the previous fetch time when no server changed, so an unchanged registry
  // produces no diff and no sync pull request.
  const target = join(root, indexPath(adapter.registry.id));
  if (existsSync(target)) {
    const previous = JSON.parse(readFileSync(target, "utf8"));
    const same = JSON.stringify({ ...previous, fetchedAt: null }) === JSON.stringify({ ...index, fetchedAt: null });
    if (same) {
      console.log(`${adapter.registry.name}: no changes since ${previous.fetchedAt}.`);
      continue;
    }
  }
  rmSync(join(root, registriesDir, adapter.registry.id), { recursive: true, force: true });
  for (const [file, content] of files) {
    mkdirSync(dirname(join(root, file)), { recursive: true });
    writeFileSync(join(root, file), content);
  }
  const { fetched, admitted, rejected } = index.counts;
  console.log(`${adapter.registry.name}: admitted ${admitted} of ${fetched} servers (rejected ${JSON.stringify(rejected)}).`);
}

function readCapture(file) {
  const raw = readFileSync(file);
  const text = file.endsWith(".gz") ? gunzipSync(raw).toString("utf8") : raw.toString("utf8");
  const capture = JSON.parse(text);
  const servers = Array.isArray(capture) ? capture : capture.servers;
  assert(Array.isArray(servers), "Capture has no servers array");
  return { servers, fetchedAt: capture.metadata?.fetchedAt ?? capture.fetchedAt };
}
