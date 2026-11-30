import { createHash, createPublicKey, randomBytes, randomUUID, verify } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname } from "node:path";

const issuer = "https://auth.openai.com";
const resource = "https://api.openai.com/v1";
const scopes = "openid profile email offline_access resource.invoke chatgpt.tokens.use.direct";
const dynamicClient = "dynamic_agent_client";

export class ChatGPTError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

async function oauthRequest(fetcher, path, fields) {
  return fetcher(issuer + path, {
    method: "POST",
    body: new URLSearchParams(fields),
    redirect: "error",
    signal: AbortSignal.timeout(20_000),
  });
}

async function exchange(fetcher, fields) {
  const response = await oauthRequest(fetcher, "/api/accounts/oauth/token", { ...fields, resource });
  const data = await response.json();
  if (!response.ok) {
    const code = typeof data.error === "string" ? data.error : data.error?.code;
    if (fields.grant_type === "refresh_token" &&
        (response.status === 401 || /^(invalid_grant|invalid_refresh_token|token_expired|refresh_token_)/.test(code ?? ""))) {
      throw new ChatGPTError("signInRequired", "Continue with ChatGPT again to reconnect.");
    }
    throw new ChatGPTError("authFailed", "OpenAI could not complete the ChatGPT sign-in request. Try again.");
  }
  const granted = new Set(typeof data.scope === "string" ? data.scope.split(/\s+/) : []);
  if (!["chatgpt.tokens.use.direct", "resource.invoke"].every(scope => granted.has(scope)) ||
      typeof data.token_type !== "string" || data.token_type.toLowerCase() !== "bearer" ||
      typeof data.access_token !== "string" || !data.access_token ||
      typeof data.refresh_token !== "string" || !data.refresh_token ||
      !Number.isFinite(data.expires_in) || data.expires_in <= 0) {
    throw new ChatGPTError("planRequired", "Sign in with an eligible ChatGPT account and allow access to your plan.");
  }

  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token,
    idToken: data.id_token,
    expiresAt: Date.now() + data.expires_in * 1000,
  };
}

async function verifyIdentity(fetcher, token, client, nonce) {
  const invalid = new ChatGPTError("invalidIdentity", "Could not verify the ChatGPT account. Try signing in again.");
  if (typeof token !== "string") throw invalid;

  try {
    const parts = token.split(".");
    if (parts.length !== 3 || parts.some(part => !/^[A-Za-z0-9_-]+$/.test(part))) throw invalid;
    const [header, claims] = parts.slice(0, 2).map(part => JSON.parse(Buffer.from(part, "base64url")));
    if (header.alg !== "RS256" || typeof header.kid !== "string") throw invalid;

    const response = await fetcher(issuer + "/.well-known/jwks.json", {
      redirect: "error",
      signal: AbortSignal.timeout(20_000),
    });
    if (!response.ok) throw invalid;
    const { keys } = await response.json();
    const jwk = keys.find(key => key.kid === header.kid && key.kty === "RSA");
    if (!jwk || !verify("RSA-SHA256", Buffer.from(parts.slice(0, 2).join(".")),
      createPublicKey({ key: jwk, format: "jwk" }), Buffer.from(parts[2], "base64url"))) throw invalid;

    const now = Date.now() / 1000;
    const audience = [claims.aud].flat();
    if (claims.iss !== issuer || claims.nonce !== nonce || !audience.includes(client) ||
        (audience.length > 1 && claims.azp !== client) ||
        !Number.isFinite(claims.exp) || claims.exp <= now ||
        !Number.isFinite(claims.iat) || claims.iat > now + 5 ||
        typeof claims.sub !== "string" || !claims.sub) throw invalid;

    return { subject: claims.sub, email: typeof claims.email === "string" ? claims.email : null };
  } catch {
    throw invalid;
  }
}

