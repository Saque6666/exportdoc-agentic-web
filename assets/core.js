/* ExportDoc Copilot core: deterministic, on-device document checks.
   Works in the browser (window.ExportDocCore) and in Node (module.exports).
   No network, no storage, no keys. Shadow pre-check only: this never files
   anything with customs and is not legal or customs advice. */
(function (root, factory) {
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.ExportDocCore = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var SAMPLE = {
    invoice: {
      document_type: 'commercial_invoice', invoice_number: 'INV-2027-0042',
      exporter: 'Example Exports Ltd', buyer: 'Northwind Trading GmbH',
      currency: 'USD', incoterm: 'FOB', country_of_origin: 'IN',
      lines: [
        { sku: 'COFFEE-500', description: 'Roasted coffee beans, 500g bags', hs_code: '090121', quantity: 500, unit: 'cartons', unit_price: 20, line_total: 10000 },
        { sku: 'TEA-250', description: 'Black tea, 250g boxes', hs_code: '090230', quantity: 200, unit: 'cartons', unit_price: 12.5, line_total: 2500 }
      ],
      total_value: 12500
    },
    packing_list: {
      document_type: 'packing_list', invoice_number: 'INV-2027-0042',
      currency: 'USD', incoterm: 'FOB', country_of_origin: 'IN',
      lines: [
        { sku: 'COFFEE-500', description: 'Roasted coffee beans, 500g bags', hs_code: '090122', quantity: 480, unit: 'cartons', gross_weight_kg: 960 },
        { sku: 'TEA-250', description: 'Black tea, 250g boxes', hs_code: '090230', quantity: 200, unit: 'cartons', gross_weight_kg: 300 }
      ],
      total_value: 12000, total_cartons: 680
    }
  };

  var CLEAN_SAMPLE = JSON.parse(JSON.stringify(SAMPLE));
  CLEAN_SAMPLE.packing_list.lines[0].hs_code = '090121';
  CLEAN_SAMPLE.packing_list.lines[0].quantity = 500;
  CLEAN_SAMPLE.packing_list.total_value = 12500;
  CLEAN_SAMPLE.packing_list.total_cartons = 700;

  function num(v) { var n = Number(v); return Number.isFinite(n) ? n : null; }
  function normHs(v) { return String(v == null ? '' : v).replace(/[^0-9]/g, ''); }
  function money(v) { return Math.round(Number(v) * 100) / 100; }

  /* Extractor agent capability: validate + normalise structured documents.
     (OCR/PDF reading is explicitly out of scope; input is structured data.) */
  function extractDocuments(input) {
    input = input || {};
    var out = { ok: true, errors: [], documents: {} };
    ['invoice', 'packing_list'].forEach(function (kind) {
      var doc = input[kind];
      if (!doc || typeof doc !== 'object') { out.ok = false; out.errors.push(kind + ' is missing'); return; }
      var lines = Array.isArray(doc.lines) ? doc.lines : [];
      if (!lines.length) { out.ok = false; out.errors.push(kind + ' has no lines'); }
      out.documents[kind] = {
        document_type: doc.document_type || kind,
        invoice_number: String(doc.invoice_number || ''),
        currency: String(doc.currency || '').toUpperCase(),
        incoterm: String(doc.incoterm || '').toUpperCase(),
        country_of_origin: String(doc.country_of_origin || '').toUpperCase(),
        total_value: num(doc.total_value),
        lines: lines.map(function (l) {
          return {
            sku: String(l.sku || ''), description: String(l.description || ''),
            hs_code: normHs(l.hs_code), quantity: num(l.quantity),
            unit: String(l.unit || ''), unit_price: num(l.unit_price),
            line_total: num(l.line_total), gross_weight_kg: num(l.gross_weight_kg)
          };
        })
      };
    });
    return out;
  }

  /* Cross-checker agent capability: field-by-field consistency. */
  function crossCheckDocuments(input) {
    var ex = extractDocuments(input);
    if (!ex.ok) return { ok: false, errors: ex.errors, mismatches: [], checked_fields: 0 };
    var inv = ex.documents.invoice, pack = ex.documents.packing_list;
    var mismatches = [], checked = 0;
    function cmp(field, a, b, severity, hint) {
      checked++;
      if (String(a) !== String(b)) mismatches.push({ field: field, invoice_value: a, packing_list_value: b, severity: severity, fix: hint });
    }
    cmp('invoice_number', inv.invoice_number, pack.invoice_number, 'high', 'Make both documents reference the same invoice number.');
    cmp('currency', inv.currency, pack.currency, 'high', 'Use one currency on both documents.');
    cmp('incoterm', inv.incoterm, pack.incoterm, 'medium', 'Align the Incoterm on both documents.');
    cmp('country_of_origin', inv.country_of_origin, pack.country_of_origin, 'high', 'Align the country of origin on both documents.');
    if (inv.total_value != null && pack.total_value != null) {
      checked++;
      if (money(inv.total_value) !== money(pack.total_value)) {
        mismatches.push({ field: 'total_value', invoice_value: inv.total_value, packing_list_value: pack.total_value, severity: 'high', fix: 'Reconcile the declared total value before filing.' });
      }
    }
    var packBySku = {};
    pack.lines.forEach(function (l) { packBySku[l.sku] = l; });
    inv.lines.forEach(function (l) {
      var p = packBySku[l.sku];
      checked++;
      if (!p) { mismatches.push({ field: 'line_presence', sku: l.sku, invoice_value: 'present', packing_list_value: 'missing', severity: 'high', fix: 'Add ' + l.sku + ' to the packing list or remove it from the invoice.' }); return; }
      cmp('hs_code:' + l.sku, l.hs_code, p.hs_code, 'high', 'Use the same HS code for ' + l.sku + ' on both documents; a wrong HS code can mean wrong duty or a held shipment.');
      cmp('quantity:' + l.sku, l.quantity, p.quantity, 'high', 'Align the shipped quantity of ' + l.sku + ' with the invoiced quantity.');
      cmp('unit:' + l.sku, l.unit, p.unit, 'medium', 'Use the same unit for ' + l.sku + ' on both documents.');
      if (l.unit_price != null && l.quantity != null && l.line_total != null) {
        checked++;
        if (money(l.unit_price * l.quantity) !== money(l.line_total)) {
          mismatches.push({ field: 'line_total:' + l.sku, invoice_value: l.line_total, packing_list_value: money(l.unit_price * l.quantity), severity: 'medium', fix: 'Line total should equal quantity x unit price for ' + l.sku + '.' });
        }
      }
    });
    var invSkus = {};
    inv.lines.forEach(function (l) { invSkus[l.sku] = true; });
    pack.lines.forEach(function (l) {
      checked++;
      if (!invSkus[l.sku]) mismatches.push({ field: 'line_presence', sku: l.sku, invoice_value: 'missing', packing_list_value: 'present', severity: 'high', fix: 'Add ' + l.sku + ' to the invoice or remove it from the packing list.' });
    });
    return { ok: true, mismatches: mismatches, checked_fields: checked, consistent: mismatches.length === 0 };
  }

  var INCOTERMS = ['EXW', 'FCA', 'FAS', 'FOB', 'CFR', 'CIF', 'CPT', 'CIP', 'DAP', 'DPU', 'DDP'];

  /* Compliance agent capability: format/plausibility rules, plain English. */
  function complianceReview(input) {
    var ex = extractDocuments(input);
    var findings = [];
    if (!ex.ok) return { ok: false, errors: ex.errors, findings: findings, verdict: 'cannot_review' };
    ['invoice', 'packing_list'].forEach(function (kind) {
      var doc = ex.documents[kind];
      if (!/^[A-Z]{3}$/.test(doc.currency)) findings.push({ rule: 'currency_format', document: kind, severity: 'medium', message: kind + ' currency should be a 3-letter code such as USD or EUR.' });
      if (INCOTERMS.indexOf(doc.incoterm) === -1) findings.push({ rule: 'incoterm_known', document: kind, severity: 'medium', message: kind + ' Incoterm "' + doc.incoterm + '" is not a recognised Incoterm 2020 term.' });
      if (!/^[A-Z]{2}$/.test(doc.country_of_origin)) findings.push({ rule: 'origin_format', document: kind, severity: 'medium', message: kind + ' country of origin should be a 2-letter code such as IN or DE.' });
      doc.lines.forEach(function (l) {
        if (!/^[0-9]{6}([0-9]{2})?$/.test(l.hs_code)) findings.push({ rule: 'hs_code_format', document: kind, sku: l.sku, severity: 'high', message: 'HS code for ' + l.sku + ' on the ' + kind + ' should be 6 digits (or 8 with national extension); got "' + l.hs_code + '".' });
        if (!(l.quantity > 0)) findings.push({ rule: 'quantity_positive', document: kind, sku: l.sku, severity: 'high', message: 'Quantity for ' + l.sku + ' on the ' + kind + ' must be greater than zero.' });
        if (!l.description) findings.push({ rule: 'description_present', document: kind, sku: l.sku, severity: 'medium', message: 'Add a plain description for ' + l.sku + ' on the ' + kind + '.' });
      });
    });
    var cross = crossCheckDocuments(input);
    var high = findings.concat(cross.mismatches).filter(function (f) { return f.severity === 'high'; }).length;
    return {
      ok: true, findings: findings, mismatches: cross.mismatches,
      checked_fields: cross.checked_fields,
      verdict: high > 0 ? 'fix_before_filing' : (findings.length || cross.mismatches.length ? 'review_warnings' : 'ready_for_broker_review'),
      summary: high > 0
        ? high + ' high-severity issue(s) would likely be questioned at customs. Fix them before filing.'
        : 'No high-severity inconsistency found. A broker should still review before filing; this is a pre-check, not a filing.'
    };
  }

  /* Deterministic execution of the published agent network, in order.
     Used offline (no LLM key) and by the cross-site caller page. */
  function runNetwork(input) {
    var trace = [];
    var extraction = extractDocuments(input);
    trace.push({ agent: 'extractor', action: 'website_extract_documents', ok: extraction.ok, detail: extraction.ok ? 'Normalised invoice + packing list (' + extraction.documents.invoice.lines.length + ' invoice lines).' : extraction.errors.join('; ') });
    var cross = crossCheckDocuments(input);
    trace.push({ agent: 'cross_checker', action: 'website_cross_check_documents', ok: cross.ok, detail: cross.ok ? cross.checked_fields + ' fields compared, ' + cross.mismatches.length + ' mismatch(es).' : (cross.errors || []).join('; ') });
    var compliance = complianceReview(input);
    trace.push({ agent: 'compliance', action: 'website_compliance_review', ok: compliance.ok, detail: compliance.summary || compliance.verdict });
    return { trace: trace, extraction: extraction, cross_check: cross, compliance: compliance, verdict: compliance.verdict };
  }

  /* Three labelled demo scenarios (fictional data, for judges/visitors).
     clean: documents agree. mismatch: SAMPLE (3 mismatches).
     high_risk: currency + origin + missing line + bad HS format + totals. */
  var HIGH_RISK_SAMPLE = {
    invoice: {
      document_type: 'commercial_invoice', invoice_number: 'INV-2027-0117',
      exporter: 'Example Electronics Ltd', buyer: 'Harbour Retail Group LLC',
      currency: 'USD', incoterm: 'CIF', country_of_origin: 'IN',
      lines: [
        { sku: 'LED-DRIVER-40W', description: 'LED driver modules, 40W', hs_code: '850440', quantity: 2000, unit: 'pcs', unit_price: 4.2, line_total: 8400 },
        { sku: 'USB-CABLE-1M', description: 'USB-C charging cables, 1m', hs_code: '854442', quantity: 5000, unit: 'pcs', unit_price: 1.1, line_total: 5500 },
        { sku: 'CASE-ALU-01', description: 'Aluminium equipment cases', hs_code: '761699', quantity: 300, unit: 'pcs', unit_price: 18, line_total: 5400 }
      ],
      total_value: 19300
    },
    packing_list: {
      document_type: 'packing_list', invoice_number: 'INV-2027-0117',
      currency: 'EUR', incoterm: 'FOB', country_of_origin: 'CN',
      lines: [
        { sku: 'LED-DRIVER-40W', description: 'LED driver modules, 40W', hs_code: '85044', quantity: 2000, unit: 'pcs', gross_weight_kg: 420 },
        { sku: 'USB-CABLE-1M', description: 'USB-C charging cables, 1m', hs_code: '854442', quantity: 4500, unit: 'pcs', gross_weight_kg: 310 }
      ],
      total_value: 17100, total_cartons: 210
    }
  };

  var SCENARIOS = [
    { id: 'clean', title: 'Clean shipment', blurb: 'Invoice and packing list agree — the verdict a broker wants to see.', documents: CLEAN_SAMPLE },
    { id: 'mismatch', title: 'Everyday mismatch', blurb: 'A transposed HS code, 20 missing cartons and a total that no longer adds up.', documents: SAMPLE },
    { id: 'high_risk', title: 'High-risk shipment', blurb: 'Wrong currency and origin, a missing product line and a malformed HS code.', documents: HIGH_RISK_SAMPLE }
  ];

  return {
    SAMPLE: SAMPLE, CLEAN_SAMPLE: CLEAN_SAMPLE, HIGH_RISK_SAMPLE: HIGH_RISK_SAMPLE,
    SCENARIOS: SCENARIOS, INCOTERMS: INCOTERMS,
    extractDocuments: extractDocuments, crossCheckDocuments: crossCheckDocuments,
    complianceReview: complianceReview, runNetwork: runNetwork
  };
});
