import assert from "node:assert/strict";

// Consumption profiles are discovery scope, not authorization. Order is the
// reportable order: broadest audience last.
export const profileOrder = ["developer", "customer-zero", "external-customer"];
export const profileIndexPath = "marketplace/profiles/index.json";
export const profilePath = (id) => `marketplace/profiles/${id}.json`;
const rank = (id) => profileOrder.indexOf(id);

/**
 * Assigns each catalog listing to its consumption profiles and projects one
 * document per profile. Returns the assignment so the caller can write it back
 * onto the package records, plus the documents keyed by repository path.
 */
export function buildProfiles({ definitions, packages }) {
  assert.equal(definitions.version, "spine-marketplace-profiles.v1", "Unrecognized consumption profile contract");
  const declared = definitions.profiles.map((profile) => profile.id);
  assert.deepEqual([...declared].sort(), [...profileOrder].sort(),
    "Consumption profiles must declare developer, customer-zero and external-customer");
  const defaults = definitions.defaults?.profiles;
  const overrides = definitions.overrides ?? {};
  assert(Array.isArray(defaults) && defaults.length > 0, "Consumption profiles need a non-empty default");
  const ids = new Set(packages.map((pkg) => pkg.id));
  assert.equal(ids.size, packages.length, "Duplicate catalog ID while projecting consumption profiles");

  for (const [id, override] of Object.entries(overrides)) {
    assert(ids.has(id), `Profile override references an unknown package: ${id}`);
    assert(typeof override.reason === "string" && override.reason.length > 0,
      `Profile override needs a reason: ${id}`);
  }

  const assign = new Map();
  for (const pkg of packages) {
    const profiles = [...(pkg.profiles ?? overrides[pkg.id]?.profiles ?? defaults)];
    assert(profiles.length > 0, `Package has no consumption profile: ${pkg.id}`);
    assert.equal(new Set(profiles).size, profiles.length, `Duplicate profile on ${pkg.id}`);
    for (const id of profiles) assert(rank(id) >= 0, `Unknown profile ${id} on ${pkg.id}`);
    profiles.sort((a, b) => rank(a) - rank(b));
    assert.equal(pkg.market === "internal" || pkg.market === "external", true, `Unknown market on ${pkg.id}`);
    // A listing visible to customers is visible to the team that builds it.
    if (profiles.includes("customer-zero") || profiles.includes("external-customer")) {
      assert(profiles.includes("developer"), `Developer must superset every other profile: ${pkg.id}`);
    }
    assign.set(pkg.id, profiles);
  }

  const projections = definitions.profiles.map((profile) => {
    const rows = packages.filter((pkg) => assign.get(pkg.id).includes(profile.id));
    const counts = { total: rows.length, internal: 0, external: 0, byKind: {}, byCategory: {} };
    for (const pkg of rows) {
      counts[pkg.market] += 1;
      counts.byKind[pkg.kind] = (counts.byKind[pkg.kind] ?? 0) + 1;
      counts.byCategory[pkg.category] = (counts.byCategory[pkg.category] ?? 0) + 1;
    }
    return {
      profile,
      counts,
      document: {
        profile: profile.id,
        name: profile.name,
        published: true,
        delivery: "catalog-projection",
        note: "Discovery availability for this profile. Installation, authorization, activation and effective capability remain Platform decisions.",
        counts,
        packages: rows.map((pkg) => pkg.id).sort(),
      },
    };
  });

  const files = new Map([[profileIndexPath, {
    marketplace: "profiles",
    version: definitions.version,
    published: true,
    delivery: "catalog-projection",
    note: definitions.note,
    source: ["marketplace/internal/marketplace.json", "marketplace/external/marketplace.json"],
    profiles: projections.map(({ profile, counts }) => ({ ...profile, counts })),
    counts: Object.fromEntries(projections.map(({ profile, counts }) => [profile.id, counts.total])),
  }]]);
  for (const { profile, document } of projections) files.set(profilePath(profile.id), document);

  return {
    assign,
    files,
    counts: Object.fromEntries(projections.map(({ profile, counts }) => [profile.id, counts.total])),
  };
}