export async function createChatGPTSession({ registrationPath, redirectUri, fetcher = fetch }) {
  let registration;
  try {
    registration = JSON.parse(await readFile(registrationPath, "utf8"));
    if (typeof registration?.hostId !== "string" || !registration.hostId) throw new Error("Invalid registration");
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
    registration = { hostId: "urn:uuid:" + randomUUID() };
  }

  async function saveRegistration(next) {
    await mkdir(dirname(registrationPath), { recursive: true, mode: 0o700 });
    const temporaryPath = registrationPath + "." + randomUUID();
    await writeFile(temporaryPath, JSON.stringify(next), { mode: 0o600, flag: "wx" });
    await rename(temporaryPath, registrationPath);
    registration = next;
  }

  let attempt;
  let session;
  let refreshing;
  let accountError;
  let signingIn = false;

  return {
    status() {
      const pending = signingIn || Boolean(attempt && attempt.expiresAt > Date.now());
      return { connected: Boolean(session), email: session?.email, pending, error: accountError };
    },

    async beginSignIn() {
      if (signingIn) throw new ChatGPTError("busy", "A sign-in request is already being completed.");
      await saveRegistration(registration);
      accountError = undefined;
      const client = registration.clientId ?? dynamicClient;
      const state = randomBytes(32).toString("base64url");
      const nonce = randomBytes(32).toString("base64url");
      const verifier = randomBytes(32).toString("base64url");
      attempt = { client, state, nonce, verifier, expiresAt: Date.now() + 180_000 };

      const url = new URL(issuer + "/api/accounts/authorize");
      url.search = new URLSearchParams({
        client_id: client,
        ext_agent_host_id: registration.hostId,
        response_type: "code",
        redirect_uri: redirectUri,
        scope: scopes,
        resource,
        state,
        nonce,
        code_challenge: createHash("sha256").update(verifier).digest("base64url"),
        code_challenge_method: "S256",
      });
      if (client === dynamicClient) url.searchParams.set("agent_name_hint", "H1B Checker");
      return url.href;
    },

    async completeSignIn(params) {
      if (!attempt || attempt.expiresAt <= Date.now() ||
          params.getAll("state").length !== 1 || params.get("state") !== attempt.state) {
        return { ok: false, message: "This sign-in link is invalid or expired. Return to H1B Checker and try again." };
      }

      const current = attempt;
      attempt = undefined;
      signingIn = true;
      try {
        if (params.has("error")) throw new ChatGPTError("consentDenied", "ChatGPT sign-in was declined or unavailable.");
        const code = params.get("code");
        const returnedClient = params.get("client_id");
        const client = current.client === dynamicClient ? returnedClient : current.client;
        if (!code || params.getAll("code").length !== 1 || params.getAll("client_id").length > 1 ||
            !/^oaiapp_[A-Za-z0-9_-]+$/.test(client ?? "") || (returnedClient && returnedClient !== client) ||
            (params.has("iss") && params.get("iss") !== issuer)) {
          throw new ChatGPTError("invalidIdentity", "OpenAI returned an unexpected sign-in response. Try again.");
        }

        const tokens = await exchange(fetcher, {
          grant_type: "authorization_code",
          client_id: client,
          code,
          code_verifier: current.verifier,
          redirect_uri: redirectUri,
        });
        const identity = await verifyIdentity(fetcher, tokens.idToken, client, current.nonce);
        if (registration.subject && registration.subject !== identity.subject) {
          throw new ChatGPTError("accountMismatch", "Choose the same ChatGPT account you previously connected.");
        }

        await saveRegistration({ hostId: registration.hostId, clientId: client, subject: identity.subject });
        session = { ...tokens, email: identity.email };
        return { ok: true, message: "You’re signed in. Return to the H1B Checker side panel." };
      } catch (error) {
        accountError = error instanceof ChatGPTError ? error.message : "ChatGPT sign-in failed. Try again.";
        return { ok: false, message: accountError };
      } finally {
        signingIn = false;
      }
    },

    async accessToken() {
      const current = session;
      if (!current) throw new ChatGPTError("signInRequired", "Continue with ChatGPT before starting research.");
      if (current.expiresAt > Date.now() + 30_000) return current.accessToken;

      if (!refreshing) {
        refreshing = exchange(fetcher, {
          grant_type: "refresh_token",
          client_id: registration.clientId,
          refresh_token: current.refreshToken,
        }).then(tokens => {
          if (session !== current) throw new ChatGPTError("signInRequired", "Continue with ChatGPT again to reconnect.");
          session = { ...tokens, email: current.email };
          return session.accessToken;
        }).catch(error => {
          if (session === current && error.code === "signInRequired") session = undefined;
          throw error;
        }).finally(() => { refreshing = undefined; });
      }
      return refreshing;
    },

    forgetRejectedToken(token) {
      if (session?.accessToken === token) session = undefined;
    },

    async signOut() {
      if (signingIn) throw new ChatGPTError("busy", "Wait for sign-in to finish before signing out.");
      const current = session;
      session = undefined;
      attempt = undefined;
      accountError = undefined;
      if (!current) return;
      await oauthRequest(fetcher, "/api/accounts/oauth/revoke", {
        token: current.refreshToken,
        token_type_hint: "refresh_token",
        client_id: registration.clientId,
      }).catch(() => {});
    },
  };
}
