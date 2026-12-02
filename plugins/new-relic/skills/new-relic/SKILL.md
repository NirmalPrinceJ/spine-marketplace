---
name: new-relic
description: "Use when the user asks about connecting or using New Relic in Spine Workspace. It is listed but not available to connect yet."
---

# New Relic in Spine Workspace

New Relic is a Spine Workspace **Engineering and delivery** connector used by Engineering, Product.

| Field | Value |
|---|---|
| Catalog ID | `new-relic` |
| Platform ID | `new-relic` |
| Availability | Not available yet |
| Live read | No |
| Domains | product-engineering |

Connection routes:

- None yet. The Platform has not published a connection route for this connector.

## How to work with New Relic

This plugin depends on the `spine-network` plugin, which provides the Spine Network MCP server. Reach New Relic only through those MCP tools. Do not call the New Relic API directly or ask the user for New Relic credentials.

1. Orient with `get_business_context`, `get_active_context`, then find New Relic records with `get_entity_detail`, `get_related`.
2. For recent activity use `get_changes`, `get_history`, `get_signals`, and for impact use `get_change_impact`, `get_impact_summary`.
3. To change anything in New Relic, call `get_available_actions`, then `prepare_action`, and leave the decision to the user through `approve_action`. Never approve on the user's behalf.
4. Record outcomes and evidence with `store_in_spine`, `get_evidence` so the Work can be resumed.

If a tool reports that New Relic is not connected, tell the user to connect it in Spine Workspace (Connections, signed in through One Auth). Connection state, permissions and approvals belong to the Platform; this catalog entry does not mean the workspace has New Relic connected.
