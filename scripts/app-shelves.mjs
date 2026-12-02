import assert from "node:assert/strict";

// Editorial shelves group Gateway apps and add discovery listings for apps the Gateway does not
// publish yet. A discovery listing that names a Gateway category inherits the departments and
// domains the Gateway assigns to that category, so it filters alongside the Gateway's own apps.
// Once the Gateway publishes an app with the listing's ID, the Gateway record replaces the listing.
export function buildAppShelves(appShelves, { categories, apps }) {
  const connectorIds = new Set(apps.map((app) => app.id));
  const ungrouped = new Map(apps.map((app) => [app.id, app]));
  const profiles = categoryProfiles(categories, apps);
  const shelves = appShelves.map((group) => ({
    ...group,
    packages: group.packages.map(({ id, platformId = id, name, category, reads }) => {
      const app = ungrouped.get(platformId);
      if (app) {
        ungrouped.delete(platformId);
        return appPackage(app, id, reads);
      }
      assert(name && !connectorIds.has(platformId), `Missing or duplicated Gateway app: ${platformId}`);
      const profile = category && profiles.get(category);
      assert(!category || profile, `Unknown Gateway category for ${id}: ${category}`);
      return {
        id, name, category: category ?? group.name, kind: "connector", source: "spine-catalog",
        ...(profile && { departments: [...profile.departments], domains: [...profile.domains] }),
        routes: [], availability: "not_available_yet", liveRead: false,
        ...(reads && { reads }),
        note: "Discovery listing awaiting a Platform connection route.",
      };
    }),
  }));
  return { shelves, remaining: [...ungrouped.values()].map((app) => appPackage(app)) };
}

function categoryProfiles(categories, apps) {
  const profiles = new Map(categories.map((name) => [name, { departments: new Set(), domains: new Set() }]));
  for (const app of apps) {
    const profile = profiles.get(app.category);
    assert(profile, `Gateway app ${app.id} uses an undeclared category: ${app.category}`);
    app.departments.forEach((value) => profile.departments.add(value));
    app.domains.forEach((value) => profile.domains.add(value));
  }
  return profiles;
}

function appPackage(app, id = app.id, reads) {
  return {
    ...app, id, platformId: app.id, kind: "connector", source: "platform-gateway",
    ...(reads && { reads }),
    note: app.routes.length
      ? "Connection options are listed by the Gateway. Account access follows Platform authorization."
      : "Listed by the Gateway. Connection options are pending.",
  };
}
