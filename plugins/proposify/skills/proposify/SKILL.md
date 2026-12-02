---
name: proposify
description: "Use when the user asks about connecting or using Proposify in Spine Workspace. It is listed but not available to connect yet."
---

# Proposify in Spine Workspace

Proposify is a Spine Workspace **Proposals and e-signature** connector used by Sales, Legal.

| Field | Value |
|---|---|
| Catalog ID | `proposify` |
| Platform ID | `proposify` |
| Availability | Not available yet |
| Live read | No |
| Domains | sales, legal-compliance |

Connection routes:

- None yet. The Platform has not published a connection route for this connector.

## How to work with Proposify

This plugin depends on the `spine-network` plugin, which provides the Spine Network MCP server. Reach Proposify only through those MCP tools. Do not call the Proposify API directly or ask the user for Proposify credentials.

1. Orient with `get_business_context`, `get_active_context`, then find Proposify records with `get_entity_detail`, `get_related`.
2. For recent activity use `get_changes`, `get_history`, `get_signals`, and for impact use `get_change_impact`, `get_impact_summary`.
3. To change anything in Proposify, call `get_available_actions`, then `prepare_action`, and leave the decision to the user through `approve_action`. Never approve on the user's behalf.
4. Record outcomes and evidence with `store_in_spine`, `get_evidence` so the Work can be resumed.

If a tool reports that Proposify is not connected, tell the user to connect it in Spine Workspace (Connections, signed in through One Auth). Connection state, permissions and approvals belong to the Platform; this catalog entry does not mean the workspace has Proposify connected.
