---
name: helpscout
description: "Use when the user asks about Help Scout data, records, changes or actions in Spine Workspace."
---

# Help Scout in Spine Workspace

Help Scout is a Spine Workspace **Customer support** connector used by Support.

| Field | Value |
|---|---|
| Catalog ID | `helpscout` |
| Platform ID | `helpscout` |
| Availability | Available |
| Live read | No |
| Domains | support, technical-account-success |

Connection routes:

- Spine native connector

## How to work with Help Scout

This plugin depends on the `spine-network` plugin, which provides the Spine Network MCP server. Reach Help Scout only through those MCP tools. Do not call the Help Scout API directly or ask the user for Help Scout credentials.

1. Orient with `get_business_context`, `get_active_context`, then find Help Scout records with `get_entity_detail`, `get_related`.
2. For recent activity use `get_changes`, `get_history`, `get_signals`, and for impact use `get_change_impact`, `get_impact_summary`.
3. To change anything in Help Scout, call `get_available_actions`, then `prepare_action`, and leave the decision to the user through `approve_action`. Never approve on the user's behalf.
4. Record outcomes and evidence with `store_in_spine`, `get_evidence` so the Work can be resumed.

If a tool reports that Help Scout is not connected, tell the user to connect it in Spine Workspace (Connections, signed in through One Auth). Connection state, permissions and approvals belong to the Platform; this catalog entry does not mean the workspace has Help Scout connected.
