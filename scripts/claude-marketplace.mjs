import assert from "node:assert/strict";
import { catalogUrl, json } from "./sources.mjs";

export const claudeMarketplacePath = ".claude-plugin/marketplace.json";
export const claudeMarketplaceName = "spineworkspace";
export const networkPluginName = "spine-network";

const pluginVersion = "0.1.0";
export const author = { name: "Spine Workspace", url: "https://spineworkspace.com" };
const pluginNamePattern = /^[a-z0-9][a-z0-9._-]*$/u;
const routeLabels = {
  "spine-connector": "Spine native connector",
  "composio-managed": "Composio with managed OAuth",
  "composio-user-key": "Composio with the customer's own API key",
};

// Builds a Claude Code plugin marketplace with the Spine Network MCP plugin and one
// skill plugin per external connector. Connector plugins depend on spine-network, so
// every installed connector shares the single Spine Network MCP connection.
export function buildClaudeMarketplace({ connectors, networkSource, tools }) {
  const files = new Map();
  const toolSet = new Set(tools);
  const plugins = [{
    name: networkPluginName,
    source: networkSource,
    displayName: "Spine Network",
    description: "Spine Network MCP: governed business context, Work and continuity across every Spine Workspace connector.",
    category: "Spine Workspace",
    tags: ["spine", "mcp", "connectors"],
  }];

  for (const connector of [...connectors].sort((a, b) => a.id.localeCompare(b.id))) {
    const name = `spine-${connector.id}`;
    assert.match(name, pluginNamePattern, `Invalid Claude plugin name: ${name}`);
    const dir = `plugins/${connector.id}`;
    const available = connector.availability === "available";
    const description = available
      ? `Work with ${connector.name} (${connector.category}) through Spine Workspace connectors and Spine Network MCP.`
      : `${connector.name} (${connector.category}) Spine Workspace listing. The connection route is not available yet.`;

    files.set(`${dir}/.claude-plugin/plugin.json`, json({
      name,
      displayName: `Spine · ${connector.name}`,
      version: pluginVersion,
      description,
      author,
      homepage: "https://spineworkspace.com",
      repository: catalogUrl,
      keywords: unique(["spine", connector.id, connector.category, ...(connector.departments ?? [])]
        .map((word) => word.toLowerCase())),
    }));
    files.set(`${dir}/skills/${connector.id}/SKILL.md`, skill(connector, toolSet));

    plugins.push({
      name,
      source: `./${dir}`,
      displayName: `Spine · ${connector.name}`,
      description,
      category: connector.category,
      tags: unique(["spine", connector.shelf, ...(connector.domains ?? [])].filter(Boolean)),
      dependencies: [networkPluginName],
      metadata: {
        catalogId: connector.id,
        ...(connector.platformId && { platformId: connector.platformId }),
        shelf: connector.shelf,
        availability: connector.availability,
        routes: connector.routes,
      },
    });
  }
  assert.equal(new Set(plugins.map((plugin) => plugin.name)).size, plugins.length, "Duplicate Claude plugin name");

  files.set(claudeMarketplacePath, json({
    $schema: "https://json.schemastore.org/claude-code-marketplace.json",
    name: claudeMarketplaceName,
    description: "Spine Workspace connectors for Claude Code. Install spine-network, then the connector plugins your team uses.",
    owner: author,
    plugins,
  }));
  return { files, plugins };
}

function skill(connector, tools) {
  const use = (...names) => names.filter((name) => tools.has(name)).map((name) => `\`${name}\``).join(", ");
  const reads = connector.reads?.length ? connector.reads.join(", ") : null;
  const routes = connector.routes.length
    ? connector.routes.map((route) => `- ${routeLabels[route] ?? route}`).join("\n")
    : "- None yet. The Platform has not published a connection route for this connector.";
  const description = connector.availability === "available"
    ? `Use when the user asks about ${connector.name} data, records, changes or actions in Spine Workspace${reads ? ` (for example ${reads.toLowerCase()})` : ""}.`
    : `Use when the user asks about connecting or using ${connector.name} in Spine Workspace. It is listed but not available to connect yet.`;

  return `---
name: ${connector.id}
description: ${JSON.stringify(description)}
---

# ${connector.name} in Spine Workspace

${connector.name} is a Spine Workspace **${connector.category}** connector${connector.departments?.length ? ` used by ${connector.departments.join(", ")}` : ""}.

| Field | Value |
|---|---|
| Catalog ID | \`${connector.id}\` |
| Platform ID | \`${connector.platformId ?? connector.id}\` |
| Availability | ${connector.availability === "available" ? "Available" : "Not available yet"} |
| Live read | ${connector.liveRead ? "Yes" : "No"} |${reads ? `\n| Reads | ${reads} |` : ""}${connector.domains?.length ? `\n| Domains | ${connector.domains.join(", ")} |` : ""}

Connection routes:

${routes}

## How to work with ${connector.name}

This plugin depends on the \`${networkPluginName}\` plugin, which provides the Spine Network MCP server. Reach ${connector.name} only through those MCP tools. Do not call the ${connector.name} API directly or ask the user for ${connector.name} credentials.

1. Orient with ${use("get_business_context", "get_active_context")}, then find ${connector.name} records with ${use("get_entity_detail", "get_related")}.
2. For recent activity use ${use("get_changes", "get_history", "get_signals")}, and for impact use ${use("get_change_impact", "get_impact_summary")}.
3. To change anything in ${connector.name}, call ${use("get_available_actions")}, then ${use("prepare_action")}, and leave the decision to the user through ${use("approve_action")}. Never approve on the user's behalf.
4. Record outcomes and evidence with ${use("store_in_spine", "get_evidence")} so the Work can be resumed.

${connector.availability === "available"
    ? `If a tool reports that ${connector.name} is not connected, tell the user to connect it in Spine Workspace (Connections, signed in through One Auth).`
    : `${connector.name} cannot be connected yet because the Platform has no connection route for it. If a tool reports that it is not connected, tell the user it is listed but not available yet, and do not send them to Connections to set it up.`} Connection state, permissions and approvals belong to the Platform; this catalog entry does not mean the workspace has ${connector.name} connected.
`;
}

function unique(values) {
  return [...new Set(values)];
}
