---
name: pagerduty
description: "Use when the user asks about PagerDuty data, records, changes or actions in Spine Workspace (for example incidents, services)."
---

# PagerDuty in Spine Workspace

PagerDuty is a Spine Workspace **Engineering and delivery** connector used by Engineering, Product.

| Field | Value |
|---|---|
| Catalog ID | `pagerduty` |
| Platform ID | `pagerduty` |
| Availability | Available |
| Live read | No |
| Reads | Incidents, Services |
| Domains | product-engineering |

Connection routes:

- Composio with managed OAuth

## How to work with PagerDuty

This plugin depends on the `spine-network` plugin, which provides the Spine Network MCP server. Reach PagerDuty only through those MCP tools. Do not call the PagerDuty API directly or ask the user for PagerDuty credentials.

1. Orient with `get_business_context`, `get_active_context`, then find PagerDuty records with `get_entity_detail`, `get_related`.
2. For recent activity use `get_changes`, `get_history`, `get_signals`, and for impact use `get_change_impact`, `get_impact_summary`.
3. To change anything in PagerDuty, call `get_available_actions`, then `prepare_action`, and leave the decision to the user through `approve_action`. Never approve on the user's behalf.
4. Record outcomes and evidence with `store_in_spine`, `get_evidence` so the Work can be resumed.

If a tool reports that PagerDuty is not connected, tell the user to connect it in Spine Workspace (Connections, signed in through One Auth). Connection state, permissions and approvals belong to the Platform; this catalog entry does not mean the workspace has PagerDuty connected.
