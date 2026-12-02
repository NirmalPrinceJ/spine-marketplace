---
name: whatsapp
description: "Use when the user asks about WhatsApp Business data, records, changes or actions in Spine Workspace."
---

# WhatsApp Business in Spine Workspace

WhatsApp Business is a Spine Workspace **Communication** connector used by Sales, Marketing, Customer Success, Support.

| Field | Value |
|---|---|
| Catalog ID | `whatsapp` |
| Platform ID | `whatsapp-business` |
| Availability | Available |
| Live read | No |
| Domains | founder-business-ops |

Connection routes:

- Spine native connector

## How to work with WhatsApp Business

This plugin depends on the `spine-network` plugin, which provides the Spine Network MCP server. Reach WhatsApp Business only through those MCP tools. Do not call the WhatsApp Business API directly or ask the user for WhatsApp Business credentials.

1. Orient with `get_business_context`, `get_active_context`, then find WhatsApp Business records with `get_entity_detail`, `get_related`.
2. For recent activity use `get_changes`, `get_history`, `get_signals`, and for impact use `get_change_impact`, `get_impact_summary`.
3. To change anything in WhatsApp Business, call `get_available_actions`, then `prepare_action`, and leave the decision to the user through `approve_action`. Never approve on the user's behalf.
4. Record outcomes and evidence with `store_in_spine`, `get_evidence` so the Work can be resumed.

If a tool reports that WhatsApp Business is not connected, tell the user to connect it in Spine Workspace (Connections, signed in through One Auth). Connection state, permissions and approvals belong to the Platform; this catalog entry does not mean the workspace has WhatsApp Business connected.
