---
name: jotform
description: "Use when the user asks about Jotform data, records, changes or actions in Spine Workspace."
---

# Jotform in Spine Workspace

Jotform is a Spine Workspace **Forms and surveys** connector used by Marketing, Customer Success.

| Field | Value |
|---|---|
| Catalog ID | `jotform` |
| Platform ID | `jotform` |
| Availability | Available |
| Live read | No |
| Domains | marketing, account-success |

Connection routes:

- Composio with the customer's own API key

## How to work with Jotform

This plugin depends on the `spine-network` plugin, which provides the Spine Network MCP server. Reach Jotform only through those MCP tools. Do not call the Jotform API directly or ask the user for Jotform credentials.

1. Orient with `get_business_context`, `get_active_context`, then find Jotform records with `get_entity_detail`, `get_related`.
2. For recent activity use `get_changes`, `get_history`, `get_signals`, and for impact use `get_change_impact`, `get_impact_summary`.
3. To change anything in Jotform, call `get_available_actions`, then `prepare_action`, and leave the decision to the user through `approve_action`. Never approve on the user's behalf.
4. Record outcomes and evidence with `store_in_spine`, `get_evidence` so the Work can be resumed.

If a tool reports that Jotform is not connected, tell the user to connect it in Spine Workspace (Connections, signed in through One Auth). Connection state, permissions and approvals belong to the Platform; this catalog entry does not mean the workspace has Jotform connected.
