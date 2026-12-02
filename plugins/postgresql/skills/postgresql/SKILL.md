---
name: postgresql
description: "Use when the user asks about PostgreSQL data, records, changes or actions in Spine Workspace."
---

# PostgreSQL in Spine Workspace

PostgreSQL is a Spine Workspace **Data and BI** connector used by RevOps, Finance, Product.

| Field | Value |
|---|---|
| Catalog ID | `postgresql` |
| Platform ID | `postgresql` |
| Availability | Available |
| Live read | No |
| Domains | founder-business-ops, revops |

Connection routes:

- Spine native connector

## How to work with PostgreSQL

This plugin depends on the `spine-network` plugin, which provides the Spine Network MCP server. Reach PostgreSQL only through those MCP tools. Do not call the PostgreSQL API directly or ask the user for PostgreSQL credentials.

1. Orient with `get_business_context`, `get_active_context`, then find PostgreSQL records with `get_entity_detail`, `get_related`.
2. For recent activity use `get_changes`, `get_history`, `get_signals`, and for impact use `get_change_impact`, `get_impact_summary`.
3. To change anything in PostgreSQL, call `get_available_actions`, then `prepare_action`, and leave the decision to the user through `approve_action`. Never approve on the user's behalf.
4. Record outcomes and evidence with `store_in_spine`, `get_evidence` so the Work can be resumed.

If a tool reports that PostgreSQL is not connected, tell the user to connect it in Spine Workspace (Connections, signed in through One Auth). Connection state, permissions and approvals belong to the Platform; this catalog entry does not mean the workspace has PostgreSQL connected.
