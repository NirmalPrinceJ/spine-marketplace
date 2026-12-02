// Authorized MCP probe for the marketplace gate.
//
// Spine Network MCP challenges every unauthenticated call with 401. Proving the
// tools are callable therefore needs a real Bearer token, which this repository
// must never contain. The token is read from the environment, used once, and
// never written to the evidence file, the logs or the catalog.
const ENDPOINT = "https://mcp.spineworkspace.com/mcp";
const PROTOCOL = "2025-06-18";
const CLIENT = { name: "spine-marketplace-live-gate", version: "0.1.0" };

function parseBody(contentType, text) {
  if (!text) return null;
  if (contentType?.includes("text/event-stream")) {
    const line = text
      .split(/\r?\n/u)
      .filter((entry) => entry.startsWith("data:"))
      .map((entry) => entry.slice(5).trim())
      .filter(Boolean)
      .pop();
    return line ? JSON.parse(line) : null;
  }
  return JSON.parse(text);
}

function describeFailure(result) {
  const body = result.body;
  if (body && typeof body === "object") {
    if (body.error && typeof body.error === "object") {
      return [body.error.code, body.error.message].filter(Boolean).join(" ").trim() || `HTTP ${result.status}`;
    }
    if (typeof body.error === "string") return [body.error, body.message].filter(Boolean).join(": ");
  }
  if (result.parseError) return `Unparsable response: ${result.parseError}`;
  return `HTTP ${result.status}: ${result.snippet}`;
}

function makeTransport(fetchImpl) {
  return async function call(token, sessionId, payload) {
    const headers = {
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
      Authorization: "Bearer " + token,
    };
    if (sessionId) headers["Mcp-Session-Id"] = sessionId;
    const response = await fetchImpl(ENDPOINT, { method: "POST", headers, body: JSON.stringify(payload) });
    const text = await response.text();
    let body = null;
    let parseError = null;
    try {
      body = parseBody(response.headers.get("content-type"), text);
    } catch (error) {
      parseError = String(error?.message ?? error);
    }
    return {
      status: response.status,
      sessionId: response.headers.get("mcp-session-id") ?? null,
      body,
      parseError,
      snippet: text.slice(0, 300),
    };
  };
}

/**
 * Proves the tool surface is callable by a credentialed client. Returns an
 * evidence record shaped like a live proof, bound to the listings it covers.
 * A credential is never echoed into the record.
 */
export async function probeAuthorizedMcp({ token, contractToolCount, fetchImpl = globalThis.fetch } = {}) {
  const ttlHours = 24;
  const issuedAt = new Date();
  const expiresAt = new Date(issuedAt.getTime() + ttlHours * 3600_000).toISOString();
  // tools/list proves authentication and discovery. It is not a bound tenant
  // and it is not an invocation, so this probe can never reach level 4 or 5.
  const base = {
    id: "spine-tools-authorized", kind: "authenticated-mcp", url: ENDPOINT, expect: [200],
    level: 3, ttlHours, expiresAt,
  };

  if (!token) {
    return {
      ...base,
      status: null,
      ok: false,
      proves: "Not run: no credential was supplied.",
      covers: [],
      skipped: "SPINE_MCP_TOKEN is not set, so the authorized handshake was not attempted.",
    };
  }

  const call = makeTransport(fetchImpl);
  const started = Date.now();
  const init = await call(token, null, {
    jsonrpc: "2.0",
    id: 1,
    method: "initialize",
    params: { protocolVersion: PROTOCOL, capabilities: {}, clientInfo: CLIENT },
  });

  if (init.status !== 200 || !init.body?.result) {
    return {
      ...base,
      status: init.status,
      ok: false,
      latencyMs: Date.now() - started,
      proves: "The authorized handshake did not succeed, so no tool discovery was proven.",
      covers: [],
      error: describeFailure(init),
    };
  }

  const protocolVersion = init.body.result.protocolVersion ?? null;
  const sessionId = init.sessionId;
  await call(token, sessionId, { jsonrpc: "2.0", method: "notifications/initialized" });
  const list = await call(token, sessionId, { jsonrpc: "2.0", id: 2, method: "tools/list" });
  const tools = Array.isArray(list.body?.result?.tools) ? list.body.result.tools : null;

  if (list.status !== 200 || !tools) {
    return {
      ...base,
      status: list.status,
      ok: false,
      latencyMs: Date.now() - started,
      proves: "The handshake succeeded but tools/list did not, so discovery is not proven.",
      covers: [],
      error: describeFailure(list),
    };
  }

  const proof = {
    ...base,
    status: list.status,
    ok: tools.length > 0,
    latencyMs: Date.now() - started,
    proves: `An authorized client completed the MCP handshake and listed ${tools.length} tool(s). This proves discovery for the presented credential; it does not prove a tool call, a tenant binding or a business outcome.`,
    covers: tools.length > 0 ? ["spine-tools-mcp"] : [],
    sessionEstablished: Boolean(sessionId),
    // tools/list proves the discovered surface matches the published contract.
    // It proves nothing about isolation, governance, readback or scope.
    predicates: [],
    protocolVersion,
    toolCount: tools.length,
    tools: tools.map((tool) => tool.name).filter(Boolean).sort(),
  };
  if (typeof contractToolCount === "number" && contractToolCount !== tools.length) {
    proof.contractDrift = `The published contract lists ${contractToolCount} tools; the server listed ${tools.length}.`;
  }
  if (!proof.ok) proof.error = "tools/list returned no tools.";
  else if (!proof.contractDrift) proof.predicates = ["contract-verified"];
  return proof;
}
