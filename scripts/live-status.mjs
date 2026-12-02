import assert from "node:assert/strict";
import { profileOrder } from "./profiles.mjs";

export const liveStatusPath = "marketplace/live-status.json";

// Discovery, deployment, authentication, binding, invocation and operational
// outcome are different claims. A probe records the highest level it actually
// observed; a listing is installable only when that level reaches the level its
// kind requires for the audience asking.
export const EVIDENCE_LEVELS = {
  1: "discovered",
  2: "deployed",
  3: "authenticated",
  4: "bound",
  5: "executable",
  6: "operationally-verified",
};

// Reachability proves level 2. Metadata, 401 challenges and client registration
// prove nothing above it.
export const REQUIRED_LEVEL_BY_KIND = {
  mcp: 5,
  connector: 5,
  agent: 5,
  workflow: 5,
  capability: 5,
  service: 4,
  plugin: 4,
  package: 3,
  skill: 3,
  // A provider needs an authorized, tenant-bound credential (4). A model needs a
  // real inference to have run (5); appearing in a provider catalog is level 1.
  provider: 4,
  model: 5,
};

// A developer may install against an authenticated surface; an external customer
// needs an executable one.
export const REQUIRED_LEVEL_BY_PROFILE = { development: 3, customer_zero: 4, external: 5 };

// What each package family must additionally prove before it can be installed.
export const REQUIRED_PREDICATES_BY_KIND = {
  mcp: ["contract-verified"],
  connector: ["tenant-isolation"],
  capability: ["governance-enforced"],
  workflow: ["governance-enforced", "readback-verified"],
  agent: ["governance-enforced"],
  provider: ["credential-scope"],
  model: ["usage-recorded"],
  service: ["tenant-isolation"],
  plugin: ["credential-scope"],
  package: [],
  skill: [],
};

// An audience adds its own predicates: an external customer never installs on a
// developer's word about isolation or readback.
export const REQUIRED_PREDICATES_BY_PROFILE = {
  development: [],
  customer_zero: ["tenant-isolation"],
  external: ["tenant-isolation", "readback-verified"],
};

// Levels alone do not authorize anything. A level-5 invocation does not prove
// tenant isolation, and a level-5 agent run does not prove governance was
// enforced. Each predicate is a separate claim that must be evidenced.
export const EVIDENCE_PREDICATES = {
  "contract-verified": "The observed tool or operation set matches the published contract.",
  "tenant-isolation": "A second tenant was refused access to this resource.",
  "governance-enforced": "A disallowed operation was blocked by policy, not by the client.",
  "readback-verified": "The provider result was read back and reconciled, not merely accepted.",
  "credential-scope": "The credential was shown to be tenant-scoped and independently revocable.",
  "usage-recorded": "The invocation produced a usage record attributable to the tenant.",
};

// A listing whose published contract drifted is installable for nobody: its
// evidence is capped below the lowest installable requirement (3).
const CONTRACT_LEVEL = 2;

function effectiveLevel(proof) {
  assert(typeof proof.level === "number" && proof.level >= 2 && proof.level <= 6, `Proof has no valid level: ${proof.id}`);
  // A drifted contract caps the proof below every installable requirement.
  return proof.contractDrift ? Math.min(proof.level, CONTRACT_LEVEL) : proof.level;
}

/**
 * Decides what may be installed, for whom, at what evidence level.
 * Publication, reachability and authentication are not installation.
 */
