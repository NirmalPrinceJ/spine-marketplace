---
name: marketo
description: "Use when the user asks about Adobe Marketo Engage data, records, changes or actions in Spine Workspace."
---

# Adobe Marketo Engage in Spine Workspace

Adobe Marketo Engage is a Spine Workspace **Marketing automation and email** connector used by Marketing.

| Field | Value |
|---|---|
| Catalog ID | `marketo` |
| Platform ID | `marketo` |
| Availability | Available |
| Live read | No |
| Domains | marketing |

Connection routes:

- Spine native connector

## How to work with Adobe Marketo Engage

This plugin depends on the `spine-network` plugin, which provides the Spine Network MCP server. Reach Adobe Marketo Engage only through those MCP tools. Do not call the Adobe Marketo Engage API directly or ask the user for Adobe Marketo Engage credentials.

1. Orient with `get_business_context`, `get_active_context`, then find Adobe Marketo Engage records with `get_entity_detail`, `get_related`.
2. For recent activity use `get_changes`, `get_history`, `get_signals`, and for impact use `get_change_impact`, `get_impact_summary`.
3. To change anything in Adobe Marketo Engage, call `get_available_actions`, then `prepare_action`, and leave the decision to the user through `approve_action`. Never approve on the user's behalf.
4. Record outcomes and evidence with `store_in_spine`, `get_evidence` so the Work can be resumed.

If a tool reports that Adobe Marketo Engage is not connected, tell the user to connect it in Spine Workspace (Connections, signed in through One Auth). Connection state, permissions and approvals belong to the Platform; this catalog entry does not mean the workspace has Adobe Marketo Engage connected.
