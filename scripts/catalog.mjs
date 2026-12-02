import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import Ajv from "ajv/dist/2020.js";
import { buildAppShelves } from "./app-shelves.mjs";
import { buildModels, buildProviders, modelShelf, providerShelf } from "./ai-catalog.mjs";
import { buildClaudeMarketplace, claudeMarketplacePath } from "./claude-marketplace.mjs";
import { buildDistribution } from "./distribution.mjs";
import { verifyRegistries } from "./registries.mjs";
import { buildDomainPacks, domainPackPath } from "./domain-packs.mjs";
import { buildLiveStatus, liveStatusPath } from "./live-status.mjs";
import { buildProfiles, profileIndexPath, profileOrder, profilePath } from "./profiles.mjs";
import {
  catalogUrl, gatewayUrl, json, projectGateway, readJson, root, uniqueBy,
} from "./sources.mjs";

const [mode, ...extra] = process.argv.slice(2);
assert(extra.length === 0 && [undefined, "--check"].includes(mode), "Usage: node scripts/catalog.mjs [--check]");
const load = (path) => readJson(join(root, "marketplace", path));
const editorial = load("sources/editorial.json");
const gateway = load("sources/gateway.json");
const contract = load("sources/public-tools.json");
assert.deepEqual(projectGateway({ marketplace: gateway }), gateway, "Gateway snapshot has non-public fields");
assert.equal(contract.name, gateway.internal.spineNetwork.id, "MCP contract and Gateway refer to different servers");
assert.match(contract.source.revision, /^[0-9a-f]{40}$/u);
uniqueBy(contract.tools, (name) => name);

const { packages: distribution, files } = buildDistribution(contract.version);
const hostIds = new Set(gateway.external.aiHosts.map((host) => host.id));
const hostDistribution = new Map(distribution.filter((pkg) => pkg.hostId).map((pkg) => [pkg.hostId, pkg]));
for (const hostId of hostDistribution.keys()) {
  assert(hostIds.has(hostId), `Distribution target has no Gateway host: ${hostId}`);
}

const connectorIds = new Set(gateway.external.apps.map((app) => app.id));
const { shelves: appShelves, remaining: remainingApps } = buildAppShelves(editorial.appShelves, gateway.external);
const [coreApps, composioApps, ...specialtyApps] = appShelves;
const hostAliases = new Map(Object.entries(editorial.hostAliases));
const mcpLegacyIds = new Map(Object.entries(editorial.mcpLegacyIds));

const external = [
  {
    id: "host", name: "Host connectors", category: "AI host", file: "ai-host",
    packages: gateway.external.aiHosts.map((host) => {
      const pkg = hostDistribution.get(host.id);
      return {
        id: hostAliases.get(host.id) ?? host.id, name: host.name, platformId: host.id,
        kind: "plugin", source: "platform-gateway", hostMarketplaceSubmitted: false,
        ...(pkg && { distribution: pkg.manifest }),
        note: "Host entry for the shared Spine Network MCP endpoint.",
      };
    }),
  },
  coreApps,
  composioApps,
  {
    id: "mcp", name: "MCP registry", file: "mcp-registry",
    packages: gateway.external.mcpServers.map(({ id, ...server }) => ({
      ...server,
      id: mcpLegacyIds.get(id) ?? id, platformId: id, kind: "mcp", source: "platform-gateway",
      note: "Third-party MCP listing awaiting tenant registration and authorization.",
    })),
  },
  {
    ...providerShelf,
    packages: buildProviders({ providers: load("sources/ai-providers.json"), profiles: profileOrder }),
  },
  {
    ...modelShelf,
    packages: buildModels({
      models: load("sources/ai-models.json"),
      providers: load("sources/ai-providers.json"),
      profiles: profileOrder,
    }),
  },
  ...specialtyApps,
  {
    id: "apps", name: "More Platform connectors", file: "platform-connectors",
    packages: remainingApps,
  },
];

