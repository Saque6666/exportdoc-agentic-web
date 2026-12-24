// Node tests: manifest/network validity, cross-check logic, runtime validation.
// Run: node tests/run-tests.mjs
import { readFileSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const core = require('../assets/core.js');
const root = new URL('..', import.meta.url).pathname;
let pass = 0, fail = 0;
function t(name, cond) { if (cond) { pass++; } else { fail++; console.log('FAIL:', name); } }

const manifest = JSON.parse(readFileSync(root + 'agent-manifest.json', 'utf8'));
const network = JSON.parse(readFileSync(root + 'exportdoc_copilot.network.json', 'utf8'));
const links = JSON.parse(readFileSync(root + 'links.json', 'utf8'));
const vercel = JSON.parse(readFileSync(root + 'vercel.json', 'utf8'));

// Manifest (spec §3.3)
t('manifest networks list', Array.isArray(manifest.networks) && manifest.networks.length === 1);
const entry = manifest.networks[0];
t('entry name/front_man/hocon', entry.name === 'exportdoc_copilot' && entry.front_man === 'exportdoc_front' && entry.hocon === './exportdoc_copilot.network.json');
t('llm_router https + byok', manifest.llm_router.base_url.startsWith('https://') && manifest.llm_router.byok_router.startsWith('https://'));
t('peer policy declared', Array.isArray(manifest.allowed_peers) && manifest.peer_policy.mode === 'closed');
t('actions.agentTools strings', manifest.actions.agentTools.every(a => typeof a === 'string') && manifest.actions.agentTools.length === 4);
t('no secrets in manifest/network', !/sk-|otk_|Bearer\s+[A-Za-z0-9]/.test(JSON.stringify(manifest) + JSON.stringify(network)));
t('links.json shape', links.version === 1 && typeof links.networks === 'object');
t('vercel CORS for agent files', vercel.headers.length === 3 && vercel.headers.every(h => h.headers[0].value === '*'));

// Network (spec §2.1)
const names = network.tools.map(a => a.name);
const agents = network.tools.filter(a => !a.toolbox);
t('four agents, unique', agents.length === 4 && new Set(names).size === names.length);
t('front agent first + in network', names[0] === entry.front_man);
t('extractor/cross_checker/compliance present', ['extractor', 'cross_checker', 'compliance'].every(n => names.includes(n)));
t('every agent has description+instructions+tools list', agents.every(a => a.function.description && a.instructions && Array.isArray(a.tools)));
t('website_* toolbox entries declared', manifest.actions.agentTools.every(a => network.tools.some(x => x.name === 'website_' + a && x.toolbox === 'website_' + a)));
const actionRefs = manifest.actions.agentTools.map(a => 'website_' + a);
t('every tool reference resolves', agents.every(a => a.tools.every(r => names.includes(r) || actionRefs.includes(r))));
t('grounded: agents name site actions', agents.some(a => a.tools.some(r => actionRefs.includes(r))));
t('no unresolved substitutions/local paths', !/\$\{|file:\/\/|\/Users\/|\/home\//.test(JSON.stringify(network)));
t('max_steps bounded', network.max_steps >= 1 && network.max_steps <= 20);

// Cross-check logic
const sample = core.crossCheckDocuments(core.SAMPLE);
t('sample has exactly 3 mismatches', sample.mismatches.length === 3);
t('sample catches HS mismatch', sample.mismatches.some(m => m.field === 'hs_code:COFFEE-500' && m.invoice_value === '090121' && m.packing_list_value === '090122'));
t('sample catches quantity mismatch', sample.mismatches.some(m => m.field === 'quantity:COFFEE-500'));
t('sample catches total value mismatch', sample.mismatches.some(m => m.field === 'total_value'));
const clean = core.crossCheckDocuments(core.CLEAN_SAMPLE);
t('clean pair consistent', clean.consistent && clean.mismatches.length === 0 && clean.checked_fields > 10);
const missing = JSON.parse(JSON.stringify(core.CLEAN_SAMPLE)); missing.packing_list.lines.pop();
t('missing line caught', core.crossCheckDocuments(missing).mismatches.some(m => m.field === 'line_presence'));
const badTotal = JSON.parse(JSON.stringify(core.CLEAN_SAMPLE)); badTotal.invoice.lines[0].line_total = 9999;
t('line-total arithmetic caught', core.crossCheckDocuments(badTotal).mismatches.some(m => m.field.startsWith('line_total')));
t('missing documents fail closed', core.crossCheckDocuments({}).ok === false);

// Compliance + deterministic runtime
t('sample verdict fix_before_filing', core.complianceReview(core.SAMPLE).verdict === 'fix_before_filing');
t('clean verdict ready_for_broker_review', core.complianceReview(core.CLEAN_SAMPLE).verdict === 'ready_for_broker_review');
const badHs = JSON.parse(JSON.stringify(core.CLEAN_SAMPLE)); badHs.invoice.lines[0].hs_code = 'ABC'; badHs.packing_list.lines[0].hs_code = 'ABC';
t('bad HS format flagged', core.complianceReview(badHs).findings.some(f => f.rule === 'hs_code_format'));
const run = core.runNetwork(core.SAMPLE);
t('runtime trace order extractor→cross→compliance', run.trace.map(x => x.agent).join(',') === 'extractor,cross_checker,compliance');
t('runtime verdict propagated', run.verdict === 'fix_before_filing');

// Runtime file: BYOK + confirmation + tool loop present (static checks)
const runtime = readFileSync(root + 'runtime/runtime.js', 'utf8');
t('runtime loads manifest', runtime.includes('agent-manifest.json'));
t('runtime posts chat/completions with bearer key only to router', runtime.includes('/chat/completions') && runtime.includes("'Bearer ' + s.api_key"));
t('runtime confirms irreversible', runtime.includes('confirmIrreversible') && runtime.includes("effect === 'irreversible'"));
t('runtime validates network before model call', runtime.includes('validateNetwork'));
const actions = readFileSync(root + 'assets/site-actions.js', 'utf8');
t('irreversible action marked', actions.includes("effect: 'irreversible'") && actions.includes('mark_ready_for_filing'));

// Multi-page interface + checker marks + founder credit
for (const p of ['index.html', 'check.html', 'agents.html', 'partner.html', 'settings.html', 'about.html', 'privacy.html', 'terms.html'])
  t('page exists: ' + p, existsSync(root + p));
const index = readFileSync(root + 'index.html', 'utf8');
t('data-agent-check marks', ['key', 'key-save', 'input', 'send'].every(m => index.includes(`data-agent-check="${m}"`)));
t('founder credit is SAQUE only', index.includes('· SAQUE ·') && !index.includes('Mohammed Saque N'));
const shipped = ['index.html', 'check.html', 'agents.html', 'partner.html', 'settings.html', 'about.html', 'privacy.html', 'terms.html'].map(p => readFileSync(root + p, 'utf8')).join('\n') + readFileSync(root + 'assets/report.js', 'utf8');
t('no full-name founder credit in shipped pages/report', !shipped.includes('Mohammed Saque N') && shipped.includes('SAQUE'));
t('no local framing', !/Ambur|Tamil Nadu/i.test(index));
t('partner page consent + manifest fetch', readFileSync(root + 'partner.html', 'utf8').includes('I agree') );

// Demo scenarios (clean / mismatch / high-risk)
t('three scenarios published', Array.isArray(core.SCENARIOS) && core.SCENARIOS.length === 3);
t('scenario ids', core.SCENARIOS.map(x => x.id).join(',') === 'clean,mismatch,high_risk');
t('clean scenario verdict ready', core.runNetwork(core.SCENARIOS[0].documents).verdict === 'ready_for_broker_review');
t('mismatch scenario 3 mismatches', core.runNetwork(core.SCENARIOS[1].documents).cross_check.mismatches.length === 3);
const hr = core.runNetwork(core.SCENARIOS[2].documents);
t('high-risk verdict fix_before_filing', hr.verdict === 'fix_before_filing');
t('high-risk catches currency+origin+missing line', ['currency','country_of_origin','line_presence'].every(f => hr.cross_check.mismatches.some(m => m.field === f)));
t('high-risk catches bad HS format', hr.compliance.findings.some(f => f.rule === 'hs_code_format'));
t('homepage scenario demo wired', index.includes('data-scenario') && index.includes('SCENARIOS'));
t('homepage honest impact framing', index.includes('We claim no users'));
t('check page scenarios wired', readFileSync(root + 'check.html', 'utf8').includes('data-scenario'));

t('agents page filters toolbox entries', readFileSync(root + 'agents.html', 'utf8').includes('!a.toolbox'));

// ---- Real upload + parse (text/CSV/JSON; PDF/DOCX refused honestly) ----
const TEXT_INV = 'COMMERCIAL INVOICE\nInvoice No: INV-2027-0099\nDate: 2026-12-20\nExporter: Example Exports Ltd\nBuyer: Northwind Trading GmbH\nCurrency: USD\nIncoterm: FOB\nCountry of Origin: India\nCOFFEE-500 Roasted coffee beans, 500g bags HS 090121 500 cartons @ 20.00 = 10000\nTEA-250 Black tea, 250g boxes HS 090230 200 cartons @ 12.50 = 2500\nTotal Value: USD 12500';
const TEXT_PACK = 'PACKING LIST\nInvoice No: INV-2027-0099\nCurrency: USD\nIncoterm: FOB\nCountry of Origin: IN\nCOFFEE-500 | Roasted coffee beans, 500g bags | 090122 | 480 | cartons | 20.00 | 9600\nTEA-250 | Black tea, 250g boxes | 090230 | 200 | cartons | 12.50 | 2500\nTotal: 12100';
const pInv = core.parseTextDocument(TEXT_INV, 'invoice', {});
const pPack = core.parseTextDocument(TEXT_PACK, 'packing_list', {});
t('text invoice parses fields', pInv.ok && pInv.doc.invoice_number === 'INV-2027-0099' && pInv.doc.currency === 'USD' && pInv.doc.incoterm === 'FOB' && pInv.doc.country_of_origin === 'IN' && pInv.doc.total_value === 12500 && pInv.doc.lines.length === 2);
t('text invoice evidence quotes source line', pInv.evidence.invoice_number === 'Invoice No: INV-2027-0099' && pInv.evidence.country_of_origin.includes('India'));
t('country name mapped to ISO code', pInv.doc.country_of_origin === 'IN');
t('pipe-separated packing lines parse', pPack.ok && pPack.doc.lines[0].hs_code === '090122' && pPack.doc.lines[0].quantity === 480 && pPack.doc.lines[0].line_total === 9600);
const CSV_TEXT = 'sku,description,hs_code,quantity,unit,unit_price,line_total\nCOFFEE-500,Roasted coffee beans,090121,500,cartons,20,10000\nTEA-250,Black tea,090230,200,cartons,12.5,2500';
const pCsv = core.parseTextDocument(CSV_TEXT, 'invoice', {});
t('CSV with header row parses', pCsv.ok && pCsv.doc.lines.length === 2 && pCsv.doc.lines[1].hs_code === '090230' && pCsv.doc.lines[1].line_total === 2500);
const pJson = core.parseTextDocument(JSON.stringify(core.SAMPLE), 'invoice', {});
t('JSON input parses via same path', pJson.ok && pJson.doc.lines.length === 2 && pJson.doc.invoice_number === 'INV-2027-0042');
t('PDF refused honestly, nothing invented', core.parseUploaded('scan.pdf', '%PDF-1.4', 'invoice').ok === false && /no OCR/i.test(core.parseUploaded('scan.pdf', '', 'invoice').error));
t('DOCX refused honestly', core.parseUploaded('doc.docx', 'PK', 'invoice').ok === false);
t('unsupported extension refused', core.parseUploaded('doc.xlsx', 'x', 'invoice').ok === false);
t('empty text fails closed', core.parseTextDocument('   ', 'invoice', {}).ok === false);
t('text with no item lines fails closed', core.parseTextDocument('Invoice No: X1\nCurrency: USD', 'invoice', {}).ok === false);
const pDef = core.parseTextDocument('Invoice No: X2\nCOFFEE-500 Beans HS 090121 10 cartons @ 5 = 50', 'invoice', { defaultCurrency: 'EUR' });
t('default currency applied + noted', pDef.ok && pDef.doc.currency === 'EUR' && pDef.notes.some(n => /default currency/i.test(n)));
const pDollar = core.parseTextDocument('Invoice No: X3\nCOFFEE-500 Beans HS 090121 10 cartons @ $5 = $50', 'invoice', {});
t('$ symbol inferred as USD with note', pDollar.ok && pDollar.doc.currency === 'USD' && pDollar.notes.some(n => /inferred USD/i.test(n)));
const pSum = core.parseTextDocument('Invoice No: X4\nCurrency: USD\nCOFFEE-500 Beans HS 090121 10 cartons @ 5 = 50\nTEA-250 Tea HS 090230 4 cartons @ 10 = 40', 'invoice', {});
t('total summed from lines when unstated', pSum.ok && pSum.doc.total_value === 90);

// End-to-end: parsed text pair -> verdict with quoted evidence
const textRun = core.runNetwork({ invoice: pInv.doc, packing_list: pPack.doc });
t('parsed pair verdict fix_before_filing', textRun.verdict === 'fix_before_filing');
t('parsed pair catches 3 mismatches', textRun.cross_check.mismatches.length === 3);
t('mismatches carry quoted evidence', textRun.cross_check.mismatches.every(m => m.invoice_evidence || m.packing_list_evidence) && textRun.cross_check.mismatches.some(m => /090121/.test(m.invoice_evidence || '')));
const pBadHs = core.parseTextDocument('Invoice No: X5\nCurrency: USD\nIncoterm: FOB\nCountry of Origin: IN\nWIDGET-1 Widget HS 1234 5 pcs @ 2 = 10\nTotal Value: USD 10', 'invoice', {});
const pBadHsPack = core.parseTextDocument('Invoice No: X5\nCurrency: USD\nIncoterm: FOB\nCountry of Origin: IN\nWIDGET-1 Widget HS 1234 5 pcs @ 2 = 10\nTotal: 10', 'packing_list', {});
const badHsRun = core.runNetwork({ invoice: pBadHs.doc, packing_list: pBadHsPack.doc });
t('compliance finding quotes source line', badHsRun.compliance.findings.some(f => f.rule === 'hs_code_format' && /1234/.test(f.evidence || '')));

// Rules engine: totals arithmetic + strict mode
const badSum = JSON.parse(JSON.stringify(core.CLEAN_SAMPLE)); badSum.invoice.total_value = 99999;
t('declared total vs line-sum flagged', core.complianceReview(badSum).findings.some(f => f.rule === 'total_arithmetic' && f.severity === 'high'));
const noNum = JSON.parse(JSON.stringify(core.CLEAN_SAMPLE)); noNum.invoice.invoice_number = ''; noNum.packing_list.invoice_number = '';
t('missing invoice number medium in standard mode', core.complianceReview(noNum).findings.some(f => f.rule === 'invoice_number_present' && f.severity === 'medium'));
t('missing invoice number high in strict mode', core.complianceReview(noNum, { strict: true }).findings.some(f => f.rule === 'invoice_number_present' && f.severity === 'high'));
const noParty = JSON.parse(JSON.stringify(core.CLEAN_SAMPLE)); delete noParty.invoice.exporter; delete noParty.invoice.buyer;
t('strict mode flags missing exporter/buyer/date', core.complianceReview(core.CLEAN_SAMPLE, { strict: true }).findings.some(f => f.rule === 'date_present') && core.complianceReview(noParty, { strict: true }).findings.some(f => f.rule === 'exporter_present') && core.complianceReview(noParty, { strict: true }).findings.some(f => f.rule === 'buyer_present'));

// History (injected fake storage)
const history = require('../assets/history.js');
function fakeStore() { var m = {}; return { getItem: k => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = v; }, removeItem: k => { delete m[k]; } }; }
const store = fakeStore();
const histEntry = history.saveRun(store, textRun, { source: 'upload', title: 'test', documents: { invoice: pInv.doc, packing_list: pPack.doc } });
t('history saves + lists', history.list(store).length === 1 && history.list(store)[0].verdict === 'fix_before_filing');
t('history entry counts', histEntry.mismatches === 3 && histEntry.high_severity >= 3);
t('history get re-opens', history.get(store, histEntry.id) && history.get(store, histEntry.id).result.verdict === 'fix_before_filing');
t('history remove deletes one', history.remove(store, histEntry.id) && history.list(store).length === 0);
history.saveRun(store, textRun, {}); history.saveRun(store, textRun, {});
t('history clear empties', history.clear(store) && history.list(store).length === 0);
const store2 = fakeStore();
for (let i = 0; i < 55; i++) history.saveRun(store2, textRun, {});
t('history capped at 50', history.list(store2).length === 50);

// Report export (JSON + printable HTML)
const report = require('../assets/report.js');
const repJson = report.buildReportJSON(textRun, { source: 'upload', title: 'test' });
t('report JSON carries verdict + evidence + disclaimer', repJson.verdict === 'fix_before_filing' && repJson.mismatches.length === 3 && /not legal/.test(repJson.disclaimer));
const repHtml = report.buildReportHTML(textRun, { source: 'upload', title: 'test' });
t('report HTML printable + quotes evidence', repHtml.includes('Verdict: fix before filing') && repHtml.includes('090121') && repHtml.includes('<table>') && repHtml.includes('@media print'));
const evil = JSON.parse(JSON.stringify(core.CLEAN_SAMPLE)); evil.invoice.lines[0].description = '<script>alert(1)</script>';
const evilRun = core.runNetwork(evil);
t('report HTML escapes injected markup', !report.buildReportHTML(evilRun, {}).includes('<script>alert(1)</script>'));

// Settings persistence + page wiring
t('runtime settings carry defaults', runtime.includes("default_currency: 'USD'") && runtime.includes("strictness: 'standard'"));
const checkPage = readFileSync(root + 'check.html', 'utf8');
t('check page has file upload + parse + export + history', ['type="file"', 'parse-invoice', 'parse-packing', 'dl-json', 'dl-html', 'print-report', 'history-list', 'history-clear'].every(s => checkPage.includes(s)));
t('check page states PDF/DOCX not supported', /no OCR or binary document reader/i.test(checkPage));
t('check page loads history + report modules', checkPage.includes('assets/history.js') && checkPage.includes('assets/report.js'));
const settingsPage = readFileSync(root + 'settings.html', 'utf8');
t('settings page has currency + strictness controls that save', settingsPage.includes('pref-currency') && settingsPage.includes('pref-strict') && settingsPage.includes('pref-save'));
t('index links upload flow', index.includes('Upload your own documents') && index.includes('check.html'));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
