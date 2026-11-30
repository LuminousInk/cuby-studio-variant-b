// Password gate for /studio/private/* (the client-preview build of Cuby Studio that includes the LA Rebuild home).
// The password lives in the STUDIO_PASSWORD environment variable (secret). A correct password sets an HttpOnly cookie
// holding an HMAC of the password, so changing STUDIO_PASSWORD signs everyone out.
import type { Config, Context } from "@netlify/edge-functions";

const COOKIE = "cuby_studio_private";
const HOME = "/studio/private/?home=la-rebuild";
const enc = new TextEncoder();

async function sign(secret: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = await crypto.subtle.sign("HMAC", key, enc.encode("cuby-studio-private-v1"));
  return [...new Uint8Array(mac)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function same(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

function safeNext(v: unknown): string {
  const s = typeof v === "string" ? v : "";
  return s.startsWith("/studio/private") && !s.startsWith("//") && !s.includes("\\") ? s : HOME;
}

function page(next: string, failed: boolean, status: number): Response {
  const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const html = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex"><title>Client preview | Cuby Studio</title><link rel="icon" type="image/png" href="/assets/favicon.png">
<style>
@font-face{font-family:"Chakra Petch";src:url("/fonts/chakra-petch-latin-400-normal.woff2") format("woff2");font-weight:400;font-display:swap}
@font-face{font-family:"Chakra Petch";src:url("/fonts/chakra-petch-latin-500-normal.woff2") format("woff2");font-weight:500;font-display:swap}
*{box-sizing:border-box}html,body{margin:0;height:100%}
body{background:#0b0c0e;color:#fbfaf7;font-family:"Chakra Petch","Segoe UI",system-ui,sans-serif;display:grid;place-items:center;padding:24px}
.box{width:100%;max-width:420px;border:1px solid #2c3037;background:#14161a;padding:36px 32px}
img{height:24px;width:auto;display:block;margin-bottom:28px}
.k{color:#FB762A;font-size:.8rem;letter-spacing:.14em;text-transform:uppercase;margin:0 0 10px}
h1{font-weight:500;font-size:1.7rem;margin:0 0 10px}
p{color:#a7abb2;line-height:1.55;margin:0 0 24px;font-size:.95rem}
label{display:block;font-size:.8rem;letter-spacing:.08em;text-transform:uppercase;color:#a7abb2;margin-bottom:8px}
input{width:100%;font:inherit;font-size:1rem;color:#fbfaf7;background:#0b0c0e;border:1px solid #2c3037;padding:13px 14px;outline:none}
input:focus{border-color:#a7abb2}
button{margin-top:16px;width:100%;font:inherit;font-weight:500;letter-spacing:.06em;text-transform:uppercase;color:#0b0c0e;background:#FB762A;border:0;padding:14px;cursor:pointer}
.err{color:#ff8a7a;font-size:.9rem;margin:12px 0 0}
a{color:#a7abb2}
</style></head><body><form class="box" method="post" action="/studio/private/login">
<img src="/assets/cuby-logo-white.png" alt="Cuby"><p class="k">Client preview</p><h1>LA Rebuild</h1>
<p>This home is private. Enter the password your Cuby team gave you.</p>
<label for="pw">Password</label><input id="pw" name="password" type="password" autocomplete="current-password" required autofocus>
<input type="hidden" name="next" value="${esc(next)}">
<button type="submit">Open the preview</button>${failed ? '<p class="err" role="alert">That password did not match. Please try again.</p>' : ""}
<p style="margin:22px 0 0;font-size:.85rem"><a href="/studio/">Back to Cuby Studio</a></p></form></body></html>`;
  return new Response(html, {
    status,
    headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex" },
  });
}

export default async (req: Request, context: Context) => {
  const password = Netlify.env.get("STUDIO_PASSWORD");
  if (!password) return new Response("The client preview is not configured yet.", { status: 503, headers: { "cache-control": "no-store" } });
  const token = await sign(password);
  const url = new URL(req.url);

  if (url.pathname === "/studio/private/login") {
    if (req.method !== "POST") return Response.redirect(new URL(HOME, url), 303);
    const form = await req.formData();
    const given = String(form.get("password") ?? "");
    const next = safeNext(form.get("next"));
    if (given && same(await sign(given), token)) {
      return new Response(null, {
        status: 303,
        headers: {
          location: next,
          "cache-control": "no-store",
          "set-cookie": `${COOKIE}=${token}; Path=/studio/private; HttpOnly; Secure; SameSite=Lax; Max-Age=2592000`,
        },
      });
    }
    return page(next, true, 401);
  }

  const cookie = context.cookies.get(COOKIE) ?? "";
  if (cookie && same(cookie, token)) {
    const res = await context.next();
    const out = new Response(res.body, res);
    out.headers.set("x-robots-tag", "noindex");
    out.headers.set("cache-control", "private, no-store");
    return out;
  }
  const accept = req.headers.get("accept") ?? "";
  if (req.method === "GET" && accept.includes("text/html")) return page(url.pathname + url.search, false, 401);
  return new Response("Unauthorized", { status: 401, headers: { "cache-control": "no-store" } });
};

export const config: Config = { path: ["/studio/private", "/studio/private/*"] };
