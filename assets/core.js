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
        exporter: String(doc.exporter || ''), buyer: String(doc.buyer || ''),
        date: String(doc.date || ''),
        _evidence: doc._evidence || {},
        _line_evidence: doc._line_evidence || {},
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
    function ev(doc, field) { return (doc._evidence && doc._evidence[field]) || ''; }
    function cmp(field, a, b, severity, hint) {
      checked++;
      if (String(a) !== String(b)) mismatches.push({ field: field, invoice_value: a, packing_list_value: b, severity: severity, fix: hint,
        invoice_evidence: ev(inv, field), packing_list_evidence: ev(pack, field) });
    }
    cmp('invoice_number', inv.invoice_number, pack.invoice_number, 'high', 'Make both documents reference the same invoice number.');
    cmp('currency', inv.currency, pack.currency, 'high', 'Use one currency on both documents.');
    cmp('incoterm', inv.incoterm, pack.incoterm, 'medium', 'Align the Incoterm on both documents.');
    cmp('country_of_origin', inv.country_of_origin, pack.country_of_origin, 'high', 'Align the country of origin on both documents.');
    if (inv.total_value != null && pack.total_value != null) {
      checked++;
      if (money(inv.total_value) !== money(pack.total_value)) {
        mismatches.push({ field: 'total_value', invoice_value: inv.total_value, packing_list_value: pack.total_value, severity: 'high', fix: 'Reconcile the declared total value before filing.',
          invoice_evidence: ev(inv, 'total_value'), packing_list_evidence: ev(pack, 'total_value') });
      }
    }
    var packBySku = {};
    pack.lines.forEach(function (l) { packBySku[l.sku] = l; });
    inv.lines.forEach(function (l) {
      var p = packBySku[l.sku];
      checked++;
      if (!p) { mismatches.push({ field: 'line_presence', sku: l.sku, invoice_value: 'present', packing_list_value: 'missing', severity: 'high', fix: 'Add ' + l.sku + ' to the packing list or remove it from the invoice.', invoice_evidence: (inv._line_evidence && inv._line_evidence[l.sku]) || '', packing_list_evidence: '' }); return; }
      cmp('hs_code:' + l.sku, l.hs_code, p.hs_code, 'high', 'Use the same HS code for ' + l.sku + ' on both documents; a wrong HS code can mean wrong duty or a held shipment.');
      cmp('quantity:' + l.sku, l.quantity, p.quantity, 'high', 'Align the shipped quantity of ' + l.sku + ' with the invoiced quantity.');
      cmp('unit:' + l.sku, l.unit, p.unit, 'medium', 'Use the same unit for ' + l.sku + ' on both documents.');
      /* Attach the parsed source line for each line-level mismatch. */
      mismatches.forEach(function (mm) {
        if (mm.field === 'hs_code:' + l.sku || mm.field === 'quantity:' + l.sku || mm.field === 'unit:' + l.sku) {
          mm.invoice_evidence = (inv._line_evidence && inv._line_evidence[l.sku]) || mm.invoice_evidence || '';
          mm.packing_list_evidence = (pack._line_evidence && pack._line_evidence[l.sku]) || mm.packing_list_evidence || '';
        }
      });
      if (l.unit_price != null && l.quantity != null && l.line_total != null) {
        checked++;
        if (money(l.unit_price * l.quantity) !== money(l.line_total)) {
          mismatches.push({ field: 'line_total:' + l.sku, invoice_value: l.line_total, packing_list_value: money(l.unit_price * l.quantity), severity: 'medium', fix: 'Line total should equal quantity x unit price for ' + l.sku + '.',
            invoice_evidence: (inv._line_evidence && inv._line_evidence[l.sku]) || '', packing_list_evidence: (pack._line_evidence && pack._line_evidence[l.sku]) || '' });
        }
      }
    });
    var invSkus = {};
    inv.lines.forEach(function (l) { invSkus[l.sku] = true; });
    pack.lines.forEach(function (l) {
      checked++;
      if (!invSkus[l.sku]) mismatches.push({ field: 'line_presence', sku: l.sku, invoice_value: 'missing', packing_list_value: 'present', severity: 'high', fix: 'Add ' + l.sku + ' to the invoice or remove it from the packing list.', invoice_evidence: '', packing_list_evidence: (pack._line_evidence && pack._line_evidence[l.sku]) || '' });
    });
    return { ok: true, mismatches: mismatches, checked_fields: checked, consistent: mismatches.length === 0 };
  }

  var INCOTERMS = ['EXW', 'FCA', 'FAS', 'FOB', 'CFR', 'CIF', 'CPT', 'CIP', 'DAP', 'DPU', 'DDP'];

  /* Compliance agent capability: format/plausibility rules, plain English.
     opts.strict adds missing-field rules a broker would still want checked.
     Every finding carries the quoted source line (evidence) when the
     documents were parsed from text, so the verdict is auditable. */
  function complianceReview(input, opts) {
    opts = opts || {};
    var ex = extractDocuments(input);
    var findings = [];
    if (!ex.ok) return { ok: false, errors: ex.errors, findings: findings, verdict: 'cannot_review' };
    function fev(doc, field) { return (doc._evidence && doc._evidence[field]) || ''; }
    ['invoice', 'packing_list'].forEach(function (kind) {
      var doc = ex.documents[kind];
      if (!/^[A-Z]{3}$/.test(doc.currency)) findings.push({ rule: 'currency_format', document: kind, severity: 'medium', message: kind + ' currency should be a 3-letter code such as USD or EUR.', evidence: fev(doc, 'currency') });
      if (INCOTERMS.indexOf(doc.incoterm) === -1) findings.push({ rule: 'incoterm_known', document: kind, severity: 'medium', message: kind + ' Incoterm "' + doc.incoterm + '" is not a recognised Incoterm 2020 term.', evidence: fev(doc, 'incoterm') });
      if (!/^[A-Z]{2}$/.test(doc.country_of_origin)) findings.push({ rule: 'origin_format', document: kind, severity: 'medium', message: kind + ' country of origin should be a 2-letter code such as IN or DE.', evidence: fev(doc, 'country_of_origin') });
      if (!doc.invoice_number) findings.push({ rule: 'invoice_number_present', document: kind, severity: opts.strict ? 'high' : 'medium', message: kind + ' has no invoice number; both documents must reference the same one.', evidence: '' });
      if (doc.total_value == null) findings.push({ rule: 'total_value_present', document: kind, severity: 'medium', message: kind + ' states no total value.', evidence: '' });
      if (opts.strict && kind === 'invoice' && !doc.exporter) findings.push({ rule: 'exporter_present', document: kind, severity: 'medium', message: 'Invoice names no exporter/seller.', evidence: '' });
      if (opts.strict && kind === 'invoice' && !doc.buyer) findings.push({ rule: 'buyer_present', document: kind, severity: 'medium', message: 'Invoice names no buyer/consignee.', evidence: '' });
      if (opts.strict && kind === 'invoice' && !doc.date) findings.push({ rule: 'date_present', document: kind, severity: 'medium', message: 'Invoice states no date.', evidence: '' });
      /* Declared total must equal the sum of line totals. */
      var lineSum = 0, allTotals = doc.lines.length > 0;
      doc.lines.forEach(function (l) { if (l.line_total != null) lineSum += l.line_total; else allTotals = false; });
      if (doc.total_value != null && allTotals && money(lineSum) !== money(doc.total_value)) {
        findings.push({ rule: 'total_arithmetic', document: kind, severity: 'high',
          message: kind + ' total value (' + doc.total_value + ') does not equal the sum of its line totals (' + money(lineSum) + ').',
          evidence: fev(doc, 'total_value') });
      }
      doc.lines.forEach(function (l) {
        var lev = (doc._line_evidence && doc._line_evidence[l.sku]) || '';
        if (!/^[0-9]{6}([0-9]{2})?$/.test(l.hs_code)) findings.push({ rule: 'hs_code_format', document: kind, sku: l.sku, severity: 'high', message: 'HS code for ' + l.sku + ' on the ' + kind + ' should be 6 digits (or 8 with national extension); got "' + l.hs_code + '".', evidence: lev });
        if (!(l.quantity > 0)) findings.push({ rule: 'quantity_positive', document: kind, sku: l.sku, severity: 'high', message: 'Quantity for ' + l.sku + ' on the ' + kind + ' must be greater than zero.', evidence: lev });
        if (!l.description) findings.push({ rule: 'description_present', document: kind, sku: l.sku, severity: 'medium', message: 'Add a plain description for ' + l.sku + ' on the ' + kind + '.', evidence: lev });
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

  /* ------------------------------------------------------------------
     Text/CSV/JSON document parsing (Extractor, real input path).
     Accepts .txt/.csv/.json/.md text and pasted text. PDF/DOCX are NOT
     parsed: there is no OCR or binary document reader in this build, and
     parseUploaded() says so plainly instead of faking it.
     Every extracted field carries the source line it came from as quoted
     evidence, so findings can show their evidence. Returns
     { ok, doc, evidence, notes, unparsed_lines }. */
  var COUNTRY_NAMES = {
    india: 'IN', china: 'CN', germany: 'DE', 'united states': 'US', usa: 'US',
    vietnam: 'VN', bangladesh: 'BD', 'sri lanka': 'LK', pakistan: 'PK',
    thailand: 'TH', indonesia: 'ID', malaysia: 'MY', singapore: 'SG',
    japan: 'JP', 'south korea': 'KR', korea: 'KR', turkey: 'TR', brazil: 'BR',
    mexico: 'MX', canada: 'CA', 'united kingdom': 'GB', uk: 'GB', france: 'FR',
    italy: 'IT', netherlands: 'NL', spain: 'ES', poland: 'PL', kenya: 'KE',
    nigeria: 'NG', egypt: 'EG', 'united arab emirates': 'AE', uae: 'AE',
    australia: 'AU', 'new zealand': 'NZ', nepal: 'NP', cambodia: 'KH'
  };

  function toNum(s) { if (s == null) return null; var n = Number(String(s).replace(/,/g, '')); return Number.isFinite(n) ? n : null; }

  function parseTextDocument(text, kind, opts) {
    opts = opts || {};
    var evidence = {}, notes = [], unparsed = [];
    var doc = { document_type: kind, invoice_number: '', exporter: '', buyer: '', date: '',
      currency: '', incoterm: '', country_of_origin: '', total_value: null, lines: [] };
    function set(field, value, quote) {
      if (value == null || value === '') return;
      if (doc[field] === '' || doc[field] == null) { doc[field] = value; evidence[field] = quote; }
    }
    var raw = String(text == null ? '' : text);
    var trimmed = raw.trim();
    if (!trimmed) return { ok: false, error: 'Empty document text.', doc: doc, evidence: evidence, notes: notes, unparsed_lines: [] };

    /* JSON input: structured data, normalised through the same path. */
    if (trimmed.charAt(0) === '{') {
      var parsed;
      try { parsed = JSON.parse(trimmed); } catch (e) { return { ok: false, error: 'Invalid JSON: ' + e.message, doc: doc, evidence: evidence, notes: notes, unparsed_lines: [] }; }
      var src = parsed;
      if (parsed.invoice || parsed.packing_list) src = parsed[kind] || {};
      if (!src || typeof src !== 'object') return { ok: false, error: 'JSON has no "' + kind + '" document.', doc: doc, evidence: evidence, notes: notes, unparsed_lines: [] };
      var ex = extractDocuments({ invoice: kind === 'invoice' ? src : { lines: [] }, packing_list: kind === 'packing_list' ? src : { lines: [] } });
      var norm = ex.documents[kind];
      ['invoice_number', 'exporter', 'buyer', 'date', 'currency', 'incoterm', 'country_of_origin', 'total_value'].forEach(function (f) {
        if (norm[f] != null && norm[f] !== '') { doc[f] = norm[f]; evidence[f] = 'JSON field "' + f + '": ' + JSON.stringify(norm[f]); }
      });
      doc.lines = norm.lines.map(function (l) {
        return { sku: l.sku, description: l.description, hs_code: l.hs_code, quantity: l.quantity,
          unit: l.unit, unit_price: l.unit_price, line_total: l.line_total, gross_weight_kg: l.gross_weight_kg,
          _evidence: 'JSON line for SKU ' + (l.sku || '(no SKU)') };
      });
      if (!doc.lines.length) return { ok: false, error: 'JSON document has no lines.', doc: doc, evidence: evidence, notes: notes, unparsed_lines: [] };
      doc._evidence = evidence;
      return { ok: true, doc: doc, evidence: evidence, notes: notes, unparsed_lines: [] };
    }

    var lines = raw.split(/\r?\n/).map(function (l) { return l.trim(); }).filter(function (l) { return l.length > 0; });

    /* CSV input: header row + data rows. */
    var headerIdx = -1, headerCols = [];
    lines.forEach(function (l, i) {
      if (headerIdx !== -1) return;
      var cols = l.split(',').map(function (c) { return c.trim().toLowerCase(); });
      var known = cols.filter(function (c) { return ['sku', 'item', 'code', 'description', 'desc', 'hs', 'hs_code', 'hs code', 'quantity', 'qty', 'unit', 'price', 'unit_price', 'unit price', 'total', 'line_total', 'line total', 'weight', 'gross_weight_kg', 'gross weight'].indexOf(c) !== -1; }).length;
      if (cols.length >= 3 && known >= 3) { headerIdx = i; headerCols = cols; }
    });
    function colIndex(names) { for (var i = 0; i < names.length; i++) { var j = headerCols.indexOf(names[i]); if (j !== -1) return j; } return -1; }
    if (headerIdx !== -1) {
      var ci = { sku: colIndex(['sku', 'item', 'code']), desc: colIndex(['description', 'desc']), hs: colIndex(['hs', 'hs_code', 'hs code']),
        qty: colIndex(['quantity', 'qty']), unit: colIndex(['unit']), price: colIndex(['price', 'unit_price', 'unit price']),
        total: colIndex(['total', 'line_total', 'line total']), weight: colIndex(['weight', 'gross_weight_kg', 'gross weight']) };
      lines.forEach(function (l, i) {
        if (i === headerIdx) return;
        var cells = l.split(',').map(function (c) { return c.trim(); });
        if (cells.length < 3) return;
        var line = { sku: ci.sku !== -1 ? cells[ci.sku] || '' : '', description: ci.desc !== -1 ? cells[ci.desc] || '' : '',
          hs_code: ci.hs !== -1 ? normHs(cells[ci.hs]) : '', quantity: ci.qty !== -1 ? toNum(cells[ci.qty]) : null,
          unit: ci.unit !== -1 ? cells[ci.unit] || '' : '', unit_price: ci.price !== -1 ? toNum(cells[ci.price]) : null,
          line_total: ci.total !== -1 ? toNum(cells[ci.total]) : null,
          gross_weight_kg: ci.weight !== -1 ? toNum(cells[ci.weight]) : null, _evidence: l };
        if (line.quantity != null && line.unit_price != null && line.line_total == null) line.line_total = money(line.quantity * line.unit_price);
        if (line.sku || line.description || line.hs_code) doc.lines.push(line);
      });
    }

    /* Labelled header fields + loose item lines, for plain text / markdown. */
    var itemRe = /^(?:([A-Za-z0-9][A-Za-z0-9\-_]*)\s+)?(.+?)\s+(?:HS\s*:?\s*)?(\d{4,10})\s*[-–—,:]?\s*(\d+(?:\.\d+)?)\s+([A-Za-z]+)\s*(?:@\s*\$?\s*([\d,]+(?:\.\d+)?))?\s*(?:=\s*\$?\s*([\d,]+(?:\.\d+)?))?\s*$/;
    lines.forEach(function (l, i) {
      if (headerIdx !== -1 && i === headerIdx) return;
      var m;
      if ((m = l.match(/^invoice\s*(?:no\.?|number|#)\s*:?\s*([A-Za-z0-9][A-Za-z0-9\-\/]*)/i))) { set('invoice_number', m[1], l); return; }
      if ((m = l.match(/^(?:exporter|seller|shipper)\s*:?\s*(.+)$/i))) { set('exporter', m[1], l); return; }
      if ((m = l.match(/^(?:buyer|consignee|importer)\s*:?\s*(.+)$/i))) { set('buyer', m[1], l); return; }
      if ((m = l.match(/^(?:date|invoice date)\s*:?\s*(\d{4}-\d{2}-\d{2}|\d{2}\/\d{2}\/\d{4}|\d{2}-[A-Za-z]{3}-\d{4})/i))) { set('date', m[1], l); return; }
      if ((m = l.match(/^currency\s*:?\s*([A-Za-z]{3})\b/i))) { set('currency', m[1].toUpperCase(), l); return; }
      if ((m = l.match(/\b(EXW|FCA|FAS|FOB|CFR|CIF|CPT|CIP|DAP|DPU|DDP)\b/))) { set('incoterm', m[1].toUpperCase(), l); if (/^incoterm\s*:?/i.test(l)) return; }
      if ((m = l.match(/^(?:country of origin|origin)\s*:?\s*(.+)$/i))) {
        var o = m[1].trim();
        if (/^[A-Za-z]{2}$/.test(o)) set('country_of_origin', o.toUpperCase(), l);
        else if (COUNTRY_NAMES[o.toLowerCase()]) set('country_of_origin', COUNTRY_NAMES[o.toLowerCase()], l + ' (country name mapped to ISO code)');
        return;
      }
      if ((m = l.match(/^(?:grand\s+)?total\s*(?:value)?\s*:?\s*(?:([A-Za-z]{3})\s+)?\$?\s*([\d,]+(?:\.\d+)?)\s*$/i))) {
        if (m[1]) set('currency', m[1].toUpperCase(), l);
        set('total_value', toNum(m[2]), l);
        return;
      }
      if ((m = l.match(/^total\s+value\s*:?\s*(?:([A-Za-z]{3})\s+)?\$?\s*([\d,]+(?:\.\d+)?)/i))) {
        if (m[1]) set('currency', m[1].toUpperCase(), l);
        set('total_value', toNum(m[2]), l);
        return;
      }
      /* Pipe-separated item line: SKU | description | HS | qty | unit | price | total */
      if (l.indexOf('|') !== -1) {
        var parts = l.split('|').map(function (c) { return c.trim(); });
        if (parts.length >= 4 && /\d{4,10}/.test(parts[2] || '')) {
          var pl = { sku: parts[0] || '', description: parts[1] || '', hs_code: normHs(parts[2]),
            quantity: toNum(parts[3]), unit: parts[4] || '', unit_price: parts.length > 5 ? toNum(parts[5]) : null,
            line_total: parts.length > 6 ? toNum(parts[6]) : null, _evidence: l };
          if (pl.quantity != null && pl.unit_price != null && pl.line_total == null) pl.line_total = money(pl.quantity * pl.unit_price);
          doc.lines.push(pl);
          return;
        }
      }
      if ((m = l.match(itemRe))) {
        var il = { sku: m[1] || '', description: m[2].trim(), hs_code: normHs(m[3]),
          quantity: toNum(m[4]), unit: m[5] || '', unit_price: toNum(m[6]), line_total: toNum(m[7]), _evidence: l };
        if (il.quantity != null && il.unit_price != null && il.line_total == null) il.line_total = money(il.quantity * il.unit_price);
        doc.lines.push(il);
        return;
      }
      if (!/^(commercial invoice|packing list|invoice|packing|---)/i.test(l)) unparsed.push(l);
    });

    if (!doc.currency && opts.defaultCurrency) { doc.currency = String(opts.defaultCurrency).toUpperCase(); notes.push('Currency not found in the document; using your default currency (' + doc.currency + ') from settings.'); }
    if (!doc.currency) {
      var amt = raw.match(/\$\s*[\d,]+/);
      if (amt) { doc.currency = 'USD'; notes.push('Currency not stated; inferred USD from the "$" symbol in amounts. Check it before filing.'); }
    }
    if (!doc.lines.length) return { ok: false, error: 'No item lines could be parsed. Use the supported formats: labelled fields plus CSV, pipe-separated or "SKU description HS qty unit @ price = total" item lines.', doc: doc, evidence: evidence, notes: notes, unparsed_lines: unparsed };
    if (doc.total_value == null) {
      var sum = 0, all = true;
      doc.lines.forEach(function (l) { if (l.line_total != null) sum += l.line_total; else all = false; });
      if (all && sum > 0) { doc.total_value = money(sum); notes.push('Total value not stated; summed from line totals (' + doc.total_value + ').'); }
    }
    doc._evidence = evidence;
    doc._line_evidence = {};
    doc.lines.forEach(function (l) { if (l.sku) doc._line_evidence[l.sku] = l._evidence || ''; });
    return { ok: true, doc: doc, evidence: evidence, notes: notes, unparsed_lines: unparsed };
  }

  /* Upload entry point: dispatches on file extension. .pdf/.docx are
     refused honestly — no OCR or binary reader is vendored in this build. */
  function parseUploaded(fileName, text, kind, opts) {
    var name = String(fileName || 'pasted-text.txt');
    var ext = name.split('.').pop().toLowerCase();
    if (ext === 'pdf' || ext === 'docx' || ext === 'doc' || ext === 'png' || ext === 'jpg' || ext === 'jpeg') {
      return { ok: false, error: 'This build cannot read .' + ext + ' files: there is no OCR or PDF/DOCX reader. Paste the document text, or upload it as .txt, .md, .csv or .json instead. Nothing was invented from the file.' };
    }
    if (ext !== 'txt' && ext !== 'md' && ext !== 'csv' && ext !== 'json') {
      return { ok: false, error: 'Unsupported file type .' + ext + '. Upload .txt, .md, .csv or .json, or paste the text.' };
    }
    return parseTextDocument(text, kind, opts);
  }

  /* Deterministic execution of the published agent network, in order.
     Used offline (no LLM key) and by the cross-site caller page. */
  function runNetwork(input, opts) {
    opts = opts || {};
    var trace = [];
    var extraction = extractDocuments(input);
    trace.push({ agent: 'extractor', action: 'website_extract_documents', ok: extraction.ok, detail: extraction.ok ? 'Normalised invoice + packing list (' + extraction.documents.invoice.lines.length + ' invoice lines).' : extraction.errors.join('; ') });
    var cross = crossCheckDocuments(input);
    trace.push({ agent: 'cross_checker', action: 'website_cross_check_documents', ok: cross.ok, detail: cross.ok ? cross.checked_fields + ' fields compared, ' + cross.mismatches.length + ' mismatch(es).' : (cross.errors || []).join('; ') });
    var compliance = complianceReview(input, opts);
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
    complianceReview: complianceReview, runNetwork: runNetwork,
    parseTextDocument: parseTextDocument, parseUploaded: parseUploaded
  };
});
