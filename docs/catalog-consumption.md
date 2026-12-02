# Consuming the Spine Marketplace

The dependency-free ES module at `lib/catalog-consumer.mjs` can be used with the checked-in public JSON snapshots. It supports canonical and legacy ID resolution, search/filtering, and domain projection composition with full skill and workflow details.

```js
import { createCatalogConsumer } from "./lib/catalog-consumer.mjs";
// Load these JSON documents from the same pinned marketplace commit:
// external/marketplace.json, internal/marketplace.json,
// internal/domain-packs.json, internal/skills.json, internal/workflows.json,
// profiles/development.json, profiles/customer_zero.json, profiles/external.json
const catalog = createCatalogConsumer({ external, internal, domainPacks, skills, workflows, profiles });
const connectors = catalog.search({ market: "external", kind: "connector", availableOnly: true });
const work = catalog.domain("customer-success", { surfaceSlug: "technical-account-success" });
const packageDetail = catalog.resolve("wb-customer-success");
const customerView = catalog.profile("external", { market: "internal", kind: "mcp" });
const discoverable = catalog.search({ kind: "connector", profile: "customer_zero" });
```

`profiles` is the array of projection documents from `profiles/`: `development.json`, `customer_zero.json`, `external.json`. Paths above are relative to marketplace/. The module does not fetch or authenticate. Pin all inputs to one revision; the catalog manifest includes checksums for its principal artifacts, not a signature. Do not mix snapshots.

## Consumption profiles

Each projection lists the sorted catalog IDs an audience can discover, plus its counts. `profile(id, filter)` resolves those IDs to full rows and returns `null` for an unknown profile; `search({ profile })` filters any existing query. Pass the projection documents, not the index: the index carries declarations and counts, the per-profile documents carry the membership.

```js
const developer = catalog.profile("development");  // 598 listings, includes Platform infrastructure
const customer = catalog.profile("external");      // 597 listings, infrastructure excluded
```

The ids `development`, `customer_zero` and `external` come from the Platform runtime profile contract. Entry channel and deployment surface are separate axes and are not catalog membership, so do not encode them as profile ids here.

A projection is discovery scope only. It does not grant installation, authorization, activation or execution, and it is not the Personal/Team/Organization scope. Enforce the audience server-side from the signed-in identity; never accept a client-supplied profile as proof of entitlement.

## Installable versus discoverable

`liveState: "catalog-only"` with `installable: false` and `evidenceLevel: 1` is the default for every listing. A listing becomes installable for a profile only when its bound evidence reaches both the level its kind requires and the level that profile requires — then `installableFor` names the audiences and `liveProofs` names the evidence.

Levels: 1 discovered, 2 deployed, 3 authenticated, 4 bound, 5 executable, 6 operationally verified. An authorized handshake is level 3 and installs nothing; a completed authorized operation is level 5. Evidence expires, and expired evidence stops counting.

Never derive installation from `published`, from a route badge, from `tools/list`, or from a probe that covers a different listing than the one being installed. Check `installableFor` against the audience you resolved server-side; a listing that is installable for `development` is not installable for `external`.

## Integration boundaries

- Marketing and docs: public discovery, host setup instructions, and domain templates.
- Human Workbench and AI Workbench: use discovery metadata to render relevant skills and workflows; obtain effective authorization and live state from Platform.
- Platform Console: use catalog IDs for lookup and installation requests; resolve provider routes and tenant MCP Pool bindings server-side.
- Consumption profiles: pick the projection from the authenticated audience, then filter catalog queries by it. Customer Zero and External Customer share the same contracts; only the projection and Platform entitlements differ.
- Spine Network MCP and IW-Continuity Bridge: shared dependencies in the domain index; do not provision duplicate runtimes per domain.
- One Auth and Platform govern tenant membership, connector consent, action approval, execution and verification. A public listing or available route is not evidence of installation, authorization or successful execution.

No credentials, tenant context, or runtime actions belong in this library. Run `npm test` to exercise the consumer and existing catalog checks.
