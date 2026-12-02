# SpineWorkspace Marketplace

Public discovery catalog and distribution packages for Spine Workspace. Start with [the catalog index](marketplace/catalog.json) or [the host distribution index](distribution/index.json).

| Catalog | Contents | Index |
|---|---|---|
| External | Platform apps, AI hosts, third-party MCP servers, and discovery listings for widely used apps the Gateway does not publish yet | [External marketplace](marketplace/external/marketplace.json) · [Discovery connectors](marketplace/external/discovery-connectors.json) |
| Internal | Spine services, Twin, agents, skills, workflows, knowledge packs, MCP tool listings, Workbench packs, accelerators, MCP bundles, and distribution packages | [Internal marketplace](marketplace/internal/marketplace.json) |
| Distribution | AI host setup and a generic MCP Registry descriptor for the shared Spine Network MCP endpoint | [Distribution index](distribution/index.json) |
| Consumption profiles | Which listings the Developer, Customer Zero and External Customer audiences can discover | [Profile index](marketplace/profiles/index.json) |
| Live status | Which listings have a passing live probe and may be installed | [Live status](marketplace/live-status.json) |
| AI providers | Candidate inference providers, with no credential held and no capability asserted | [AI providers](marketplace/external/ai-providers.json) |
| AI models | Model inventory synced from a public provider catalog, with provenance and digest | [AI models](marketplace/external/ai-models.json) |
| Claude Code marketplace | The Spine Network plugin and one plugin for each Spine Workspace connector | [Claude marketplace](.claude-plugin/marketplace.json) |
| Federated registries | Public MCP servers cataloged from external registries, starting with the Official MCP Registry. Listed for discovery only and unverified for trust | [Official MCP Registry snapshot](marketplace/registries/official-mcp/index.json) |

