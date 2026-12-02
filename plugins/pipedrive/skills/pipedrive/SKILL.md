---
name: pipedrive
description: "Use when the user asks about Pipedrive data, records, changes or actions in Spine Workspace."
---

# Pipedrive in Spine Workspace

Pipedrive is a Spine Workspace **CRM** connector used by Sales, RevOps, Customer Success.

| Field | Value |
|---|---|
| Catalog ID | `pipedrive` |
| Platform ID | `pipedrive` |
| Availability | Available |
| Live read | No |
| Domains | sales, revops, account-success |

Connection routes:

- Spine native connector
- Composio with the customer's own API key

## How to work with Pipedrive

This plugin depends on the `spine-network` plugin, which provides the Spine Network MCP server. Reach Pipedrive only through those MCP tools. Do not call the Pipedrive API directly or ask the user for Pipedrive credentials.

1. Orient with `get_business_context`, `get_active_context`, then find Pipedrive records with `get_entity_detail`, `get_related`.
2. For recent activity use `get_changes`, `get_history`, `get_signals`, and for impact use `get_change_impact`, `get_impact_summary`.
3. To change anything in Pipedrive, call `get_available_actions`, then `prepare_action`, and leave the decision to the user through `approve_action`. Never approve on the user's behalf.
4. Record outcomes and evidence with `store_in_spine`, `get_evidence` so the Work can be resumed.

If a tool reports that Pipedrive is not connected, tell the user to connect it in Spine Workspace (Connections, signed in through One Auth). Connection state, permissions and approvals belong to the Platform; this catalog entry does not mean the workspace has Pipedrive connected.
