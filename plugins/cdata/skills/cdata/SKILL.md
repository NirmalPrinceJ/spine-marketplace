---
name: cdata
description: "Use when the user asks about connecting or using CData Connect AI in Spine Workspace. It is listed but not available to connect yet."
---

# CData Connect AI in Spine Workspace

CData Connect AI is a Spine Workspace **Data and BI** connector used by RevOps, Finance, Product.

| Field | Value |
|---|---|
| Catalog ID | `cdata` |
| Platform ID | `cdata` |
| Availability | Not available yet |
| Live read | No |
| Domains | founder-business-ops, revops |

Connection routes:

- None yet. The Platform has not published a connection route for this connector.

## How to work with CData Connect AI

This plugin depends on the `spine-network` plugin, which provides the Spine Network MCP server. Reach CData Connect AI only through those MCP tools. Do not call the CData Connect AI API directly or ask the user for CData Connect AI credentials.

1. Orient with `get_business_context`, `get_active_context`, then find CData Connect AI records with `get_entity_detail`, `get_related`.
2. For recent activity use `get_changes`, `get_history`, `get_signals`, and for impact use `get_change_impact`, `get_impact_summary`.
3. To change anything in CData Connect AI, call `get_available_actions`, then `prepare_action`, and leave the decision to the user through `approve_action`. Never approve on the user's behalf.
4. Record outcomes and evidence with `store_in_spine`, `get_evidence` so the Work can be resumed.

CData Connect AI cannot be connected yet because the Platform has no connection route for it. If a tool reports that it is not connected, tell the user it is listed but not available yet, and do not send them to Connections to set it up. Connection state, permissions and approvals belong to the Platform; this catalog entry does not mean the workspace has CData Connect AI connected.
