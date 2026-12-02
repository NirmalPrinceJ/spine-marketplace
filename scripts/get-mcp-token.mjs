// One-time helper: obtain an authorization-code token for Spine Network MCP.
//
// Run this on a machine where you can open a browser and sign in yourself:
//   node scripts/get-mcp-token.mjs
// It prints the access token to stdout and writes nothing to disk. Paste it into
// the probe as an environment variable and never into a file, a commit or chat:
//   SPINE_MCP_TOKEN=<token> npm run probe:live
//
// The token endpoint sits behind a bot filter that answers 403 "error code 1010"
// to clients without a browser User-Agent, so every request below sends one.
import { createHash, randomBytes } from "node:crypto";
import { createServer } from "node:http";

const ISSUER = "https://auth.spineworkspace.com";
const RESOURCE = "https://mcp.spineworkspace.com/mcp";
const SCOPES = "mcp:tools mcp:resources tenant:read";
const PORT = 8765;
const REDIRECT = `http://127.0.0.1:${PORT}/callback`;
const UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";

const b64url = (buffer) => buffer.toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/u, "");

function fail(message) {
  console.error(message);
  process.exit(1);
}

const registration = await fetch(`${ISSUER}/oauth/register`, {
  method: "POST",
  headers: { "Content-Type": "application/json", "User-Agent": UA },
  body: JSON.stringify({
    client_name: "spine-marketplace-live-gate-local",
    grant_types: ["authorization_code"],
    response_types: ["code"],
    token_endpoint_auth_method: "none",
    redirect_uris: [REDIRECT],
    scope: SCOPES,
  }),
});
if (!registration.ok) fail(`Client registration failed: ${registration.status} ${await registration.text()}`);
const client = await registration.json();
if (!client.client_id) fail(`Client registration returned no client_id: ${JSON.stringify(client).slice(0, 200)}`);

const verifier = b64url(randomBytes(32));
const challenge = b64url(createHash("sha256").update(verifier).digest());
const state = b64url(randomBytes(16));
const authorize = new URL(`${ISSUER}/oauth/authorize`);
authorize.searchParams.set("response_type", "code");
authorize.searchParams.set("client_id", client.client_id);
authorize.searchParams.set("redirect_uri", REDIRECT);
authorize.searchParams.set("scope", SCOPES);
authorize.searchParams.set("state", state);
authorize.searchParams.set("resource", RESOURCE);
authorize.searchParams.set("code_challenge", challenge);
authorize.searchParams.set("code_challenge_method", "S256");

console.error(`Registered client ${client.client_id} with redirect ${REDIRECT}`);
console.error("\nOpen this URL, sign in, and approve access:\n");
console.error(`  ${authorize.toString()}\n`);
console.error(`Waiting for the callback on ${REDIRECT} (2 minutes)…`);

const code = await new Promise((resolve, reject) => {
  const server = createServer((request, response) => {
    const url = new URL(request.url, REDIRECT);
    if (url.pathname !== "/callback") {
      response.writeHead(404).end();
      return;
    }
    const error = url.searchParams.get("error");
    const returned = url.searchParams.get("code");
    const returnedState = url.searchParams.get("state");
    response.writeHead(200, { "Content-Type": "text/plain" }).end(
      error ? `Authorization failed: ${error}` : "Authorization received. You can close this tab.",
    );
    server.close();
    if (error) reject(new Error(`${error} ${url.searchParams.get("error_description") ?? ""}`.trim()));
    else if (!returned) reject(new Error("No authorization code in the callback."));
    else if (returnedState !== state) reject(new Error("State mismatch: the callback did not belong to this request."));
    else resolve(returned);
  });
  server.listen(PORT, "127.0.0.1");
  setTimeout(() => {
    server.close();
    reject(new Error("Timed out waiting for the browser callback."));
  }, 120_000).unref();
}).catch((error) => fail(String(error.message ?? error)));

const tokenResponse = await fetch(`${ISSUER}/oauth/token`, {
  method: "POST",
  headers: { "Content-Type": "application/x-www-form-urlencoded", "User-Agent": UA },
  body: new URLSearchParams({
    grant_type: "authorization_code",
    client_id: client.client_id,
    redirect_uri: REDIRECT,
    code,
    code_verifier: verifier,
    resource: RESOURCE,
  }),
});
if (!tokenResponse.ok) fail(`Token exchange failed: ${tokenResponse.status} ${await tokenResponse.text()}`);
const token = await tokenResponse.json();
if (!token.access_token) fail(`Token response had no access_token: ${JSON.stringify(Object.keys(token))}`);

console.error(`\nScope: ${token.scope ?? "(none returned)"} · expires in ${token.expires_in ?? "?"}s`);
console.error("Run the probe with this token, and do not save it anywhere:\n");
console.log(token.access_token);
