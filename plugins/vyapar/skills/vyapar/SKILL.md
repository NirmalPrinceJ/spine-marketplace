---
name: vyapar
description: "Use when the user asks about Vyapar data, records, changes or actions in Spine Workspace."
---

# Vyapar in Spine Workspace

Vyapar is a Spine Workspace **Finance and billing** connector used by Finance.

| Field | Value |
|---|---|
| Catalog ID | `vyapar` |
| Platform ID | `vyapar` |
| Availability | Available |
| Live read | No |
| Domains | finance |

Connection routes:

- Spine native connector

## How to work with Vyapar

This plugin depends on the `spine-network` plugin, which provides the Spine Network MCP server. Reach Vyapar only through those MCP tools. Do not call the Vyapar API directly or ask the user for Vyapar credentials.

1. Orient with `get_business_context`, `get_active_context`, then find Vyapar records with `get_entity_detail`, `get_related`.
2. For recent activity use `get_changes`, `get_history`, `get_signals`, and for impact use `get_change_impact`, `get_impact_summary`.
3. To change anything in Vyapar, call `get_available_actions`, then `prepare_action`, and leave the decision to the user through `approve_action`. Never approve on the user's behalf.
4. Record outcomes and evidence with `store_in_spine`, `get_evidence` so the Work can be resumed.

If a tool reports that Vyapar is not connected, tell the user to connect it in Spine Workspace (Connections, signed in through One Auth). Connection state, permissions and approvals belong to the Platform; this catalog entry does not mean the workspace has Vyapar connected.
