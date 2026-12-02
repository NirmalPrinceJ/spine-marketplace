import assert from "node:assert/strict";
import test from "node:test";
import { probeAuthorizedMcp } from "./mcp-probe.mjs";

const jsonResponse = (status, body) => ({
  status,
  headers: { get: (name) => (name.toLowerCase() === "content-type" ? "application/json" : null) },
  text: async () => JSON.stringify(body),
});

test("the authorized probe refuses to invent a pass without a credential", async () => {
  const proof = await probeAuthorizedMcp({ contractToolCount: 29 });
  assert.equal(proof.id, "spine-tools-authorized");
  assert.equal(proof.ok, false);
  assert.equal(proof.status, null);
  assert.deepEqual(proof.covers, [], "an unattempted probe must not cover any listing");
  assert.match(proof.skipped, /SPINE_MCP_TOKEN is not set/u);
});

test("a rejected credential records a failure that covers nothing", async () => {
  const proof = await probeAuthorizedMcp({
    token: "not-a-real-token",
    contractToolCount: 29,
    fetchImpl: async () => jsonResponse(401, { error: "invalid_token", message: "Bearer token required" }),
  });
  assert.equal(proof.ok, false);
  assert.equal(proof.status, 401);
  assert.deepEqual(proof.covers, []);
  assert.deepEqual(proof.predicates ?? [], [], "a rejected credential proves no predicate");
  assert.equal(proof.error, "invalid_token: Bearer token required");
  assert(!JSON.stringify(proof).includes("not-a-real-token"), "the credential must never reach the evidence");
});

test("a completed handshake covers the tool listing and reports contract drift", async () => {
  const calls = [];
  const fetchImpl = async (_url, init) => {
    const payload = JSON.parse(init.body);
    calls.push({ method: payload.method, auth: init.headers.Authorization, session: init.headers["Mcp-Session-Id"] });
    if (payload.method === "initialize") {
      return {
        status: 200,
        headers: { get: (n) => (n.toLowerCase() === "mcp-session-id" ? "sess-1" : n.toLowerCase() === "content-type" ? "application/json" : null) },
        text: async () => JSON.stringify({ jsonrpc: "2.0", id: 1, result: { protocolVersion: "2025-06-18", capabilities: {} } }),
      };
    }
    if (payload.method === "tools/list") {
      return jsonResponse(200, { jsonrpc: "2.0", id: 2, result: { tools: [{ name: "b_tool" }, { name: "a_tool" }] } });
    }
    return jsonResponse(202, {});
  };

  const proof = await probeAuthorizedMcp({ token: "secret-token", contractToolCount: 29, fetchImpl });
  assert.equal(proof.ok, true);
  assert.deepEqual(proof.covers, ["spine-tools-mcp"]);
  assert.deepEqual(proof.tools, ["a_tool", "b_tool"], "tool names are sorted for stable evidence");
  assert.equal(proof.toolCount, 2);
  assert.equal(proof.sessionEstablished, true);
  assert.match(proof.contractDrift, /lists 29 tools; the server listed 2/u);
  assert.deepEqual(proof.predicates, [], "a drifted surface does not verify the contract");
  assert.deepEqual(calls.map((c) => c.method), ["initialize", "notifications/initialized", "tools/list"]);
  assert.equal(calls[2].session, "sess-1", "the session id is carried from initialize");
  assert(!JSON.stringify(proof).includes("secret-token"));
});