export function buildLiveStatus({ proofs, packages }) {
  assert.equal(proofs.version, "spine-marketplace-live-proofs.v1", "Unrecognized live-proof contract");
  assert(Array.isArray(proofs.proofs) && proofs.proofs.length > 0, "Live proofs must contain at least one probe");
  assert.match(proofs.checkedAt, /^\d{4}-\d{2}-\d{2}T/u, "Live proofs need a run timestamp");

  const ids = new Set(packages.map((pkg) => pkg.id));
  assert.equal(ids.size, packages.length, "Duplicate catalog ID while gating on live proofs");
  const evaluatedAt = new Date(proofs.checkedAt).getTime();
  assert(!Number.isNaN(evaluatedAt), "Live proof run timestamp is not a date");

  // Best evidence per listing, from validated proofs only.
  const best = new Map();
  const stale = [];
  for (const proof of proofs.proofs) {
    assert(Array.isArray(proof.covers), `Proof has no covers list: ${proof.id}`);
    assert(Array.isArray(proof.expect), `Proof has no expected status: ${proof.id}`);
    assert(typeof proof.ttlHours === "number" && proof.ttlHours > 0, `Proof has no expiry window: ${proof.id}`);
    // Never trust a committed ok flag: recompute it from the observation.
    const observedOk = proof.expect.includes(proof.status);
    assert.equal(proof.ok, observedOk, `Proof ${proof.id} disagrees with its own observation`);
    assert.match(proof.expiresAt, /^\d{4}-\d{2}-\d{2}T/u, `Proof has no expiry timestamp: ${proof.id}`);
    for (const covered of proof.covers) {
      assert(ids.has(covered), `Live proof ${proof.id} covers an unknown listing: ${covered}`);
    }
    if (new Date(proof.expiresAt).getTime() <= evaluatedAt) {
      stale.push(proof.id);
      continue;
    }
    if (!observedOk) continue;
    const level = effectiveLevel(proof);
    for (const predicate of proof.predicates ?? []) {
      assert(EVIDENCE_PREDICATES[predicate], `Proof ${proof.id} claims an unknown predicate: ${predicate}`);
    }
    for (const covered of proof.covers) {
      const previous = best.get(covered) ?? { level: 1, proofs: [], predicates: new Set() };
      previous.level = Math.max(previous.level, level);
      previous.proofs.push(proof.id);
      for (const predicate of proof.predicates ?? []) previous.predicates.add(predicate);
      best.set(covered, previous);
    }
  }

  const states = new Map();
  for (const pkg of packages) {
    const evidence = best.get(pkg.id) ?? { level: 1, proofs: [], predicates: new Set() };
    const kindRequirement = REQUIRED_LEVEL_BY_KIND[pkg.kind];
    assert(typeof kindRequirement === "number", `No evidence requirement for kind ${pkg.kind} (${pkg.id})`);
    const kindPredicates = REQUIRED_PREDICATES_BY_KIND[pkg.kind];
    assert(Array.isArray(kindPredicates), `No predicate requirement for kind ${pkg.kind} (${pkg.id})`);
    const installableFor = profileOrder.filter((profile) => {
      const required = Math.max(kindRequirement, REQUIRED_LEVEL_BY_PROFILE[profile]);
      if (evidence.level < required) return false;
      const required_ = [...kindPredicates, ...REQUIRED_PREDICATES_BY_PROFILE[profile]];
      return required_.every((predicate) => evidence.predicates.has(predicate));
    });
    const missingPredicates = [...new Set([...kindPredicates, ...REQUIRED_PREDICATES_BY_PROFILE.external])]
      .filter((predicate) => !evidence.predicates.has(predicate));
    // A listing that claims more than its evidence supports is a defect.
    if (pkg.liveState === "live") {
      assert(evidence.proofs.length > 0, `Listing claims live without a passing proof: ${pkg.id}`);
    }
    if (pkg.installable === true) {
      assert(installableFor.length > 0, `Listing claims installable without evidence: ${pkg.id}`);
    }
    states.set(pkg.id, {
      evidenceLevel: evidence.level,
      evidenceLevelName: EVIDENCE_LEVELS[evidence.level],
      evidencePredicates: [...evidence.predicates].sort(),
      // Report the gap whenever the listing is not yet installable for every audience.
      missingPredicates: evidence.level > 1 && installableFor.length < profileOrder.length ? missingPredicates : [],
      installable: installableFor.length > 0,
      installableFor,
      liveState: installableFor.length > 0 ? "live" : "catalog-only",
      liveProofs: evidence.proofs,
      requiredLevel: kindRequirement,
    });
  }

  const counts = {
    proofs: proofs.proofs.length,
    proofsPassed: proofs.proofs.filter((proof) => proof.ok).length,
    proofsFailed: proofs.proofs.filter((proof) => !proof.ok).length,
    proofsStale: stale.length,
    listings: packages.length,
    live: [...states.values()].filter((state) => state.installable).length,
    catalogOnly: [...states.values()].filter((state) => !state.installable).length,
    byProfile: Object.fromEntries(
      profileOrder.map((profile) => [profile, [...states.values()].filter((s) => s.installableFor.includes(profile)).length]),
    ),
  };

  const live = [...states].filter(([, state]) => state.installable).map(([id]) => id).sort();

  return {
    assign: states,
    counts,
    live,
    file: {
      version: "spine-marketplace-live-status.v1",
      published: true,
      delivery: "catalog-projection",
      evidence: "marketplace/sources/live-proofs.json",
      evaluatedAt: proofs.checkedAt,
      levels: EVIDENCE_LEVELS,
      predicates: EVIDENCE_PREDICATES,
      requirements: {
        levelByKind: REQUIRED_LEVEL_BY_KIND,
        levelByProfile: REQUIRED_LEVEL_BY_PROFILE,
        predicatesByKind: REQUIRED_PREDICATES_BY_KIND,
        predicatesByProfile: REQUIRED_PREDICATES_BY_PROFILE,
      },
      note: "Installable means the bound evidence reaches the level this listing kind requires for that audience. Discovery, deployment and authentication are not installation, and none of these levels is an authorization or a business outcome.",
      staleProofs: stale,
      counts,
      live,
    },
  };
}
