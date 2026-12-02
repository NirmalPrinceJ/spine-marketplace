import assert from "node:assert/strict";

export const liveStatusPath = "marketplace/live-status.json";

/**
 * Decides which listings may be installed. A listing becomes installable only
 * when a passing probe is bound to it. Everything else stays discoverable and
 * explicitly not installable, because discovery is not evidence of anything.
 */
export function buildLiveStatus({ proofs, packages }) {
  assert.equal(proofs.version, "spine-marketplace-live-proofs.v1", "Unrecognized live-proof contract");
  assert(Array.isArray(proofs.proofs) && proofs.proofs.length > 0, "Live proofs must contain at least one probe");

  const ids = new Set(packages.map((pkg) => pkg.id));
  assert.equal(ids.size, packages.length, "Duplicate catalog ID while gating on live proofs");

  const passing = new Map();
  for (const proof of proofs.proofs) {
    assert(Array.isArray(proof.covers), `Proof has no covers list: ${proof.id}`);
    assert(Array.isArray(proof.expect), `Proof has no expected status: ${proof.id}`);
    for (const covered of proof.covers) {
      assert(ids.has(covered), `Live proof ${proof.id} covers an unknown listing: ${covered}`);
    }
    if (!proof.ok) continue;
    for (const covered of proof.covers) {
      if (!passing.has(covered)) passing.set(covered, []);
      passing.get(covered).push(proof.id);
    }
  }

  const states = new Map();
  for (const pkg of packages) {
    const evidence = passing.get(pkg.id) ?? [];
    // A listing that claims to be live without evidence is a defect, not a shortcut.
    if (pkg.liveState === "live" && evidence.length === 0) {
      throw new Error(`Listing claims live without a passing proof: ${pkg.id}`);
    }
    if (pkg.installable === true && evidence.length === 0) {
      throw new Error(`Listing claims installable without a passing proof: ${pkg.id}`);
    }
    states.set(pkg.id, {
      liveState: evidence.length > 0 ? "live" : "catalog-only",
      installable: evidence.length > 0,
      liveProofs: evidence,
    });
  }

  const live = [...states].filter(([, state]) => state.installable).map(([id]) => id).sort();
  const counts = {
    proofs: proofs.proofs.length,
    proofsPassed: proofs.proofs.filter((proof) => proof.ok).length,
    proofsFailed: proofs.proofs.filter((proof) => !proof.ok).length,
    listings: packages.length,
    live: live.length,
    catalogOnly: packages.length - live.length,
  };

  return {
    assign: states,
    counts,
    live,
    file: {
      version: "spine-marketplace-live-status.v1",
      published: true,
      delivery: "catalog-projection",
      evidence: "marketplace/sources/live-proofs.json",
      checkedAt: proofs.checkedAt,
      note: "Installable means a passing live probe is bound to this listing. Every listing not named in `live` is catalog-only: discoverable, not installable. Neither state grants authorization or proves an execution outcome.",
      counts,
      live,
    },
  };
}
