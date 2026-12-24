# Devpost submission pack — Open Agentic Web Challenge

Deadline: Mon 11 Jan 2027, 8:00 AM PT = 21:30 IST. Submit by 10 Jan IST to be safe.
Eligibility: Ace is 20 (confirmed 24 Dec 2026) — age of majority satisfied; India not excluded.
Nothing here has been submitted/registered; Ace approves the final submission.

## Project name
ExportDoc Copilot — the document that checks itself

## Tagline
An open agentic website whose Extractor, Cross-checker and Compliance agents verify invoice and packing list agree before customs — callable by any other agentic site.

## Text description (paste into Devpost)

**The problem.** Small exporters lose money and days when a commercial invoice
and packing list disagree: a transposed HS code, a quantity edited in one
document only, a total that no longer adds up. Customs finds it first, and the
exporter pays for the delay, re-inspection or wrong duty.

**What we built.** ExportDoc Copilot as an open agentic website — try it in
60 seconds, no key and no account: three one-click demo shipments (clean,
everyday mismatch, high-risk) on the homepage run the full agent network in
your browser and show every mismatch with both values and the fix. Its agent
network is published as data — `agent-manifest.json` plus
`exportdoc_copilot.network.json` — and runs in the visitor's browser on the
visitor's own LLM key (default router: Mozilla Otari). Three specialist agents
do the work: an **Extractor** validates and normalises structured documents, a
**Cross-checker** compares invoice vs packing list field by field (HS code,
quantity, unit, line totals, total value, currency, Incoterm, country of
origin, invoice number) and reports every mismatch with both values and a
plain-English fix, and a **Compliance** agent checks HS-code format, Incoterm,
currency and origin codes and ends with a fix-before-filing or
ready-for-broker-review verdict. A front agent routes requests between them.
The agents act through grounded site actions (`website_extract_documents`,
`website_cross_check_documents`, `website_compliance_review`); marking a
shipment ready for filing is marked irreversible and the runtime asks the
visitor to confirm before it runs. The deterministic checks also run with no
key at all, on-device. **Upload your own documents:** the Check page accepts
real invoice and packing-list files (.txt, .md, .csv, .json) or pasted text —
the Extractor parses invoice number, HS codes, quantities, totals, currency,
Incoterm and origin, quoting the source line for every field — then the
Cross-checker and Compliance agents run the same network over your documents,
every mismatch and finding quoting its evidence, with a downloadable JSON or
printable HTML report and a history of past runs saved in your browser.

**Why agentic-web, not just a chatbot.** The point is inter-agent discovery: a
freight forwarder's, marketplace's or bank's agentic website can list our
network URL in its agent's tools, get its visitor's consent, and call our
Cross-checker to verify documents *before accepting a shipment* — no account,
no API-key exchange, no server on either side, and the visitor's key never
reaches us. Our `partner.html` page demonstrates exactly that call: it
discovers the agents from the public manifest, asks consent, runs the
Cross-checker in the caller's browser and shows the mismatches it caught.

**Significantly updated existing project (honest disclosure).** ExportDoc
Copilot already existed as a plain-English step wizard with offline on-device
checks (v1.1.1, exportdoc-copilot.vercel.app). Everything agentic is new work
for this challenge: the published manifest + network JSON, the browser runtime
(BYOK chat, agent-to-agent delegation, grounded site actions, irreversible
confirmation), the multi-page agent interface, the cross-site caller page, CORS
publication of the agent files, and the test suite.

**Honest limits.** Text-based documents only — no OCR, PDF or DOCX reading
yet (the Check page refuses those files plainly instead of guessing). No
accounts, no server database or sync — history lives in your browser only.
Shadow pre-checking only: it never files with customs and is not
legal or customs advice; a broker should still review before filing.

**Built with:** standard web technologies only — HTML/CSS/JavaScript, JSON,
CORS, Vercel static hosting; OpenAI-compatible BYOK routing (Mozilla Otari by
default). Built by SAQUE.

## Links to fill in at submission
- Live agentic website URL: https://exportdoc-agentic-web.vercel.app
  (deployed 24 Dec 2026; `/`, `/partner.html`, `/agent-manifest.json`,
  `/exportdoc_copilot.network.json` and `/links.json` verified 200 with
  `Access-Control-Allow-Origin: *`; keep live until ≥ 18 Jan 2027 5pm PT)
