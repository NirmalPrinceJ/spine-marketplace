---
name: dynamics-365
description: "Use when the user asks about Microsoft Dynamics 365 data, records, changes or actions in Spine Workspace."
---

# Microsoft Dynamics 365 in Spine Workspace

Microsoft Dynamics 365 is a Spine Workspace **CRM** connector used by Sales, RevOps, Customer Success.

| Field | Value |
|---|---|
| Catalog ID | `dynamics-365` |
| Platform ID | `dynamics-365` |
| Availability | Available |
| Live read | No |
| Domains | sales, revops, account-success |

Connection routes:

- Composio with managed OAuth

## How to work with Microsoft Dynamics 365

This plugin depends on the `spine-network` plugin, which provides the Spine Network MCP server. Reach Microsoft Dynamics 365 only through those MCP tools. Do not call the Microsoft Dynamics 365 API directly or ask the user for Microsoft Dynamics 365 credentials.

1. Orient with `get_business_context`, `get_active_context`, then find Microsoft Dynamics 365 records with `get_entity_detail`, `get_related`.
2. For recent activity use `get_changes`, `get_history`, `get_signals`, and for impact use `get_change_impact`, `get_impact_summary`.
3. To change anything in Microsoft Dynamics 365, call `get_available_actions`, then `prepare_action`, and leave the decision to the user through `approve_action`. Never approve on the user's behalf.
4. Record outcomes and evidence with `store_in_spine`, `get_evidence` so the Work can be resumed.

If a tool reports that Microsoft Dynamics 365 is not connected, tell the user to connect it in Spine Workspace (Connections, signed in through One Auth). Connection state, permissions and approvals belong to the Platform; this catalog entry does not mean the workspace has Microsoft Dynamics 365 connected.