const network = gateway.internal.spineNetwork;
const workbench = editorial.internalGroups.find((group) => group.id === "workbench");
const domainPacks = buildDomainPacks(load("sources/domain-packs.json"), workbench.packages, contract.tools, connectorIds);
const domainEntries = new Map([["skill", domainPacks.skills], ["workflow", domainPacks.workflows]]);
const internal = [
  {
    id: "host", name: "Host packages", file: "host-packages",
    packages: distribution.map((pkg) => ({
      id: pkg.id, name: pkg.name, kind: pkg.hostId ? "plugin" : "mcp",
      source: pkg.hostId ? "spine-catalog" : "platform-gateway",
      ...(!pkg.hostId && { platformId: network.id }),
      distribution: pkg.manifest, hostMarketplaceSubmitted: false,
      note: pkg.hostId
        ? "Distribution metadata for the shared Spine Network MCP endpoint."
        : "Shared MCP entry for permitted business context, Work, continuity and governed capabilities.",
    })),
  },
  ...editorial.internalGroups.filter((group) => group !== workbench).map((group) => ({
    ...group,
    packages: [...group.packages, ...(domainEntries.get(group.id) ?? [])],
  })),
  {
    id: "capability", name: "Capabilities", file: "capabilities",
    packages: contract.tools.map((name) => ({
      id: `cap-${name}`, name, kind: "capability", source: "public-mcp-contract",
      note: "Public MCP contract name. Workspace policy governs tool access and execution.",
    })),
  },
  workbench,
  gatewayGroup("accelerator", "Accelerators", "accelerators", "package", gateway.internal.accelerators,
    "Platform accelerator listing. Readiness follows its connector requirements."),
  gatewayGroup("mcp-bundle", "MCP bundles", "mcp-bundles", "package", gateway.internal.mcpTools,
    "Gateway MCP bundle for connector-backed events."),
];

const validate = new Ajv({ allErrors: true }).compile(load("schemas/package.schema.json"));
const validateProfiles = new Ajv({ allErrors: true }).compile(load("schemas/profile.schema.json"));
const profileDefinitions = load("sources/profiles.json");
assert(validateProfiles(profileDefinitions), `Invalid consumption profiles: ${JSON.stringify(validateProfiles.errors)}`);
const ids = new Set();
const publishedAt = "2026-11-26";
const externalShelves = external.map((group) => generateGroup("external", group));
const internalGroups = internal.map((group) => generateGroup("internal", group));
const consumption = buildProfiles({
  definitions: profileDefinitions,
  packages: [...externalShelves, ...internalGroups].flatMap((group) => group.entries),
});
const liveness = buildLiveStatus({
  proofs: load("sources/live-proofs.json"),
  packages: [...externalShelves, ...internalGroups].flatMap((group) => group.entries),
});
for (const group of [...externalShelves, ...internalGroups]) {
  for (const pkg of group.entries) {
    pkg.profiles = consumption.assign.get(pkg.id);
    const state = liveness.assign.get(pkg.id);
    pkg.liveState = state.liveState;
    pkg.installable = state.installable;
    pkg.evidenceLevel = state.evidenceLevel;
    if (state.evidencePredicates.length > 0) pkg.evidencePredicates = state.evidencePredicates;
    if (state.missingPredicates.length > 0) pkg.missingPredicates = state.missingPredicates;
    if (state.installableFor.length > 0) pkg.installableFor = state.installableFor;
    if (state.liveProofs.length > 0) pkg.liveProofs = state.liveProofs;
  }
  group.packages = group.entries.map(compact);
  files.set(group.detail, json({
    marketplace: group.market, category: group.category, published: true, packages: group.entries,
  }));
}
for (const [path, document] of consumption.files) files.set(path, json(document));
files.set(liveStatusPath, json(liveness.file));
const externalCount = externalShelves.reduce((total, group) => total + group.packages.length, 0);
const internalPackages = internalGroups.flatMap((group) =>
  group.packages.map((pkg) => ({ ...pkg, category: group.id })));
const internalById = new Map(internalPackages.map((pkg) => [pkg.id, pkg]));
const { network: networkPack, continuity } = domainPacks.index.shared;
assert.equal(internalById.get(networkPack.packageId)?.kind, "mcp", "Missing Spine Network MCP package");
assert.equal(internalById.get(continuity.packageId)?.kind, "service", "Missing IW-Continuity Bridge package");
for (const entry of [networkPack, continuity]) {
  assert.equal(internalById.get(entry.skillId)?.kind, "skill", `Missing shared skill: ${entry.skillId}`);
  assert.equal(internalById.get(entry.workflowId)?.kind, "workflow", `Missing shared workflow: ${entry.workflowId}`);
}
for (const entry of internal.flatMap((group) => group.packages)) {
  for (const id of entry.skillIds ?? []) {
    assert.equal(internalById.get(id)?.kind, "skill", `Missing skill ${id} in ${entry.id}`);
  }
  for (const id of entry.capabilityIds ?? []) {
    assert.equal(internalById.get(id)?.kind, "capability", `Missing public tool ${id} in ${entry.id}`);
  }
}
files.set(domainPackPath, json(domainPacks.index));

