---
type: decision
date: 2026-12-19
status: in force
---
# Stargrim Counts Its Visits With Cloudflare Web Analytics

Asked whether stargrim.com should have Cloudflare's visitor analytics, which Cloudflare puts in every page and the
pages' policies were refusing, or the owner should switch them off in Cloudflare, the owner answered:

> "Yes"

## What it settles

- **Every page on stargrim.com runs the analytics script Cloudflare puts in it.** The website's, the launcher's and the
  panel's policies let it load from `static.cloudflareinsights.com` and report to the page's own address, as
  Cloudflare's docs ask. The game at `/play/` has no such policy, so it ran there already.
- **The privacy policy says so**: Cloudflare, which hosts Stargrim, counts visits to its pages with Cloudflare Web
  Analytics.

Links: [[The Website]], [[The Launcher]], [[The Discord Bot]], [[The Account Screen Speaks of Real Accounts]]
