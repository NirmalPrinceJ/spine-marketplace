---
name: woocommerce
description: "Use when the user asks about WooCommerce data, records, changes or actions in Spine Workspace."
---

# WooCommerce in Spine Workspace

WooCommerce is a Spine Workspace **Commerce and logistics** connector used by Supply Chain.

| Field | Value |
|---|---|
| Catalog ID | `woocommerce` |
| Platform ID | `woocommerce` |
| Availability | Available |
| Live read | No |
| Domains | founder-business-ops |

Connection routes:

- Spine native connector

## How to work with WooCommerce

This plugin depends on the `spine-network` plugin, which provides the Spine Network MCP server. Reach WooCommerce only through those MCP tools. Do not call the WooCommerce API directly or ask the user for WooCommerce credentials.

1. Orient with `get_business_context`, `get_active_context`, then find WooCommerce records with `get_entity_detail`, `get_related`.
2. For recent activity use `get_changes`, `get_history`, `get_signals`, and for impact use `get_change_impact`, `get_impact_summary`.
3. To change anything in WooCommerce, call `get_available_actions`, then `prepare_action`, and leave the decision to the user through `approve_action`. Never approve on the user's behalf.
4. Record outcomes and evidence with `store_in_spine`, `get_evidence` so the Work can be resumed.

If a tool reports that WooCommerce is not connected, tell the user to connect it in Spine Workspace (Connections, signed in through One Auth). Connection state, permissions and approvals belong to the Platform; this catalog entry does not mean the workspace has WooCommerce connected.
