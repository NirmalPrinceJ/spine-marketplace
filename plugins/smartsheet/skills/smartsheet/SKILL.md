---
name: smartsheet
description: "Use when the user asks about Smartsheet data, records, changes or actions in Spine Workspace."
---

# Smartsheet in Spine Workspace

Smartsheet is a Spine Workspace **Work management** connector used by Service Operations, Product.

| Field | Value |
|---|---|
| Catalog ID | `smartsheet` |
| Platform ID | `smartsheet` |
| Availability | Available |
| Live read | No |
| Domains | services, product-engineering, founder-business-ops |

Connection routes:

- Composio with the customer's own API key

## How to work with Smartsheet

This plugin depends on the `spine-network` plugin, which provides the Spine Network MCP server. Reach Smartsheet only through those MCP tools. Do not call the Smartsheet API directly or ask the user for Smartsheet credentials.

1. Orient with `get_business_context`, `get_active_context`, then find Smartsheet records with `get_entity_detail`, `get_related`.
2. For recent activity use `get_changes`, `get_history`, `get_signals`, and for impact use `get_change_impact`, `get_impact_summary`.
3. To change anything in Smartsheet, call `get_available_actions`, then `prepare_action`, and leave the decision to the user through `approve_action`. Never approve on the user's behalf.
4. Record outcomes and evidence with `store_in_spine`, `get_evidence` so the Work can be resumed.

If a tool reports that Smartsheet is not connected, tell the user to connect it in Spine Workspace (Connections, signed in through One Auth). Connection state, permissions and approvals belong to the Platform; this catalog entry does not mean the workspace has Smartsheet connected.
