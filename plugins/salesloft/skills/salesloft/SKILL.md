---
name: salesloft
description: "Use when the user asks about connecting or using Salesloft in Spine Workspace. It is listed but not available to connect yet."
---

# Salesloft in Spine Workspace

Salesloft is a Spine Workspace **Sales engagement and prospecting** connector used by Sales.

| Field | Value |
|---|---|
| Catalog ID | `salesloft` |
| Platform ID | `salesloft` |
| Availability | Not available yet |
| Live read | No |
| Domains | sales |

Connection routes:

- None yet. The Platform has not published a connection route for this connector.

## How to work with Salesloft

This plugin depends on the `spine-network` plugin, which provides the Spine Network MCP server. Reach Salesloft only through those MCP tools. Do not call the Salesloft API directly or ask the user for Salesloft credentials.

1. Orient with `get_business_context`, `get_active_context`, then find Salesloft records with `get_entity_detail`, `get_related`.
2. For recent activity use `get_changes`, `get_history`, `get_signals`, and for impact use `get_change_impact`, `get_impact_summary`.
3. To change anything in Salesloft, call `get_available_actions`, then `prepare_action`, and leave the decision to the user through `approve_action`. Never approve on the user's behalf.
4. Record outcomes and evidence with `store_in_spine`, `get_evidence` so the Work can be resumed.

Salesloft cannot be connected yet because the Platform has no connection route for it. If a tool reports that it is not connected, tell the user it is listed but not available yet, and do not send them to Connections to set it up. Connection state, permissions and approvals belong to the Platform; this catalog entry does not mean the workspace has Salesloft connected.
