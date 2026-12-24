# ExportDoc Copilot — Open Agentic Website

Cognizant Open Agentic Web Challenge entry (deadline Mon 11 Jan 2027, 21:30 IST).
Founded by Mohammed Saque N.

An open agentic website: the agent network is published as JSON, runs in the
visitor's browser on the visitor's own LLM key (BYOK), and can be called by
other agentic websites. Extractor → Cross-checker → Compliance agents verify a
commercial invoice and packing list agree (HS code, quantity, value) before
customs. Shadow pre-check only — never files with customs, not legal advice.
Structured input only; no OCR/PDF reading, no accounts/sync (stated honestly).

## Files

| File | Purpose |
|---|---|
| `agent-manifest.json` | Public manifest: network name, front agent, router/BYOK, peer policy, site actions (spec §3.3) |
| `exportdoc_copilot.network.json` | Published agent network: `exportdoc_front`, `extractor`, `cross_checker`, `compliance` (spec §2.1) |
| `links.json` | Peer-link map (empty: this site calls no partners by default) |
| `runtime/runtime.js` | Browser runtime: loads + validates manifest/network, runs front agent vs visitor's OpenAI-compatible router, dispatches agent + `website_*` action calls, confirms before irreversible actions |
| `assets/core.js` | Deterministic on-device checks (also runs the network with no key) + real text/CSV/JSON document parser with quoted evidence, cross-check + compliance rules engine (totals arithmetic, strict mode) |
| `assets/history.js` | Check-run history in browser localStorage (list / re-open / delete / clear, capped at 50) |
| `assets/report.js` | Downloadable JSON + printable HTML report builder (evidence-quoted, injection-escaped) |
| `assets/site-actions.js` | Grounded site actions with effect marks (read ×3, irreversible ×1) |
| `index/check/agents/partner/settings/about/privacy/terms.html` | Multi-page interface; `partner.html` is the cross-site caller demo |
| `vercel.json` | CORS `Access-Control-Allow-Origin: *` on the three public agent files |
| `tests/run-tests.mjs` | Node tests (manifest, network, logic, runtime, pages, parser, rules, history, report) — 95 tests |

Upload your own invoice and packing list on the Check page (.txt, .md,
.csv, .json or pasted text): the Extractor parses the fields with the source
line quoted as evidence, the network runs over your documents, and you get a
verdict with a downloadable JSON / printable HTML report and a saved history.
PDF/DOCX are refused plainly — no OCR in this version. Settings (default
currency, strictness, BYOK key) persist in the browser.

## Run locally

```sh
python3 -m http.server 8080   # then open http://127.0.0.1:8080/
node tests/run-tests.mjs      # 95 tests
```

Three one-click demo shipments (clean / everyday mismatch / high-risk,
fictional data) run the full network with no key — deep-linkable, e.g.
`index.html?scenario=high_risk`. Devpost screenshots live in `screenshots/`.

The sample check and Check page need no key. Chat needs your own key
(default router Mozilla Otari, model `alibaba/qwen3.8-flash`); it stays in
your browser and goes only to your router.

## Deploy to Vercel (Ace)

1. Push this folder to a GitHub repo (or add it to the existing
   `Saque6666/exportdoc-copilot` repo as the site root — decide with Ace;
   a separate repo keeps the v1.1.1 product untouched until cutover).
2. Vercel → New Project → import the repo → Framework preset: **Other**,
   no build command, output directory = repo root → Deploy.
3. Verify on the live URL: `/agent-manifest.json`,
   `/exportdoc_copilot.network.json`, `/links.json` return 200 with
   `Access-Control-Allow-Origin: *` (check response headers), and the home
   page sample check shows 3 mismatches.
4. Run the official Stage 1 conformance check from a clone of
   `cognizant-ai-labs/agentic-web`:
   `node conformance/check_site.mjs https://<your-site>/`
   (needs Node 22+ and Chrome; optionally `CONFORMANCE_OTARI_API_KEY=<key>`
   for the one real model request). Fix anything it flags before submitting.
5. Optional true cross-origin demo: deploy a second copy on another Vercel
   project/domain and point `partner.html`'s base URL at it.

Keep the site live until at least one week after judging ends
(18 Jan 2027, 5pm PT per the office-hour summary).

## Spec conformance notes

Built to MVP Profile 0.3 (18 Nov 2026) + the conformance README in
`cognizant-ai-labs/agentic-web`: manifest with name/front_man/hocon, resolved
data-only network JSON, HTTPS + CORS on public agent files, BYOK router
metadata, closed peer policy with `allowed_peers`, grounded `website_*` site
actions listed in `actions.agentTools`, confirmation dialog before the
irreversible action, `data-agent-check` marks for the page checker.
The runtime here is original code written for this site, not the reference
runtime — the checker accepts other runtimes, but only running the official
`check_site.mjs` against the deployed URL proves Stage 1 PASS.
