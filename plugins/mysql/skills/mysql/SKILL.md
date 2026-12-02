---
name: mysql
description: "Use when the user asks about MySQL data, records, changes or actions in Spine Workspace."
---

# MySQL in Spine Workspace

MySQL is a Spine Workspace **Data and BI** connector used by RevOps, Finance, Product.

| Field | Value |
|---|---|
| Catalog ID | `mysql` |
| Platform ID | `mysql` |
| Availability | Available |
| Live read | No |
| Domains | founder-business-ops, revops |

Connection routes:

- Spine native connector

## How to work with MySQL

This plugin depends on the `spine-network` plugin, which provides the Spine Network MCP server. Reach MySQL only through those MCP tools. Do not call the MySQL API directly or ask the user for MySQL credentials.

1. Orient with `get_business_context`, `get_active_context`, then find MySQL records with `get_entity_detail`, `get_related`.
2. For recent activity use `get_changes`, `get_history`, `get_signals`, and for impact use `get_change_impact`, `get_impact_summary`.
3. To change anything in MySQL, call `get_available_actions`, then `prepare_action`, and leave the decision to the user through `approve_action`. Never approve on the user's behalf.
4. Record outcomes and evidence with `store_in_spine`, `get_evidence` so the Work can be resumed.

If a tool reports that MySQL is not connected, tell the user to connect it in Spine Workspace (Connections, signed in through One Auth). Connection state, permissions and approvals belong to the Platform; this catalog entry does not mean the workspace has MySQL connected.