const registrySchemaPath = "marketplace/schemas/registry-server.schema.json";
const registries = verifyRegistries(root, new Ajv({ allErrors: true }).compile(load("schemas/registry-server.schema.json")));
const registryServers = registries.reduce((total, entry) => total + entry.servers, 0);
files.set("marketplace/external/marketplace.json", json({
  marketplace: "external", published: true, publishedAt, connected: false,
  note: "Discovery catalog. One Auth and the Platform connection registry manage account state.",
  shelves: externalShelves,
  registries: registries.map(({ id, name, index, servers, fetchedAt, trust }) => ({
    id, name, index, servers, fetchedAt, trust,
    note: "Federated registry listings for discovery. They are not Gateway connectors and are not trusted or executable until the Platform activates them for an organization.",
  })),
}));
files.set("marketplace/internal/marketplace.json", json({
  marketplace: "internal", published: true, publishedAt, connected: false,
  note: "Spine packages available for discovery. Runtime readiness and access are evaluated by Platform.",
  domainPacks: domainPackPath,
  groups: internalGroups.map(({ id, name, detail }) => ({ id, name, detail })),
  packages: internalPackages,
}));
const claudeConnectors = externalShelves.flatMap((group) =>
  JSON.parse(files.get(group.detail)).packages.filter((pkg) => pkg.kind === "connector"));
