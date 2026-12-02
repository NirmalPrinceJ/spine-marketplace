---
name: google-sheets
description: "Use when the user asks about Google Sheets data, records, changes or actions in Spine Workspace."
---

# Google Sheets in Spine Workspace

Google Sheets is a Spine Workspace **Files and knowledge** connector used by Service Operations, Product.

| Field | Value |
|---|---|
| Catalog ID | `google-sheets` |
| Platform ID | `google-sheets` |
| Availability | Available |
| Live read | No |
| Domains | founder-business-ops, content |

Connection routes:

- Spine native connector
- Composio with managed OAuth

## How to work with Google Sheets

This plugin depends on the `spine-network` plugin, which provides the Spine Network MCP server. Reach Google Sheets only through those MCP tools. Do not call the Google Sheets API directly or ask the user for Google Sheets credentials.

1. Orient with `get_business_context`, `get_active_context`, then find Google Sheets records with `get_entity_detail`, `get_related`.
2. For recent activity use `get_changes`, `get_history`, `get_signals`, and for impact use `get_change_impact`, `get_impact_summary`.
3. To change anything in Google Sheets, call `get_available_actions`, then `prepare_action`, and leave the decision to the user through `approve_action`. Never approve on the user's behalf.
4. Record outcomes and evidence with `store_in_spine`, `get_evidence` so the Work can be resumed.

If a tool reports that Google Sheets is not connected, tell the user to connect it in Spine Workspace (Connections, signed in through One Auth). Connection state, permissions and approvals belong to the Platform; this catalog entry does not mean the workspace has Google Sheets connected.
