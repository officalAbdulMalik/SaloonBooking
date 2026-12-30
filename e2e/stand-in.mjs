// Stands in for Stripe and Google while the browser tests run, so nothing leaves this computer.
import { createServer } from "node:http";

const port = Number(process.argv[2]);
const self = `http://localhost:${port}`;
const pages = new Map();
const kept = new Map(); // answers by idempotency key, as Stripe does
let n = 0;

createServer(async (req, res) => {
  const url = new URL(req.url, self);
  let raw = "";
  for await (const c of req) raw += c;
  const body = new URLSearchParams(raw);
  const json = (data, status = 200) => { res.writeHead(status, { "Content-Type": "application/json" }); res.end(JSON.stringify(data)); };
  const go = (to) => { res.writeHead(303, { Location: to }); res.end(); };
  const once = (make) => { const key = req.headers["idempotency-key"]; if (!kept.has(key)) kept.set(key, make()); return json(kept.get(key)); };
  const p = url.pathname;

  if (p === "/v1/checkout/sessions")
    return once(() => {
      const id = `cs_${++n}`;
      const page = { id, url: `${self}/pay/${id}`, status: "open", payment_status: "unpaid", payment_intent: null, amount_total: Number(body.get("line_items[0][price_data][unit_amount]")) };
      pages.set(id, { ...page, back: body.get("success_url").replace("{CHECKOUT_SESSION_ID}", id), to: body.get("payment_intent_data[transfer_data][destination]") });
      return page;
    });
  const session = p.match(/^\/v1\/checkout\/sessions\/(\w+)(\/expire)?$/);
  if (session) {
    const page = pages.get(session[1]);
    if (session[2]) {
      if (page.status !== "open") return json({ error: { type: "invalid_request_error" } }, 400);
      page.status = "expired";
    }
    return json(page);
  }
  const pay = p.match(/^\/pay\/(\w+)$/);
  if (pay) {
    const page = pages.get(pay[1]);
    if (req.method === "POST") {
      Object.assign(page, { status: "complete", payment_status: "paid", payment_intent: `pi_${pay[1]}` });
      return go(page.back);
    }
    res.writeHead(200, { "Content-Type": "text/html" });
    return res.end(`<form method="post"><p>Total $${page.amount_total / 100}</p><button>Pay now</button></form>`);
  }
  if (p === "/v1/refunds") return body.get("reverse_transfer") === "true" && body.get("payment_intent") ? once(() => ({ id: `re_${++n}`, status: "succeeded" })) : json({}, 400);
  if (p === "/v2/core/accounts") return json({ id: `acct_${++n}` });
  if (p.startsWith("/v2/core/accounts/")) return json({ configuration: { recipient: { capabilities: { stripe_balance: { stripe_transfers: { status: "active" } } } } } });
  if (p === "/v2/core/account_links") return json({ url: JSON.parse(raw).use_case.account_onboarding.return_url });

  if (p === "/google" && req.method === "GET") return go(`${url.searchParams.get("redirect_uri")}?${new URLSearchParams({ state: url.searchParams.get("state"), code: url.searchParams.get("nonce") })}`);
  if (p === "/google") {
    const claims = { iss: "https://accounts.google.com", aud: body.get("client_id"), exp: Date.now() / 1000 + 600, nonce: body.get("code"), email: "greta.google@gmail.com", email_verified: true, name: "Greta Google" };
    return json({ id_token: `x.${Buffer.from(JSON.stringify(claims)).toString("base64url")}.x` });
  }
  json({ ok: true });
}).listen(port);