- Video: _<public YouTube URL, <2 min>_
- Screenshots: ready in `screenshots/` in the repo (01-home,
  02-high-risk-result, 03-clean-result, 04-agents, 05-check, 06-partner) —
  upload these to Devpost; retake only if the design changes again.
- Optional community contribution: the original dependency-free browser
  runtime + deterministic core, link the public repo.

## Video script (<2 min, Ace on camera/narrating — no AI narration)

Rules: entrant must explain, in-browser footage, public YouTube, <2:00,
no third-party trademarks/music. Record screen + face cam, ~1:45 target.

- **0:00–0:15 (face):** "I'm Mohammed Saque N. Exporters lose days when their
  invoice and packing list disagree and customs finds it first. I turned my
  ExportDoc Copilot into an open agentic website that catches it before."
- **0:15–0:40 (browser, home):** Click "High-risk shipment". "Three agents —
  Extractor, Cross-checker, Compliance — just ran in my browser, no key, no
  account. They caught the wrong currency and origin, a missing product line
  and a malformed HS code — each with both values and the fix in plain
  English. The clean shipment passes just as fast."
- **0:40–1:05 (browser, Agents page + manifest):** "The network is published
  as JSON — manifest, agents, capabilities — and runs on the visitor's own
  LLM key. Here's the chat using my Otari key, delegating to the Cross-checker
  agent and its grounded site action." (Send: "Check the sample documents.")
- **1:05–1:35 (browser, partner page):** "Now the important part: another
  agentic website — say a freight forwarder — discovers our agents from the
  manifest, asks its visitor's consent, and calls our Cross-checker before
  accepting the shipment. No account, no server, their key never reaches us."
  (Click the consent/call button, show result table.)
- **1:35–1:50 (face):** "Honest limits: structured input only, no OCR yet, and
  it's a pre-check, not a customs filing. The document checks itself — and any
  agent on the web can ask it to. Thank you."

## What needs Ace (in order)
1. **Devpost account + Join Hackathon** on cognizant-agenticweb.devpost.com
   (also unlocks Otari credits for early registrants — first 100 per repo README).
2. **Otari account/key** for the chat demo + video (low spending limit key).
3. ~~Deploy this folder to Vercel~~ — done 24 Dec 2026:
   https://exportdoc-agentic-web.vercel.app (production, verified 200 + CORS).
   Note: the Vercel project is not Git-linked (GitHub integration did not
   cover this repo), so future changes need a redeploy of the local files.
4. ~~Run official conformance check~~ — run 24 Dec 2026 with Ace's explicit
   go-ahead, against https://exportdoc-agentic-web.vercel.app/ :
   **published-files check PASS on every criterion** (S1, S2, M1–M5, L1,
   N1–N12, F1, and R1 reference runtime loads the network). One WARN (R1)
   was fixed by declaring `website_*` toolbox entries in the network JSON,
   with matching runtime/test updates (tests 47/47), pushed and redeployed.
   Caveats: this VM's DNS returns a proxy-range address, so the checker was
   run with the site's real public IP (from public DNS) bound in a mount
   namespace — the site itself was fetched live over HTTPS. The full page
   check did not complete here: Chrome cannot start sandboxed as root on
   this VM, and no Otari key was set, so the real-model request was
   skipped. Re-run the full check (with an Otari key) from a normal
   machine before submitting to confirm the page check PASS.
5. **Record + upload the <2-min video** (script above; Ace appears/narrates).
6. ~~Screenshots~~ — done 24 Dec 2026, in `screenshots/` (6 PNGs, taken from the upgraded design; includes high-risk and clean demo results).
7. **Final submission approval** on Devpost before 11 Jan 2027 21:30 IST —
   nothing is submitted without Ace's approval.

## Upgrade 24 Dec 2026 (Stage Two polish)
Ace approved editing/running/pushing/redeploying after the execution-risk
flag. Changes: professional redesign (hero, trust strip, agent-network flow
visualisation, KPI result tiles), three one-click demo scenarios
(clean / mismatch / high-risk, fictional labelled data, deep-linkable via
`?scenario=`), honest impact section (no invented users/metrics), 60-second
judge verification path, Agents-page toolbox-filter bug fix found via
screenshot QA, Devpost screenshots in `screenshots/`. Tests 58/58.
Conformance files (manifest/network/links/CORS) untouched.

