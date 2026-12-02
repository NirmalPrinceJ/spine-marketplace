# Consuming the Spine Marketplace

The dependency-free ES module at `lib/catalog-consumer.mjs` can be used with the checked-in public JSON snapshots. It supports canonical and legacy ID resolution, search/filtering, and domain projection composition with full skill and workflow details.

```js
import { createCatalogConsumer } from "./lib/catalog-consumer.mjs";
// Load these JSON documents from the same pinned marketplace commit:
// external/marketplace.json, internal/marketplace.json,
// internal/domain-packs.json, internal/skills.json, internal/workflows.json
const catalog = createCatalogConsumer({ external, internal, domainPacks, skills, workflows });
const connectors = catalog.search({ market: "external", kind: "connector", availableOnly: true });
const work = catalog.domain("customer-success", { surfaceSlug: "technical-account-success" });
const packageDetail = catalog.resolve("wb-customer-success");
```

Paths above are relative to marketplace/. The module does not fetch or authenticate. Pin all inputs to one revision; the catalog manifest includes checksums for its principal artifacts, not a signature. Do not mix snapshots.

## Integration boundaries

- Marketing and docs: public discovery, host setup instructions, and domain templates.
- Human Workbench and AI Workbench: use discovery metadata to render relevant skills and workflows; obtain effective authorization and live state from Platform.
- Platform Console: use catalog IDs for lookup and installation requests; resolve provider routes and tenant MCP Pool bindings server-side.
- Spine Network MCP and IW-Continuity Bridge: shared dependencies in the domain index; do not provision duplicate runtimes per domain.
- One Auth and Platform govern tenant membership, connector consent, action approval, execution and verification. A public listing or available route is not evidence of installation, authorization or successful execution.

No credentials, tenant context, or runtime actions belong in this library. Run `npm test` to exercise the consumer and existing catalog checks.