The Platform Gateway supplies the public app, AI host, third-party MCP, accelerator, and bundle inventories. The repository maintains editorial shelves and adds discovery entries for Spine packages. One Auth and the Platform connection registry own identity, installation, authorization, and account state. [Public Gateway catalog](https://gateway.spineworkspace.com/api/v1/connectors/catalog)

### Reading a listing

- `id` is the public catalog ID. When present, `platformId` identifies the corresponding Gateway entry. `aliases` records previous catalog IDs. A Workbench package uses `wb-<domainSlug>` and carries its canonical routing slug.
- `routes` lists the Gateway's connection options. `liveRead` mirrors the Gateway's read-path flag.
- `published: true` denotes discovery in the Spine catalog. The legacy `connected: false` field is constant export metadata. Signed-in Platform responses supply actual connection state.
- `profiles` lists the consumption profiles that can discover the listing. See [consumption profiles](#consumption-profiles).
- A connector with `source: "spine-catalog"` is a discovery listing. It has no `routes` and its `availability` is `not_available_yet`. On the Discovery connectors shelf, each listing uses a Gateway category and carries the departments and domains the Gateway assigns to that category. When the Gateway publishes an app with the same ID, the next sync replaces the listing with the Gateway entry.
- `hostMarketplaceSubmitted: false` and `hostVerification: "unverified"` describe the distribution records in this repository. Host approval, installation, and OAuth consent have separate lifecycles.
- Capability listings mirror public MCP tool names. Effective tool access depends on the signed-in user, workspace, and Platform policy.

## Consumption profiles

Three audiences consume the same catalog: **Developer** (builds and operates Spine), **Customer Zero** (Spine InnovTech running its own business on Spine Workspace) and **External Customer** (an independently onboarded organization). A profile is consumption scope — not access control, and not the Personal/Team/Organization scopes.

- [Profile index](marketplace/profiles/index.json) declares each profile's environment, credential scope, release channels and listing counts, using the canonical runtime profile ids `development`, `customer_zero` and `external`.
- Every listing carries `profiles`; projections land in [development](marketplace/profiles/development.json), [customer_zero](marketplace/profiles/customer_zero.json) and [external](marketplace/profiles/external.json) as sorted catalog IDs.
- A published listing is discoverable by every profile by default. Narrow one only in [the profile source](marketplace/sources/profiles.json), where each override must record a reason; `npm test` fails on an unknown package, a missing reason, or a customer-facing listing that omits `development`.
- `development` is always a superset of the other two, so nothing customer-facing can exist without the team that builds it.

The ids follow the Platform runtime profile contract, not a marketplace-local naming scheme. Entry channel and deployment surface are separate axes and are deliberately not encoded as catalog membership; the profile source records both omissions.

Profiles decide what is discoverable. One Auth and Platform still decide installation, authorization, activation, effective capability and execution; a projection is not an entitlement.

## Live evidence and the installation gate

Publication is not evidence, reachability is not installation, and `tools/list` is not execution. Every claim here is one of six levels, and a listing is installable only when its bound evidence reaches the level its kind requires for the audience asking.

| Level | Claim | What establishes it |
| --- | --- | --- |
| 1 | Discovered | The listing exists in a registry or source |
| 2 | Deployed | A runtime endpoint responded |
| 3 | Authenticated | A credentialed client completed a handshake |
| 4 | Bound | A tenant, host or provider binding was verified |
| 5 | Executable | An authorized operation actually completed |
| 6 | Operationally verified | The result was read back, reconciled and isolated |

`npm run probe:live` makes one request per target and records what it observed: URL, expected and observed status, latency, evidence level, expiry window and a sentence naming what that observation does and does not prove. It never converts a failure into a pass.

- Required level by kind lives in [the gate](scripts/live-status.mjs): `mcp`, `connector`, `agent`, `workflow` and `capability` need **5**; `service` and `plugin` need **4**; `package` and `skill` need **3**. Required level by audience: `development` **3**, `customer_zero` **4**, `external` **5**. A listing is installable for a profile only when its evidence clears both.
- Levels never authorize on their own. Six predicates are evidenced separately: `contract-verified`, `tenant-isolation`, `governance-enforced`, `readback-verified`, `credential-scope`, `usage-recorded`. A level-5 invocation does not prove isolation, and a level-6 run does not prove governance blocked anything, so each family declares the predicates it needs: `mcp` → contract; `connector`/`service` → isolation; `capability`/`agent` → governance; `workflow` → governance and readback; `provider`/`plugin` → credential scope; `model` → usage. `customer_zero` adds isolation; `external` adds isolation and readback.
- Predicates accumulate across proofs bound to the same listing, and `missingPredicates` names exactly what still blocks the customer audiences. A proof claiming a predicate outside that vocabulary fails the build.
- Each listing carries `evidenceLevel`, `liveState`, `installable` and, when earned, `installableFor` and `liveProofs`. [Live status](marketplace/live-status.json) publishes the installable set, the per-profile counts and any stale proofs.
- Evidence expires. Every probe records `ttlHours` and `expiresAt`; the gate drops expired evidence from coverage and reports it in `staleProofs`, and `probe:live:check` exits non-zero once anything has expired.
- A drifted contract installs nothing for anyone: a proof that records contract drift is capped at level 2.
- The build never trusts a committed `ok` flag; it recomputes the outcome from the observation and fails when the two disagree. It also refuses a listing that claims `live` or `installable` without evidence, and a proof that covers an unknown listing.
- The probe never runs inside `npm test`, so the gate stays deterministic offline. Readiness is published as of the evidence timestamp, not the machine clock.

Current state: 9 targets pass at level 2 — Gateway health and catalog, the MCP endpoint's 401 challenge, the authorization server, the identity issuer, and the marketing, Platform, Workbench and Account Success surfaces. No listing has bound evidence, so **598 listings are discoverable and 0 are installable**. The first listing to move will be `spine-tools-mcp`, and only with level 5 evidence: an authorized `tools/list` reaches level 3 and is deliberately not enough.

An authenticated proof needs a credential this repository must never hold. `npm run token:mcp` runs the interactive PKCE consent flow and prints a token to stdout; `SPINE_MCP_TOKEN=<token> npm run probe:live` records the evidence.

## AI providers and models

Providers and models are separate catalog records, because "this company sells inference" and "this model answered a request" are different claims.

- [AI providers](marketplace/external/ai-providers.json) lists 20 candidate integrations across foundation, cloud, gateway and self-hosted tiers. Each carries its `adapterId`, deployment modes and supported profiles. None holds a credential, and `capabilities` is deliberately empty: a provider is not credited with a capability until its adapter is deployed and a tenant authorization is verified.
- [AI models](marketplace/external/ai-models.json) is synced from the public OpenRouter catalog by `npm run sync:models`, which records the source URL, fetch time, count and a SHA-256 digest of the normalized inventory in [the model source](marketplace/sources/ai-models.json). `npm run sync:models -- --check` reports drift without rewriting. Catalog IDs are normalized for the `[a-z0-9_-]` contract; `upstreamModelId` keeps the original.
- A model is linked to a listed provider through `providerId` only when that vendor has a provider listing. A vendor with no listing keeps `vendorId` and no `providerId` rather than being mapped onto a provider it does not belong to.
- Both kinds sit behind the same gate: a provider needs level **4** (an authorized, tenant-bound credential) and a model needs level **5** (a real inference). Everything here is level 1 and installable by nobody.

No model is routed, priced for billing or invoked by this repository. Provider and model records are discovery; routing, budgets and inference belong to the Platform model gateway.

## Domain skills and workflows

The domain packs cover the 13 Platform domain apps. The Customer Success pack has dedicated Technical Account Success entries alongside Account Success. Filter the catalog by `domainId` and, for a scoped entry, `surfaceSlug`. [Domain packs](marketplace/internal/domain-packs.json)

- Skills declare required context, public MCP capability references, the Gateway connectors they support (`supportedConnectorIds`), and the artifact they prepare. A supported connector can still be `not_available_yet`; check its availability in the external catalog. [Skills](marketplace/internal/skills.json)
- Workflows declare an ordered list of skills, a trigger, the authorized human approval point, an output, and the evidence needed to verify the result. [Workflows](marketplace/internal/workflows.json)
- Spine Network MCP opens permitted Work and capabilities on supported hosts. IW-Continuity Bridge carries scoped context and commitments so an authorized participant can resume the same Work ID. Both have reusable skills and workflows in the domain pack index.

These are catalog templates. The Platform owns activation, permissions, approvals and outcome verification.

Edit domain definitions in [the domain pack source](marketplace/sources/domain-packs.json). The domain list follows the [Platform domain app registry](https://github.com/SpineInnovTech/spineworkspace-live/blob/f9cd42b622a6b75c3e6a73a72c94dbff0c18e7ce/packages/workbench-config/src/domain-apps.ts).

## Set up Spine Network MCP

Use `https://mcp.spineworkspace.com/mcp` with Streamable HTTP and OAuth. Add the server using your host's setup below and sign in through One Auth when prompted. Merge configuration examples into the existing file for the selected host.

| Client | Setup | Package or instructions |
|---|---|---|
| ChatGPT | Add a custom MCP server and enter the Spine Network endpoint. | [Package](distribution/chatgpt/package.json) · [OpenAI docs](https://developers.openai.com/api/docs/guides/custom-mcp-server) |
| Claude Code | Add this repository as a plugin marketplace and install `spine-network` (see [Claude Code marketplace](#claude-code-marketplace)). Open `/mcp` to authorize it. | [Plugin](distribution/claude/) · [Claude Code docs](https://code.claude.com/docs/en/mcp) |
| Cursor | Merge the `mcpServers.spine` entry into `.cursor/mcp.json` and authorize the server in MCP settings. | [Config](distribution/cursor/mcp.json) · [Cursor docs](https://cursor.com/docs/mcp) |
| Gemini CLI | Merge the entry into `.gemini/settings.json` and run `/mcp auth spine` if the CLI prompts for OAuth. | [Config](distribution/gemini/settings.json) · [Gemini CLI docs](https://geminicli.com/docs/tools/mcp-server/) |
| Grok | Add a custom connector in Grok. In Grok Build, merge the TOML entry into `.grok/config.toml` or run `grok mcp add --transport http spine https://mcp.spineworkspace.com/mcp`. | [Config](distribution/grok/config.toml) · [Grok docs](https://docs.x.ai/grok/connectors) · [Grok Build docs](https://docs.x.ai/developers/docs-mcp) |
| VS Code with GitHub Copilot | Merge the `servers.spine` entry into `.vscode/mcp.json` and start the server from VS Code's MCP controls. | [Config](distribution/vscode/mcp.json) · [VS Code docs](https://code.visualstudio.com/docs/agents/reference/mcp-configuration) |
| Microsoft 365 Copilot | In Copilot Studio, add an MCP tool to a custom agent. Use OAuth 2.0 with dynamic discovery where tenant policy permits it. | [Package](distribution/microsoft-365-copilot/package.json) · [Microsoft docs](https://learn.microsoft.com/en-us/microsoft-copilot-studio/mcp-add-existing-server-to-agent) |
| Windsurf | Merge the entry into `~/.codeium/windsurf/mcp_config.json` and refresh MCP servers in Cascade. | [Config](distribution/windsurf/mcp_config.json) |
| Perplexity | In Connectors, add a custom remote connector, enter the endpoint, and choose OAuth. | [Package](distribution/perplexity/package.json) · [Perplexity docs](https://www.perplexity.ai/help-center/en/articles/11502712-local-and-remote-mcps-for-perplexity) |
| Generic MCP client or registry | For a compatible client, select Streamable HTTP and enter the endpoint. The descriptor supplies remote server metadata for a future registry submission. | [Server descriptor](distribution/generic-mcp/server.json) · [MCP Registry docs](https://github.com/modelcontextprotocol/registry/blob/main/docs/modelcontextprotocol-io/remote-servers.mdx) |

## Claude Code marketplace

This repository is a Claude Code plugin marketplace named `spineworkspace`. It lists the `spine-network` plugin and one plugin per Spine Workspace connector: every `connector` listing on the external shelves, including connectors whose route is not available yet.

```bash
claude plugin marketplace add NirmalPrinceJ/spine-marketplace
claude plugin install spine-network@spineworkspace
claude plugin install spine-hubspot@spineworkspace   # any connector: spine-<catalog id>
```

- Each connector plugin is `plugins/<catalog id>/` with one skill that tells Claude how to reach that connector through the Spine Network MCP tools and the human approval step.
- Connector plugins declare `spine-network` as a dependency, so installing one installs the shared MCP server. They carry no MCP server of their own, so every connector uses the same One Auth connection.
- Inside a session, `/plugin marketplace add NirmalPrinceJ/spine-marketplace` and `/plugin` do the same thing.

The marketplace and plugins are generated from the catalog by `npm run generate`. Do not edit `.claude-plugin/` or `plugins/` by hand. Run `claude plugin validate .` to check them with Claude Code.

## Federated MCP registries

Spine Marketplace catalogs public MCP servers from external registries through one adapter per registry. The first adapter reads the [Official MCP Registry](https://registry.modelcontextprotocol.io), whose read API is intended for aggregators ([registry guidance](https://github.com/modelcontextprotocol/registry/blob/main/docs/modelcontextprotocol-io/registry-aggregators.mdx)).

- **Discovery, not activation.** A cataloged server is `trust: "unverified"`. It is not trusted or executable in Spine until the Platform verifies compatibility and an organization selects, registers, authorizes and activates it in its tenant MCP Pool.
- **Admission policy.** The adapter keeps the latest version of each server, removes duplicates by name, and admits a server only if it is active, has a source repository or website, has a remote endpoint or an installable package, and comes from a publisher with no more than 10 servers in the registry. Rejections are counted by reason in the index.
- **Public metadata only.** Each record keeps name, title, description, version, links, remote endpoints, package identifiers and whether the server declares a secret input. Input descriptions, argument templates and icons are dropped. Records follow [the registry server schema](marketplace/schemas/registry-server.schema.json).
- **Separate from the main catalog.** Registry servers are stored in `marketplace/registries/<registry>/` as an index and 16 shards keyed by a hash of the server name. The external marketplace lists each registry with its count and index, so consumers load registry data only when they need it.

`npm run sync:registry` fetches the registry and rewrites the snapshot. Use `--from <capture.json[.gz]>` to build from a captured `/v0.1/servers` response. When no server changed, the snapshot keeps its previous `fetchedAt` and the command leaves the files untouched. The [registry sync workflow](.github/workflows/sync-registry.yml) runs weekly and opens a pull request like the Gateway sync.

## Refresh and verify the catalog

Use Node.js 22 or later. Commit source and generated changes together so consumers can use the JSON directly.

```bash
npm ci --ignore-scripts
npm run sync:gateway
npm run sync:mcp -- ../spineworkspace-live main
npm run sync:registry
npm run generate
npm test
```

- `sync:gateway` reads the signed-out public Gateway response and keeps the discovery fields in [the Gateway snapshot](marketplace/sources/gateway.json). Run `npm run sync:gateway -- --check` to compare the live response with the committed snapshot. Use `--from <gateway-response.json>` to refresh from a captured response.
- `sync:mcp` reads tool names from `services/mcp-connector/server.json` at a specified Platform commit and records the revision in [the tool snapshot](marketplace/sources/public-tools.json).
- `sync:models` refreshes [the model inventory](marketplace/sources/ai-models.json) from the public OpenRouter catalog and records its digest; `sync:models -- --check` reports drift.
- `probe:live` refreshes [the live proofs](marketplace/sources/live-proofs.json) from real requests; `probe:live:check` reports drift without rewriting the file. The probe never runs as part of `npm test`, so the gate stays deterministic offline.
- `token:mcp` runs the one-time consent helper for Spine Network MCP and prints an access token. It writes nothing to disk. Then run `SPINE_MCP_TOKEN=<token> npm run probe:live`: the authorized handshake and `tools/list` are recorded, and `spine-tools-mcp` becomes the first installable listing. The token never enters this repository, the evidence file or the logs; the probe records the tool count, the protocol version and the sorted tool names only.
- Edit the public descriptions, shelf assignments, Workbench mappings, and discovery listings in [the editorial source](marketplace/sources/editorial.json). Give a discovery listing the ID the Gateway would use, so the Gateway entry replaces it when published. `npm test` rejects a listing whose name repeats another connector. Workbench route IDs follow [the Platform domain catalog](https://github.com/SpineInnovTech/spineworkspace-live/blob/f9cd42b622a6b75c3e6a73a72c94dbff0c18e7ce/packages/workbench-config/src/domain-catalog.ts).
- `npm test` verifies the source projections, consumption profiles, domain coverage, skill and workflow references, routing, host artifacts, the Claude Code marketplace, and generated files offline. Package details use [the JSON Schema](marketplace/schemas/package.schema.json).

## Automated Gateway sync

[The sync workflow](.github/workflows/sync-catalog.yml) runs every six hours. When the live Gateway differs from the committed snapshot, it regenerates the catalog, runs the tests, and opens or updates a pull request from `automation/sync-gateway-catalog`.

Give the workflow a GitHub App so that CI runs on that pull request without manual approval:

1. Create a GitHub App with no webhook and two repository permissions: **Contents: Read and write** and **Pull requests: Read and write**. Install it on this repository only.
2. Add a repository variable `SYNC_APP_CLIENT_ID` containing the App's client ID, and a repository secret `SYNC_APP_PRIVATE_KEY` containing a private key generated for the App.

Until both values are set, the workflow uses `GITHUB_TOKEN`, and it logs a warning when only one of them is set. Opening the pull request then requires **Settings > Actions > General > Allow GitHub Actions to create and approve pull requests**, and the pull request's CI waits until someone with write access selects **Approve workflows to run**.

## Consume the catalog in product surfaces

See [catalog consumption](docs/catalog-consumption.md) for the dependency-free discovery module, domain projection lookup, and Platform authorization boundaries.
