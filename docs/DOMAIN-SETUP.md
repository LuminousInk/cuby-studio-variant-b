# Route cuby-technologies.com to the main site (Netlify project `cubytechnologies`)

Checked 2026-12-01 over DNS-over-HTTPS and HTTP:

| Name | Today |
| --- | --- |
| `cuby-technologies.com` | A records 198.49.23.144, 198.49.23.145, 198.185.159.144, 198.185.159.145 (Squarespace). Serves a 301 to `www`. |
| `www.cuby-technologies.com` | CNAME `ext-sq.squarespace.com` (the older Squarespace "Cuby Concept Demonstration" site) |
| `demonstration.cuby-technologies.com` | CNAME `cubytechnologies.netlify.app` (the main site we have been building) |
| Name servers | `nsc1-4.squarespacedns.com`: DNS for the domain is edited in the Squarespace account (Domains > cuby-technologies.com > DNS settings) |
| MX | none on this domain, so no email is affected |

Nothing below can be done by the coding agents: it needs the Squarespace and Netlify accounts. About 5 minutes.

## A. In Netlify (project `cubytechnologies`)
1. Project configuration > Domain management > Add a domain > `cuby-technologies.com` (confirm "I own it"). Netlify will say the DNS is external.
2. Add `www.cuby-technologies.com` as well (it becomes a redirect or alias).
3. Set `cuby-technologies.com` as the **primary domain**. Keep `demonstration.cuby-technologies.com` as a domain alias so old links still work.
4. HTTPS: after the DNS change below, press "Verify DNS configuration" and "Provision certificate" (Let's Encrypt, automatic).

## B. In Squarespace (Domains > cuby-technologies.com > DNS settings)
Change only these records; leave every other record alone.
1. Delete the 4 apex A records (198.49.23.144, 198.49.23.145, 198.185.159.144, 198.185.159.145). If Squarespace shows them as locked "defaults" tied to the website, first disconnect the domain from the Squarespace site (the site itself stays in the account at its squarespace.com address) or choose to point the domain elsewhere.
2. Add: **A** record, host `@`, value `75.2.60.5` (Netlify's load balancer).
3. Change the `www` CNAME from `ext-sq.squarespace.com` to `cubytechnologies.netlify.app`.
4. Keep the existing `demonstration` CNAME (`cubytechnologies.netlify.app`).

DNS usually updates within minutes (the current TTL is 4 hours, so a few visitors may see the old site for up to 4 hours). After it works, `https://cuby-technologies.com` shows the new site and `www` redirects to it.

## Effects to know
- The old Squarespace site stops being served on cuby-technologies.com and www (it stays in the Squarespace account).
- No email breaks (there are no MX records on this domain).
- The site footer links to `cubytechnologies.com` (a different domain, Cloudflare hosted); unchanged.

## Faster alternative (no Netlify step)
Squarespace Domains can forward `cuby-technologies.com` and `www` to `https://demonstration.cuby-technologies.com`. Visitors then land on the main site, but the address bar shows the `demonstration.` name.
