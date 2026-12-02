---
name: seamless-ai
description: "Use when the user asks about connecting or using Seamless.AI in Spine Workspace. It is listed but not available to connect yet."
---

# Seamless.AI in Spine Workspace

Seamless.AI is a Spine Workspace **Sales engagement and prospecting** connector used by Sales.

| Field | Value |
|---|---|
| Catalog ID | `seamless-ai` |
| Platform ID | `seamless-ai` |
| Availability | Not available yet |
| Live read | No |
| Domains | sales |

Connection routes:

- None yet. The Platform has not published a connection route for this connector.

## How to work with Seamless.AI

This plugin depends on the `spine-network` plugin, which provides the Spine Network MCP server. Reach Seamless.AI only through those MCP tools. Do not call the Seamless.AI API directly or ask the user for Seamless.AI credentials.

1. Orient with `get_business_context`, `get_active_context`, then find Seamless.AI records with `get_entity_detail`, `get_related`.
2. For recent activity use `get_changes`, `get_history`, `get_signals`, and for impact use `get_change_impact`, `get_impact_summary`.
3. To change anything in Seamless.AI, call `get_available_actions`, then `prepare_action`, and leave the decision to the user through `approve_action`. Never approve on the user's behalf.
4. Record outcomes and evidence with `store_in_spine`, `get_evidence` so the Work can be resumed.

If a tool reports that Seamless.AI is not connected, tell the user to connect it in Spine Workspace (Connections, signed in through One Auth). Connection state, permissions and approvals belong to the Platform; this catalog entry does not mean the workspace has Seamless.AI connected.
