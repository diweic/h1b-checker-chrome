function json(data, status = 200, headers = {}) {
  return Response.json(data, {
    status,
    headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", ...headers },
  });
}

export default {
  fetch(request) {
    const path = new URL(request.url).pathname;
    switch (path) {
      case "/health":
        if (request.method !== "GET") return json({ error: "Method not allowed." }, 405, { Allow: "GET" });
        return json({ service: "h1b-checker", hostedResearch: "pending-openai-access" });
      case "/account":
      case "/sign-in":
      case "/sign-out":
      case "/research":
        if (request.method !== "POST") return json({ error: "Method not allowed." }, 405, { Allow: "POST" });
        return json({
          code: "hostedAccessPending",
          error: "Hosted ChatGPT plan access is pending. Use the local H1B Checker helper for live research.",
        }, 503);
      default:
        return json({ error: "Not found." }, 404);
    }
  },
};
