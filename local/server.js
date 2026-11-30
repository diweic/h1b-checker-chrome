import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { fileURLToPath } from "node:url";
import { ChatGPTError, createChatGPTSession } from "./chatgpt.js";
import { research } from "./research.js";

const hostname = "127.0.0.1";
const port = 47621;
const base = "http://" + hostname + ":" + port;
const redirectUri = base + "/auth/callback";
const registrationPath = fileURLToPath(new URL("../.local/registration.json", import.meta.url));
const manifest = JSON.parse(await readFile(new URL("../extension/manifest.json", import.meta.url), "utf8"));
const extensionId = createHash("sha256").update(Buffer.from(manifest.key, "base64"))
  .digest("hex").slice(0, 32).replace(/[0-9a-f]/g, digit => String.fromCharCode(97 + parseInt(digit, 16)));
const extensionOrigin = "chrome-extension://" + extensionId;
const account = await createChatGPTSession({ registrationPath, redirectUri });

function json(response, status, data) {
  response.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  response.end(JSON.stringify(data));
}

async function readJob(request) {
  let body = "";
  for await (const chunk of request.setEncoding("utf8")) {
    body += chunk;
    if (body.length > 4096) return null;
  }
  try {
    const { job } = JSON.parse(body);
    const validText = value => typeof value === "string" && Boolean(value.trim()) && value.length <= 200;
    if (!job || typeof job.id !== "string" || !/^[1-9][0-9]{0,19}$/.test(job.id) ||
        !validText(job.company) || !validText(job.title) || job.conflictingMetadata ||
        (job.location != null && !validText(job.location))) return null;
    return job;
  } catch {
    return null;
  }
}

const server = createServer(async (request, response) => {
  response.setHeader("Cache-Control", "no-store");
  response.setHeader("X-Content-Type-Options", "nosniff");
  if (request.headers.host !== hostname + ":" + port) return json(response, 403, { error: "Forbidden" });

  const url = new URL(base + request.url);
  if (request.method === "GET" && url.pathname === "/auth/callback") {
    const result = await account.completeSignIn(url.searchParams);
    response.writeHead(result.ok ? 200 : 400, {
      "Content-Type": "text/plain; charset=utf-8",
      "Referrer-Policy": "no-referrer",
      "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'",
    });
    return response.end(result.message);
  }

  if (request.headers.origin !== extensionOrigin) return json(response, 403, { error: "Forbidden" });
  response.setHeader("Access-Control-Allow-Origin", extensionOrigin);
  if (request.method === "OPTIONS") {
    response.writeHead(204, {
      "Access-Control-Allow-Methods": "POST",
      "Access-Control-Allow-Headers": "Content-Type",
    });
    return response.end();
  }
  if (request.method !== "POST" || request.headers["content-type"] !== "application/json") {
    return json(response, 405, { error: "Expected a JSON POST" });
  }

  const controller = new AbortController();
  response.on("close", () => controller.abort());
  let accessToken;

  try {
    switch (url.pathname) {
      case "/account":
        return json(response, 200, account.status());
      case "/sign-in":
        return json(response, 200, { url: await account.beginSignIn() });
      case "/sign-out":
        await account.signOut();
        return json(response, 200, account.status());
      case "/research": {
        const job = await readJob(request);
        if (!job) return json(response, 400, { error: "The selected LinkedIn job could not be verified." });
        accessToken = await account.accessToken();
        controller.signal.throwIfAborted();
        const result = await research(job, accessToken, controller.signal);
        return json(response, 200, { result });
      }
      default:
        return json(response, 404, { error: "Not found" });
    }
  } catch (error) {
    if (response.destroyed || controller.signal.aborted) return;
    if (error instanceof ChatGPTError) {
      if (error.code === "signInRequired" && accessToken) account.forgetRejectedToken(accessToken);
      return json(response, error.code === "signInRequired" ? 401 : 502, { code: error.code, error: error.message });
    }
    return json(response, 500, { error: "The local H1B Checker helper could not finish this request." });
  }
});

server.on("error", error => {
  console.error(error.code === "EADDRINUSE"
    ? "Port " + port + " is already in use. Check whether the H1B Checker helper is already running."
    : "Could not start the H1B Checker helper: " + error.message);
  process.exitCode = 1;
});
server.listen(port, hostname, () => {
  console.log("H1B Checker helper ready at " + base + ". Leave this terminal open while using Chrome.");
});
