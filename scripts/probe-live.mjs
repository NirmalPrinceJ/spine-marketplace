// Live-evidence probe for the marketplace gate. Network-bound, run explicitly:
//   npm run probe:live
// The committed result is the evidence a listing must cite before it can be
// installed. Regenerating in --check mode diffs against the committed file and
// never invents a pass when a probe fails.
import assert from "node:assert/strict";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { probeAuthorizedMcp } from "./mcp-probe.mjs";
import { json, root } from "./sources.mjs";

const TIMEOUT_MS = 12000;

// A target proves one thing. `covers` names the catalog listings that may claim
// live evidence from it; an unbound probe proves the platform endpoint only.
export const LIVE_TARGETS = [
  {
    id: "gateway-health",
    level: 2,
    ttlHours: 24,
    kind: "platform-endpoint",
    url: "https://gateway.spineworkspace.com/health",
    expect: [200],
    proves: "The Platform Gateway is deployed and answering.",
    covers: [],
  },
  {
    id: "gateway-catalog",
    level: 2,
    ttlHours: 24,
    kind: "platform-endpoint",
    url: "https://gateway.spineworkspace.com/api/v1/connectors/catalog",
    expect: [200],
    proves: "The public connector catalog is served by the deployed Gateway.",
    covers: [],
  },
  {
    id: "mcp-endpoint",
    level: 2,
    ttlHours: 24,
    kind: "protected-endpoint",
    url: "https://mcp.spineworkspace.com/mcp",
    expect: [401],
    proves: "Spine Network MCP is deployed and challenges unauthenticated calls. It does not prove an authorized tool call.",
    covers: [],
  },
  {
    id: "auth-server",
    level: 2,
    ttlHours: 168,
    kind: "platform-endpoint",
    url: "https://auth.spineworkspace.com/.well-known/oauth-authorization-server",
    expect: [200],
    proves: "The MCP authorization server publishes metadata.",
    covers: [],
  },
  {
    id: "clerk-issuer",
    level: 2,
    ttlHours: 168,
    kind: "identity-issuer",
    url: "https://clerk.spineworkspace.com/.well-known/openid-configuration",
    expect: [200],
    proves: "The identity issuer publishes OIDC discovery. It does not prove a consented user.",
    covers: [],
  },
  {
    id: "surface-marketing",
    level: 2,
    ttlHours: 24,
    kind: "surface",
    url: "https://spineworkspace.com",
    expect: [200],
    proves: "The public marketing surface responds.",
    covers: [],
  },
  {
    id: "surface-platform",
    level: 2,
    ttlHours: 24,
    kind: "surface",
    url: "https://platform.spineworkspace.com",
    expect: [200],
    proves: "The customer Platform surface responds.",
    covers: [],
  },
  {
    id: "surface-workbench",
    level: 2,
    ttlHours: 24,
    kind: "surface",
    url: "https://app.spineworkspace.com",
    expect: [200, 307, 302],
    proves: "The Workbench surface responds. A redirect proves the host is served, not that a session exists.",
    covers: [],
  },
  {
    id: "surface-account-success",
    level: 2,
    ttlHours: 24,
    kind: "surface",
    url: "https://cs.spineworkspace.com",
    expect: [200],
    proves: "The Account Success surface responds.",
    covers: [],
  },
];

async function probe(target) {
  const started = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(target.url, { redirect: "manual", signal: controller.signal });
    const status = response.status;
    return {
      id: target.id,
      kind: target.kind,
      url: target.url,
      expect: target.expect,
      status,
      ok: target.expect.includes(status),
      latencyMs: Date.now() - started,
      proves: target.proves,
      covers: target.covers,
      level: target.level,
      ttlHours: target.ttlHours,
    };
  } catch (error) {
    return {
      id: target.id,
      kind: target.kind,
      url: target.url,
      expect: target.expect,
      status: null,
      ok: false,
      latencyMs: Date.now() - started,
      proves: target.proves,
      covers: target.covers,
      level: target.level,
      ttlHours: target.ttlHours,
      error: String(error?.name === "AbortError" ? `timeout after ${TIMEOUT_MS}ms` : error?.message ?? error),
    };
  } finally {
    clearTimeout(timer);
  }
}

const results = [];
for (const target of LIVE_TARGETS) results.push(await probe(target));
const stampExpiry = (proof, from) => ({
  ...proof,
  expiresAt: new Date(new Date(from).getTime() + proof.ttlHours * 3600_000).toISOString(),
});

// The authorized handshake needs a credential this repository must not hold.
// With a token it runs; without one the previously committed evidence is kept
// rather than erased, and the run says so instead of pretending.
const target = join(root, "marketplace/sources/live-proofs.json");
const committed = existsSync(target) ? JSON.parse(readFileSync(target, "utf8")) : null;
const token = process.env.SPINE_MCP_TOKEN;
const contract = JSON.parse(readFileSync(join(root, "marketplace/sources/public-tools.json"), "utf8"));
let authorized = null;
if (token) {
  authorized = await probeAuthorizedMcp({ token, contractToolCount: contract.tools.length });
  results.push(authorized);
} else {
  authorized = committed?.proofs?.find((proof) => proof.id === "spine-tools-authorized") ?? null;
  if (authorized) results.push(authorized);
  console.log(
    authorized
      ? `SPINE_MCP_TOKEN is not set: keeping the committed authorized proof from ${committed.checkedAt}.`
      : "SPINE_MCP_TOKEN is not set: the authorized MCP handshake was not attempted.",
  );
}

const checkedAt = new Date().toISOString();
for (const proof of results) Object.assign(proof, stampExpiry(proof, checkedAt));
const document = {
  version: "spine-marketplace-live-proofs.v1",
  note: "Observed results from real requests. A passing probe proves only the behavior named in `proves`. It is not an installation, an authorization, a tenant binding or a verified business outcome.",
  checkedAt,
  endpoint: "GET for reachability targets, POST JSON-RPC for the MCP handshake; redirects not followed",
  authenticatedProbe: Boolean(token),
  proofs: results,
  counts: {
    targets: results.length,
    passed: results.filter((p) => p.ok).length,
    failed: results.filter((p) => !p.ok).length,
  },
};

const content = json(document);

if (process.argv.includes("--check")) {
  const { readFileSync } = await import("node:fs");
  const committed = JSON.parse(readFileSync(target, "utf8"));
  const before = new Map(committed.proofs.map((p) => [p.id, `${p.status}/${p.ok}`]));
  const after = new Map(results.map((p) => [p.id, `${p.status}/${p.ok}`]));
  const moved = [...after].filter(([id, state]) => before.get(id) !== state);
  const now = Date.now();
  const expired = committed.proofs.filter((proof) => new Date(proof.expiresAt).getTime() <= now);
  if (moved.length === 0 && expired.length === 0) {
    console.log(`Live proofs unchanged: ${document.counts.passed}/${document.counts.targets} passing, none expired.`);
  } else {
    for (const [id, state] of moved) console.log(`Changed ${id}: ${before.get(id) ?? "absent"} -> ${state}`);
    for (const proof of expired) console.log(`Expired ${proof.id} at ${proof.expiresAt}: refresh the evidence.`);
    process.exitCode = 1;
  }
} else {
  assert.equal(typeof checkedAt, "string");
  writeFileSync(target, content);
  console.log(
    `Probed ${document.counts.targets} targets: ${document.counts.passed} passing, ${document.counts.failed} failing -> marketplace/sources/live-proofs.json`,
  );
  for (const proof of results.filter((p) => !p.ok)) console.log(`  FAILED ${proof.id}: ${proof.status ?? proof.error}`);
}
