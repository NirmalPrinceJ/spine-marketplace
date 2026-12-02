import assert from "node:assert/strict";
import { join } from "node:path";
import test from "node:test";
import { buildAppShelves } from "./app-shelves.mjs";
import { readJson, root } from "./sources.mjs";

const read = (path) => readJson(join(root, "marketplace", path));
const gateway = read("sources/gateway.json").external;
const editorial = read("sources/editorial.json");
const shelves = read("external/marketplace.json").shelves;
const discovery = read("external/discovery-connectors.json").packages;

test("discovery listings use Gateway categories and inherit their departments and domains", () => {
  const categories = new Set(gateway.categories);
  const platformDomains = new Set(gateway.apps.flatMap((app) => app.domains));
  assert(discovery.length > 0);
  for (const pkg of discovery) {
    assert(categories.has(pkg.category), `${pkg.id} uses an unknown category`);
    const peers = gateway.apps.filter((app) => app.category === pkg.category);
    assert.deepEqual(new Set(pkg.domains), new Set(peers.flatMap((app) => app.domains)), pkg.id);
    assert.deepEqual(new Set(pkg.departments), new Set(peers.flatMap((app) => app.departments)), pkg.id);
    assert(pkg.domains.length > 0 && pkg.domains.every((domain) => platformDomains.has(domain)), pkg.id);
  }
});

test("connector names are unique across Gateway and discovery listings", () => {
  const seen = new Map();
  for (const pkg of shelves.flatMap((shelf) => shelf.packages).filter((pkg) => pkg.kind === "connector")) {
    const key = pkg.name.toLowerCase().replace(/[^a-z0-9]/gu, "");
    assert(!seen.has(key), `${pkg.id} and ${seen.get(key)} list the same connector: ${pkg.name}`);
    seen.set(key, pkg.id);
  }
});

test("a Gateway app with the same ID replaces the discovery listing", () => {
  const listing = editorial.appShelves.find(({ id }) => id === "discovery").packages[0];
  const [peer] = gateway.apps.filter((app) => app.category === listing.category);
  const published = { ...peer, id: listing.id, name: listing.name };
  const { shelves: built, remaining } = buildAppShelves(editorial.appShelves, {
    ...gateway, apps: [...gateway.apps, published],
  });
  const promoted = built.find(({ id }) => id === "discovery").packages[0];
  assert.deepEqual(
    [promoted.id, promoted.platformId, promoted.source, promoted.routes],
    [listing.id, listing.id, "platform-gateway", published.routes],
  );
  assert(!remaining.some((pkg) => pkg.id === listing.id), "Promoted app must not repeat on the catch-all shelf");
});

test("discovery listings reject unknown categories and Gateway IDs shelved elsewhere", () => {
  const shelf = (packages) => [{ id: "test", name: "Test", file: "test", packages }];
  assert.throws(() => buildAppShelves(shelf([{ id: "example", name: "Example", category: "Unknown" }]), gateway),
    /Unknown Gateway category/);
  const [app] = gateway.apps;
  assert.throws(() => buildAppShelves(shelf([{ id: app.id }, { id: `${app.id}-copy`, platformId: app.id }]), gateway),
    /Missing or duplicated Gateway app/);
});
