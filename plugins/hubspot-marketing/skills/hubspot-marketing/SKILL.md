---
name: hubspot-marketing
description: "Use when the user asks about HubSpot Marketing Hub data, records, changes or actions in Spine Workspace."
---

# HubSpot Marketing Hub in Spine Workspace

HubSpot Marketing Hub is a Spine Workspace **Marketing automation and email** connector used by Marketing.

| Field | Value |
|---|---|
| Catalog ID | `hubspot-marketing` |
| Platform ID | `hubspot-marketing` |
| Availability | Available |
| Live read | No |
| Domains | marketing |

Connection routes:

- Spine native connector

## How to work with HubSpot Marketing Hub

This plugin depends on the `spine-network` plugin, which provides the Spine Network MCP server. Reach HubSpot Marketing Hub only through those MCP tools. Do not call the HubSpot Marketing Hub API directly or ask the user for HubSpot Marketing Hub credentials.

1. Orient with `get_business_context`, `get_active_context`, then find HubSpot Marketing Hub records with `get_entity_detail`, `get_related`.
2. For recent activity use `get_changes`, `get_history`, `get_signals`, and for impact use `get_change_impact`, `get_impact_summary`.
3. To change anything in HubSpot Marketing Hub, call `get_available_actions`, then `prepare_action`, and leave the decision to the user through `approve_action`. Never approve on the user's behalf.
4. Record outcomes and evidence with `store_in_spine`, `get_evidence` so the Work can be resumed.

If a tool reports that HubSpot Marketing Hub is not connected, tell the user to connect it in Spine Workspace (Connections, signed in through One Auth). Connection state, permissions and approvals belong to the Platform; this catalog entry does not mean the workspace has HubSpot Marketing Hub connected.