## End-to-end upgrade 24 Dec 2026 (Stage Two, deep build)
Ace said the applications "still needs more and more upgrades and deep work —
this is not being a fully working end to end platform". Built and deployed
(commit d973a3e, Vercel deployment dpl_5SzGwTQkVxF1QydVtuExf51rdJKW):
real document upload + parse on the Check page (.txt/.md/.csv/.json and pasted
text; labelled fields, CSV header tables, pipe-separated and loose item lines;
every extracted field quotes its source line), cross-check + compliance rules
engine over the parsed documents (totals arithmetic, strict mode for missing
invoice number/exporter/buyer/date, every finding with quoted evidence),
downloadable JSON + printable HTML report, run history in browser localStorage
(list / re-open / delete / clear), and a settings page that really persists
default currency and strictness alongside the BYOK key. Tests 58 → 95, all
green. **What still isn't end-to-end:** no OCR/PDF/DOCX reading (refused
plainly, nothing faked); no server database or accounts (history is
browser-local only); no Otari key yet, so the real-model request in the page
check is still unproven. Live pages/JSON verified 200 with CORS `*`; the
live-served parser ran an upload→verdict flow (fix_before_filing, 3
mismatches, quoted evidence). Conformance files check re-run after this
deploy: **PASS on every criterion again** (S1, S2, M1–M5, L1, N1–N12, F1,
R1) — the checker states "The files meet the Stage 1 criteria". Same VM DNS
caveat as before (real public IP 216.198.79.195 from public DNS bound over
/etc/hosts in a mount namespace, plus the proxy host entry kept so the
checker's fetch reaches the egress proxy; site fetched live over HTTPS).
Page check still cannot complete on this VM: Meta Chromium exits code 13
("Hatch WebGL domain policy is required for browser startup") and no other
Chrome is installed — the checker itself calls this "a problem in the check,
not in your site". No Otari key was set, so the real-model request was
skipped. Still to do before submitting: full page check with an Otari key
from a normal (non-root) machine to confirm page-check PASS.
Ace explicitly approved re-running the official checker after the upgrade
(commit 5ec708f). Result against https://exportdoc-agentic-web.vercel.app/ :
**published-files check PASS on every criterion again** (S1, S2, M1–M5, L1,
N1–N12, F1, R1 reference runtime loads it and starts at the front agent) —
the checker itself states "The files meet the Stage 1 criteria". Same VM
DNS caveat as before: real public IP (216.198.79.131, from public DNS)
bound over /etc/hosts in a mount namespace; site fetched live over HTTPS.
Full page check attempted twice and still cannot complete on this VM
(checker exit 2, "a problem in the check, not in your site"): Playwright
headless-shell Chrome refuses to run sandboxed as root, and Meta Chromium
refuses to start under the checker; running as a non-root user inside the
mount namespace is not permitted here. No Otari key was set, so the
real-model request was skipped (checker: result can still PASS without it,
but it won't confirm a real model accepts the page's requests). Tests
58/58; live pages/JSON verified 200 with CORS `*`. Still to do before
submitting: full page check with an Otari key from a normal (non-root)
machine to confirm page-check PASS.

## Footer credit fix + redeploy 24 Dec 2026 (SAQUE only)
Standing order applied: every "Founded by Mohammed Saque N" / "© 2026
Mohammed Saque N" in the shipped app now credits just SAQUE — footers on all
8 pages ("ExportDoc Copilot · SAQUE · …", "© 2026 SAQUE"), about page
("Built by SAQUE."), terms body, and the printable report footer. Test
updated + a sweep test added (no full-name founder credit in any shipped
page/report): **tests 96/96 green**. Commit 3f6618b, pushed to
`Saque6666/exportdoc-agentic-web` main. Redeployed to production
(dpl_AS1dLTa9r4npeMGrsQ3EuhqTFivw): live homepage footer verified "· SAQUE ·",
0 full-name hits, all 12 routes 200, CORS `*` on the three agent JSON files,
and the live conformance files are byte-identical to local (SHA1 match) —
conformance JSON, runtime and CORS untouched. Video script keeps Ace
introducing himself on camera (entrant must explain). Screenshots in
`screenshots/` do not show the footer (checked 01, 02, 05), so no retakes
needed; note they are Devpost upload assets in the repo and are not served
by the live site (404, same as before this change).
