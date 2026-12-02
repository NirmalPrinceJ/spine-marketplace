---
name: google-search-console
description: "Use when the user asks about Google Search Console data, records, changes or actions in Spine Workspace."
---

# Google Search Console in Spine Workspace

Google Search Console is a Spine Workspace **SEO and market intelligence** connector used by Marketing.

| Field | Value |
|---|---|
| Catalog ID | `google-search-console` |
| Platform ID | `google-search-console` |
| Availability | Available |
| Live read | No |
| Domains | marketing, content |

Connection routes:

- Composio with managed OAuth

## How to work with Google Search Console

This plugin depends on the `spine-network` plugin, which provides the Spine Network MCP server. Reach Google Search Console only through those MCP tools. Do not call the Google Search Console API directly or ask the user for Google Search Console credentials.

1. Orient with `get_business_context`, `get_active_context`, then find Google Search Console records with `get_entity_detail`, `get_related`.
2. For recent activity use `get_changes`, `get_history`, `get_signals`, and for impact use `get_change_impact`, `get_impact_summary`.
3. To change anything in Google Search Console, call `get_available_actions`, then `prepare_action`, and leave the decision to the user through `approve_action`. Never approve on the user's behalf.
4. Record outcomes and evidence with `store_in_spine`, `get_evidence` so the Work can be resumed.

If a tool reports that Google Search Console is not connected, tell the user to connect it in Spine Workspace (Connections, signed in through One Auth). Connection state, permissions and approvals belong to the Platform; this catalog entry does not mean the workspace has Google Search Console connected.
