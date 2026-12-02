---
name: monday
description: "Use when the user asks about Monday.com data, records, changes or actions in Spine Workspace."
---

# Monday.com in Spine Workspace

Monday.com is a Spine Workspace **Work management** connector used by Service Operations, Product.

| Field | Value |
|---|---|
| Catalog ID | `monday` |
| Platform ID | `monday` |
| Availability | Available |
| Live read | No |
| Domains | services, product-engineering, founder-business-ops |

Connection routes:

- Spine native connector
- Composio with managed OAuth

## How to work with Monday.com

This plugin depends on the `spine-network` plugin, which provides the Spine Network MCP server. Reach Monday.com only through those MCP tools. Do not call the Monday.com API directly or ask the user for Monday.com credentials.

1. Orient with `get_business_context`, `get_active_context`, then find Monday.com records with `get_entity_detail`, `get_related`.
2. For recent activity use `get_changes`, `get_history`, `get_signals`, and for impact use `get_change_impact`, `get_impact_summary`.
3. To change anything in Monday.com, call `get_available_actions`, then `prepare_action`, and leave the decision to the user through `approve_action`. Never approve on the user's behalf.
4. Record outcomes and evidence with `store_in_spine`, `get_evidence` so the Work can be resumed.

If a tool reports that Monday.com is not connected, tell the user to connect it in Spine Workspace (Connections, signed in through One Auth). Connection state, permissions and approvals belong to the Platform; this catalog entry does not mean the workspace has Monday.com connected.
