import assert from "node:assert/strict";
import { createHash, generateKeyPairSync, sign } from "node:crypto";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { createChatGPTSession } from "../local/chatgpt.js";
import { research } from "../local/research.js";

test("local sign-in checks state, verifies the account and never writes tokens to disk", async t => {
  const directory = await mkdtemp(join(tmpdir(), "h1b-sign-in-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const registrationPath = join(directory, "registration.json");
  const redirectUri = "http://127.0.0.1:47621/auth/callback";
  const issuer = "https://auth.openai.com";
  const client = "oaiapp_test";
  const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const kid = "test-key";
  const encode = value => Buffer.from(JSON.stringify(value)).toString("base64url");
  let authorization;
  let refreshes = 0;
  let revoked = false;

  const fetcher = async (url, options) => {
    if (url === issuer + "/.well-known/jwks.json") {
      return Response.json({ keys: [{ ...publicKey.export({ format: "jwk" }), kid }] });
    }
    if (url === issuer + "/api/accounts/oauth/revoke") {
      assert.equal(options.body.get("token"), "rotated-refresh-token");
      revoked = true;
      return new Response(null, { status: 200 });
    }

    assert.equal(url, issuer + "/api/accounts/oauth/token");
    assert.equal(options.body.get("client_id"), client);
    assert.equal(options.body.get("resource"), "https://api.openai.com/v1");
    const tokens = { token_type: "Bearer", scope: "resource.invoke chatgpt.tokens.use.direct" };
    if (options.body.get("grant_type") === "refresh_token") {
      refreshes += 1;
      assert.equal(options.body.get("refresh_token"), "test-refresh-token");
      return Response.json({ ...tokens, access_token: "rotated-token", refresh_token: "rotated-refresh-token", expires_in: 3600 });
    }

    assert.equal(options.body.get("redirect_uri"), redirectUri);
    const challenge = createHash("sha256").update(options.body.get("code_verifier")).digest("base64url");
    assert.equal(challenge, authorization.get("code_challenge"));
    const now = Math.floor(Date.now() / 1000);
    const claims = { iss: issuer, aud: client, sub: "account", nonce: authorization.get("nonce"), iat: now, exp: now + 3600 };
    const jwt = encode({ alg: "RS256", kid }) + "." + encode(claims);
    const signature = sign("RSA-SHA256", Buffer.from(jwt), privateKey).toString("base64url");
    return Response.json({
      ...tokens, access_token: "test-access-token", refresh_token: "test-refresh-token",
      id_token: jwt + "." + signature, expires_in: 20,
    });
  };

  const session = await createChatGPTSession({ registrationPath, redirectUri, fetcher });
  authorization = new URL(await session.beginSignIn()).searchParams;
  assert.equal(authorization.get("client_id"), "dynamic_agent_client");
  const params = new URLSearchParams({ code: "code", client_id: client, state: "wrong-state" });
  assert.equal((await session.completeSignIn(params)).ok, false);
  assert.equal(session.status().pending, true);
  params.set("state", authorization.get("state"));
  assert.equal((await session.completeSignIn(params)).ok, true);
  assert.equal(session.status().connected, true);
  assert.deepEqual(await Promise.all([session.accessToken(), session.accessToken()]), ["rotated-token", "rotated-token"]);
  assert.equal(refreshes, 1);
  assert.deepEqual(JSON.parse(await readFile(registrationPath, "utf8")), {
    hostId: authorization.get("ext_agent_host_id"), clientId: client, subject: "account",
  });
  await session.signOut();
  assert.equal(revoked, true);
  assert.equal(session.status().connected, false);
  const next = new URL(await session.beginSignIn()).searchParams;
  assert.equal(next.get("client_id"), client);
  assert.equal(next.get("ext_agent_host_id"), authorization.get("ext_agent_host_id"));
});

const result = { answer: "unsure", summary: "No verified evidence found.", recentFilings: [], evidence: [], limitations: [] };
const message = { type: "message", content: [{ type: "output_text", text: JSON.stringify(result) }] };

function stream(events) {
  return new Response(events.map(event => "data: " + JSON.stringify(event) + "\r\n\r\n").join(""));
}

test("research uses the subscription token and reads the completed web-search output", async () => {
  const reply = await research({ company: "Example", title: "Analyst" }, "subscription-token", new AbortController().signal,
    async (url, options) => {
      assert.equal(url, "https://api.openai.com/v1/responses");
      assert.equal(options.headers.Authorization, "Bearer subscription-token");
      const body = JSON.parse(options.body);
      assert.equal(body.store, false);
      assert.equal(body.stream, true);
      assert.equal(body.tool_choice, "required");
      assert.deepEqual(body.tools, [{ type: "web_search" }]);
      return stream([
        { type: "response.output_item.done", output_index: 0, item: { type: "web_search_call" } },
        { type: "response.output_item.done", output_index: 1, item: message },
        { type: "response.completed", response: { status: "completed", output: [{}, { type: "message", content: [] }] } },
      ]);
    });
  assert.deepEqual(reply, result);
});

test("research rejects a completed answer that did not search the web", async () => {
  await assert.rejects(
    research({ company: "Example", title: "Analyst" }, "subscription-token", new AbortController().signal,
      async () => stream([{ type: "response.completed", response: { status: "completed", output: [message] } }])),
    { code: "capabilityUnavailable" },
  );
});
