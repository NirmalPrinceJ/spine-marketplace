import assert from "node:assert/strict";
import test from "node:test";
import { buildClaudeMarketplace, claudeMarketplacePath } from "./claude-marketplace.mjs";

const connector = (id, routes) => ({
  id, name: id.toUpperCase(), category: "CRM", kind: "connector", shelf: "apps",
  routes, availability: routes.length ? "available" : "not_available_yet", liveRead: false,
});
const build = (connectors) => buildClaudeMarketplace({
  connectors, networkSource: "./distribution/claude", tools: ["get_business_context"],
});
const pluginNames = ({ files }) => JSON.parse(files.get(claudeMarketplacePath)).plugins.map(({ name }) => name);

test("a connector gains its Claude plugin when the Gateway publishes a route and loses it when withdrawn", () => {
  const listed = build([connector("alpha", ["spine-connector"]), connector("beta", [])]);
  assert.deepEqual(pluginNames(listed), ["spine-network", "spine-alpha"]);
  assert(![...listed.files.keys()].some((path) => path.startsWith("plugins/beta/")));

  const published = build([connector("alpha", ["spine-connector"]), connector("beta", ["composio-managed"])]);
  assert.deepEqual(pluginNames(published), ["spine-network", "spine-alpha", "spine-beta"]);
  assert(published.files.has("plugins/beta/skills/beta/SKILL.md"));

  const withdrawn = build([connector("alpha", []), connector("beta", ["composio-managed"])]);
  assert.deepEqual(pluginNames(withdrawn), ["spine-network", "spine-beta"]);
});

test("a connector marked available without a route is rejected", () => {
  assert.throws(() => build([{ ...connector("alpha", []), availability: "available" }]),
    /Connectable connector without a route: alpha/);
});
