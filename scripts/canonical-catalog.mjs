import assert from "node:assert/strict";
import { profileOrder } from "./profiles.mjs";

// Internal MCP services and publishable packages come from the canonical
// repository, not from this one. They are definitions: listing them says the
// code exists, never that it is deployed, authorized or reachable.

export const internalMcpShelf = { id: "internal-mcp", name: "Internal MCP", file: "internal-mcp", category: "Internal MCP" };
export const packageShelf = { id: "packages", name: "SDKs and contracts", file: "packages", category: "SDKs and contracts" };

const SLUG = /[^a-z0-9]+/gu;

export function buildCanonicalShelves({ catalog, profiles = profileOrder }) {
  assert.equal(catalog.version, "spine-marketplace-canonical-catalog.v1", "Unrecognized canonical catalog contract");
  assert.match(catalog.source.revision, /^[0-9a-f]{7,40}$/u, "The canonical catalog needs a source revision");
  assert(Array.isArray(catalog.services) && catalog.services.length > 0, "No internal MCP services recorded");
  assert(Array.isArray(catalog.packages) && catalog.packages.length > 0, "No publishable packages recorded");

  const services = catalog.services.map((service) => {
    assert.match(service.id, /^[a-z0-9][a-z0-9-]*$/u, `Invalid service id: ${service.id}`);
    assert.match(service.path, /^services\/[a-z0-9-]+$/u, `Invalid service path: ${service.path}`);
    assert(service.worker, `Service has no Worker name: ${service.id}`);
    return {
      id: `mcp-service-${service.id}`,
      name: service.name,
      kind: "mcp",
      category: "Internal MCP",
      source: "spine-catalog",
      worker: service.worker,
      path: service.path,
      version: service.version ?? undefined,
      profiles,
      note: `Internal MCP service in the canonical repository at ${catalog.source.revision}. A definition is not a deployment: tenant registration, authorization and invocation are separate and unproven here.`,
    };
  });

  const packages = catalog.packages.map((pkg) => {
    assert.equal(pkg.private, false, `Package is not publishable: ${pkg.id}`);
    return {
      id: `pkg-${pkg.id.replace(SLUG, "-").replace(/^-|-$/gu, "")}`,
      name: pkg.name,
      kind: "package",
      category: "SDKs and contracts",
      source: "spine-catalog",
      path: pkg.path,
      version: pkg.version ?? undefined,
      profiles,
      note: `Publishable package in the canonical repository at ${catalog.source.revision}. Distribution readiness is not proven by its presence here.`,
    };
  });

  const ids = new Set();
  for (const entry of [...services, ...packages]) {
    assert(!ids.has(entry.id), `Duplicate canonical catalog id: ${entry.id}`);
    ids.add(entry.id);
  }

  return [
    { ...internalMcpShelf, packages: services },
    { ...packageShelf, packages },
  ];
}