const claudeNetwork = distribution.find((pkg) => pkg.hostId === "claude");
const claudeMarketplace = buildClaudeMarketplace({
  connectors: claudeConnectors,
  networkSource: `./${dirname(claudeNetwork.manifest)}`,
  tools: contract.tools,
});
for (const [path, content] of claudeMarketplace.files) files.set(path, content);
const sha256 = (text) => `sha256:${createHash("sha256").update(text).digest("hex")}`;
const schemaContent = readFileSync(join(root, "marketplace/schemas/package.schema.json"), "utf8");
const aiProviderSource = readFileSync(join(root, "marketplace/sources/ai-providers.json"), "utf8");
const aiModelSource = readFileSync(join(root, "marketplace/sources/ai-models.json"), "utf8");
const artifactChecksums = {
  external: sha256(files.get("marketplace/external/marketplace.json")),
  internal: sha256(files.get("marketplace/internal/marketplace.json")),
  distribution: sha256(files.get("distribution/index.json")),
  domainPacks: sha256(files.get(domainPackPath)),
  claudeMarketplace: sha256(files.get(claudeMarketplacePath)),
  profilesIndex: sha256(files.get(profileIndexPath)),
  profilesDevelopment: sha256(files.get(profilePath("development"))),
  profilesCustomerZero: sha256(files.get(profilePath("customer_zero"))),
  profilesExternal: sha256(files.get(profilePath("external"))),
  liveStatus: sha256(files.get(liveStatusPath)),
  aiProviders: sha256(aiProviderSource),
  aiModels: sha256(aiModelSource),
  schema: sha256(schemaContent),
  registrySchema: sha256(readFileSync(join(root, registrySchemaPath), "utf8")),
  ...Object.fromEntries(registries.map(({ id, checksum }) => [`registry.${id}`, checksum])),
};
const catalogChecksum = sha256(
  Object.entries(artifactChecksums)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${k}=${v}`)
    .join("\n"),
);

files.set("marketplace/catalog.json", json({
  name: "spineworkspace-marketplace", version: "spine-marketplace-export.v1",
  published: true, publishedAt: "2026-11-25", catalog: catalogUrl,
  internal: "marketplace/internal/marketplace.json",
  external: "marketplace/external/marketplace.json",
  distribution: "distribution/index.json",
  schema: "marketplace/schemas/package.schema.json",
  domainPacks: domainPackPath,
  profiles: profileIndexPath,
  liveStatus: liveStatusPath,
  claudeMarketplace: claudeMarketplacePath,
  registries: registries.map(({ index }) => index),
  registrySchema: registrySchemaPath,
  compatibility: {
    runtimeContract: "2026-11-28.platform-runtime.v1",
    gatewayContract: gateway.version,
  },
  provenance: {
    algorithm: "sha256",
    catalogChecksum,
    gatewaySource: gatewayUrl,
    mcpRevision: contract.source.revision,
    artifacts: artifactChecksums,
  },
  gateway: { url: gatewayUrl, version: gateway.version, curatedAt: gateway.curatedAt, counts: gateway.counts },
  counts: {
    external: externalCount,
    internal: internalPackages.length,
    distribution: distribution.length,
    domainPacks: domainPacks.index.packs.length,
    domainSkills: domainPacks.skills.length,
    domainWorkflows: domainPacks.workflows.length,
    claudePlugins: claudeMarketplace.plugins.length,
    registryServers,
    profiles: consumption.counts,
    liveStatus: {
      live: liveness.counts.live,
      catalogOnly: liveness.counts.catalogOnly,
      proofsPassed: liveness.counts.proofsPassed,
      staleProofs: liveness.counts.proofsStale,
      byProfile: liveness.counts.byProfile,
    },
  },
  note: "Public discovery and distribution. Installation, connection, and authorization live in Platform.",
}));

const stale = [];
for (const [path, content] of files) {
  const target = join(root, path);
  if (mode === "--check") {
    if (!existsSync(target) || readFileSync(target, "utf8") !== content) stale.push(path);
  } else {
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, content);
  }
}
for (const dir of ["marketplace/external", "marketplace/internal", "marketplace/profiles", "distribution", "plugins", ".claude-plugin"]) {
  if (!existsSync(join(root, dir))) continue;
  for (const entry of readdirSync(join(root, dir), { recursive: true, withFileTypes: true })) {
    if (entry.isFile()) {
      const path = join(entry.parentPath, entry.name).slice(root.length).replaceAll("\\", "/");
      if (!files.has(path)) stale.push(path);
    }
  }
}
assert.equal(stale.length, 0, `Missing, stale or unexpected catalog files:\n${stale.join("\n")}`);
console.log(`${mode === "--check" ? "Verified" : "Generated"} ${externalCount} external listings, ${internalPackages.length} internal listings, ${distribution.length} distribution packages, ${claudeMarketplace.plugins.length} Claude plugins and ${registryServers} federated registry servers.`);

function gatewayGroup(id, name, file, kind, rows, note) {
  return {
    id, name, file,
    packages: rows.map((row) => ({
      ...row, id: `${id}-${row.id}`, platformId: row.id, kind, source: "platform-gateway", note,
    })),
  };
}

function generateGroup(market, group) {
  const detail = `marketplace/${market}/${group.file}.json`;
  assert(!files.has(detail), `Duplicate detail file: ${detail}`);
  const category = group.category ?? group.name;
  const packages = group.packages.map((pkg) => {
    const entry = {
      source: "spine-catalog", category, ...pkg, market,
      ...(market === "external" && { shelf: group.id }),
      published: true, connected: false,
    };
    assert(validate(entry), `Invalid package ${entry.id}: ${JSON.stringify(validate.errors)}`);
    for (const id of [entry.id, ...(entry.aliases ?? [])]) {
      assert(!ids.has(id), `Duplicate catalog ID or alias: ${id}`);
      ids.add(id);
    }
    if (entry.domainSlug) assert.equal(entry.id, `wb-${entry.domainSlug}`);
    if (entry.distribution) assert(files.has(entry.distribution), `Missing distribution: ${entry.distribution}`);
    for (const id of [entry.linkedConnector, ...(entry.requiredConnectorIds ?? []), ...(entry.supportedConnectorIds ?? [])].filter(Boolean)) {
      assert(connectorIds.has(id), `Unknown Gateway connector ${id} in ${entry.id}`);
    }
    return entry;
  });
  return { id: group.id, name: group.name, detail, market, category, entries: packages };
}

function compact(pkg) {
  const keys = [
    "id", "name", "kind", "published", "connected", "source", "platformId", "aliases", "domainSlug",
    "domainId", "surfaceSlug", "delivery", "profiles", "liveState", "installable", "installableFor",
    "evidenceLevel", "evidencePredicates", "missingPredicates", "liveProofs",
    "routes", "availability", "liveRead", "hostMarketplaceSubmitted", "distribution",
  ];
  return Object.fromEntries(keys.filter((key) => key in pkg).map((key) => [key, pkg[key]]));
}
