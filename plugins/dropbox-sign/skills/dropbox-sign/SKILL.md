---
name: dropbox-sign
description: "Use when the user asks about Dropbox Sign data, records, changes or actions in Spine Workspace."
---

# Dropbox Sign in Spine Workspace

Dropbox Sign is a Spine Workspace **Proposals and e-signature** connector used by Sales, Legal.

| Field | Value |
|---|---|
| Catalog ID | `dropbox-sign` |
| Platform ID | `dropbox-sign` |
| Availability | Available |
| Live read | No |
| Domains | sales, legal-compliance |

Connection routes:

- Composio with the customer's own API key

## How to work with Dropbox Sign

This plugin depends on the `spine-network` plugin, which provides the Spine Network MCP server. Reach Dropbox Sign only through those MCP tools. Do not call the Dropbox Sign API directly or ask the user for Dropbox Sign credentials.

1. Orient with `get_business_context`, `get_active_context`, then find Dropbox Sign records with `get_entity_detail`, `get_related`.
2. For recent activity use `get_changes`, `get_history`, `get_signals`, and for impact use `get_change_impact`, `get_impact_summary`.
3. To change anything in Dropbox Sign, call `get_available_actions`, then `prepare_action`, and leave the decision to the user through `approve_action`. Never approve on the user's behalf.
4. Record outcomes and evidence with `store_in_spine`, `get_evidence` so the Work can be resumed.

If a tool reports that Dropbox Sign is not connected, tell the user to connect it in Spine Workspace (Connections, signed in through One Auth). Connection state, permissions and approvals belong to the Platform; this catalog entry does not mean the workspace has Dropbox Sign connected.
