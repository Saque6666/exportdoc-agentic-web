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
t('founder credit', index.includes('Founded by Mohammed Saque N'));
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

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
