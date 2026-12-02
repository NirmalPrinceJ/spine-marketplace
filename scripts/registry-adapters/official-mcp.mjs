// Adapter for the Official MCP Registry (https://registry.modelcontextprotocol.io).
// The registry publishes an unauthenticated read API for aggregators and asks them to
// sync infrequently and keep their own copy:
// https://github.com/modelcontextprotocol/registry/blob/main/docs/modelcontextprotocol-io/registry-aggregators.mdx
import assert from "node:assert/strict";

export const registry = {
  id: "official-mcp",
  name: "Official MCP Registry",
  site: "https://registry.modelcontextprotocol.io",
  api: "https://registry.modelcontextprotocol.io/v0.1/servers",
  apiVersion: "v0.1",
  terms: "https://github.com/modelcontextprotocol/registry/blob/main/docs/modelcontextprotocol-io/registry-aggregators.mdx",
};

// Admission keeps discovery useful: a server must be active, say where its source or
// homepage is, be installable or reachable, and come from a publisher that has not
// bulk-published more than maxServersPerPublisher servers.
export const policy = {
  status: "active",
  requireSourceOrWebsite: true,
  requireRemoteOrPackage: true,
  maxServersPerPublisher: 10,
};

const officialMeta = "io.modelcontextprotocol.registry/official";
const transports = new Set(["stdio", "streamable-http", "sse"]);

export async function fetchServers({ fetchImpl = fetch, pageSize = 100, log = () => {} } = {}) {
  const entries = [];
  let cursor;
  do {
    const url = new URL(registry.api);
    url.searchParams.set("limit", String(pageSize));
    url.searchParams.set("version", "latest");
    if (cursor) url.searchParams.set("cursor", cursor);
    const page = await getJson(url, fetchImpl);
    assert(Array.isArray(page.servers), "Registry page has no servers array");
    entries.push(...page.servers);
    cursor = page.metadata?.nextCursor;
    if (entries.length % 10_000 < pageSize) log(`Fetched ${entries.length} servers`);
  } while (cursor);
  return entries;
}

async function getJson(url, fetchImpl) {
  for (let attempt = 0; ; attempt += 1) {
    try {
      const response = await fetchImpl(url, {
        headers: { accept: "application/json" },
        signal: AbortSignal.timeout(60_000),
      });
      if (response.ok) return await response.json();
      if (attempt >= 4 || (response.status < 500 && response.status !== 429)) {
        throw new Error(`Registry returned HTTP ${response.status} for ${url}`);
      }
    } catch (error) {
      if (attempt >= 4) throw error;
    }
    await new Promise((resolve) => setTimeout(resolve, 1000 * 2 ** attempt));
  }
}

// Keeps only public discovery metadata. Credentials, argument templates and descriptions
// of inputs are dropped; only whether the server declares a secret input is recorded.
export function normalizeServer(entry) {
  const server = entry?.server;
  assert(server && typeof server === "object", "Registry entry has no server object");
  const name = requiredText(server.name, "name");
  const meta = entry._meta?.[officialMeta] ?? {};
  // Remotes must be HTTPS with a known transport; anything else is dropped rather than
  // listed, so a server left with no usable remote or package is rejected as not installable.
  const remotes = (server.remotes ?? []).flatMap((remote) => {
    const url = link(remote?.url);
    return transports.has(remote?.type) && remote.type !== "stdio" && url?.startsWith("https://")
      ? [{ type: remote.type, url }] : [];
  });
  const packages = (server.packages ?? []).flatMap((pkg) => {
    const registryType = optionalText(pkg?.registryType);
    const identifier = optionalText(pkg?.identifier);
    const transport = pkg?.transport?.type;
    return registryType && identifier && transports.has(transport) ? [{ registryType, identifier, transport }] : [];
  });
  const repository = link(server.repository?.url);
  const websiteUrl = link(server.websiteUrl);
  const title = optionalText(server.title);
  return {
    name,
    ...(title && { title }),
    description: requiredText(server.description, `description in ${name}`),
    version: requiredText(server.version, `version in ${name}`),
    status: requiredText(meta.status ?? "active", `status in ${name}`),
    ...(websiteUrl && { websiteUrl }),
    ...(repository && { repository }),
    ...(remotes.length && { remotes }),
    ...(packages.length && { packages }),
    declaresSecrets: declaresSecrets(server),
    ...(meta.updatedAt && { updatedAt: meta.updatedAt }),
  };
}

// Normalizes every entry, counting the ones that lack required metadata instead of
// failing the whole sync on them.
export function normalizeEntries(entries) {
  const records = [];
  let invalid = 0;
  for (const entry of entries) {
    try {
      records.push(normalizeServer(entry));
    } catch (error) {
      if (!(error instanceof assert.AssertionError)) throw error;
      invalid += 1;
    }
  }
  return { records, invalid };
}

function declaresSecrets(server) {
  const inputs = [
    ...(server.remotes ?? []).flatMap((remote) => [
      ...(remote.headers ?? []), ...Object.values(remote.variables ?? {}),
    ]),
    ...(server.packages ?? []).flatMap((pkg) => [
      ...(pkg.environmentVariables ?? []), ...(pkg.packageArguments ?? []), ...(pkg.runtimeArguments ?? []),
    ]),
  ];
  return inputs.some((input) => input?.isSecret === true);
}

export function publisherOf(name) {
  return name.split("/")[0];
}

// Deduplicates by server name, keeping the most recently updated record (the later one
// on a tie), then applies the admission policy.
export function admit(records) {
  const byName = new Map();
  for (const record of records) {
    const current = byName.get(record.name);
    if (!current || (record.updatedAt ?? "") >= (current.updatedAt ?? "")) byName.set(record.name, record);
  }
  const unique = [...byName.values()];
  const perPublisher = new Map();
  for (const record of unique) {
    const publisher = publisherOf(record.name);
    perPublisher.set(publisher, (perPublisher.get(publisher) ?? 0) + 1);
  }
  const rejected = { duplicate: records.length - unique.length, inactive: 0, noSource: 0, notInstallable: 0, bulkPublisher: 0 };
  const admitted = [];
  for (const record of unique) {
    const reason = rejection(record, perPublisher.get(publisherOf(record.name)));
    if (reason) rejected[reason] += 1;
    else admitted.push(record);
  }
  admitted.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  return { admitted, rejected };
}

export function rejection(record, publisherServers) {
  if (record.status !== policy.status) return "inactive";
  if (policy.requireSourceOrWebsite && !record.repository && !record.websiteUrl) return "noSource";
  if (policy.requireRemoteOrPackage && !record.remotes && !record.packages) return "notInstallable";
  if (publisherServers > policy.maxServersPerPublisher) return "bulkPublisher";
  return null;
}

function requiredText(value, field) {
  assert(typeof value === "string" && value.trim(), `Missing ${field}`);
  return value.trim();
}

// Accepts only http(s) links and lowercases the scheme, so "Https://x" becomes "https://x".
function link(value) {
  const text = optionalText(value);
  const scheme = text?.match(/^https?:\/\//iu)?.[0];
  return scheme ? scheme.toLowerCase() + text.slice(scheme.length) : undefined;
}

function optionalText(value) {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}
