/* ExportDoc Copilot report export: a check run rendered as downloadable
   JSON and as a standalone printable HTML report (print it to PDF from the
   browser). Everything is built from the run result — no invented data.
   Works in the browser (window.ExportDocReport) and in Node. */
(function (root, factory) {
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.ExportDocReport = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }
  function verdictLabel(v) { return String(v || '').replace(/_/g, ' '); }

  function buildReportJSON(run, meta) {
    meta = meta || {};
    return {
      tool: 'ExportDoc Copilot — open agentic website',
      generated_at: new Date().toISOString(),
      source: meta.source || 'upload',
      title: meta.title || '',
      verdict: run.verdict,
      summary: run.compliance ? run.compliance.summary : '',
      checked_fields: run.cross_check ? run.cross_check.checked_fields : 0,
      trace: run.trace || [],
      mismatches: run.cross_check ? run.cross_check.mismatches : [],
      compliance_findings: run.compliance ? run.compliance.findings : [],
      documents: run.extraction ? run.extraction.documents : {},
      disclaimer: 'Shadow pre-check only. This report never files with customs and is not legal or customs advice; a broker should review before filing.'
    };
  }

  function buildReportHTML(run, meta) {
    meta = meta || {};
    var r = buildReportJSON(run, meta);
    function mismatchRows() {
      if (!r.mismatches.length) return '<p><strong>No mismatches — the documents agree.</strong></p>';
      return '<table><tr><th>Field</th><th>Invoice value</th><th>Packing-list value</th><th>Severity</th><th>Fix</th><th>Evidence (source text)</th></tr>' +
        r.mismatches.map(function (m) {
          return '<tr><td>' + esc(m.field) + '</td><td>' + esc(m.invoice_value) + '</td><td>' + esc(m.packing_list_value) +
            '</td><td>' + esc(m.severity) + '</td><td>' + esc(m.fix) + '</td><td>' +
            esc([m.invoice_evidence, m.packing_list_evidence].filter(Boolean).join(' | ') || '—') + '</td></tr>';
        }).join('') + '</table>';
    }
    function findingRows() {
      if (!r.compliance_findings.length) return '<p>No compliance findings.</p>';
      return '<table><tr><th>Rule</th><th>Document</th><th>Severity</th><th>Finding</th><th>Evidence (source text)</th></tr>' +
        r.compliance_findings.map(function (f) {
          return '<tr><td>' + esc(f.rule) + '</td><td>' + esc(f.document) + '</td><td>' + esc(f.severity) +
            '</td><td>' + esc(f.message) + '</td><td>' + esc(f.evidence || '—') + '</td></tr>';
        }).join('') + '</table>';
    }
    return '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>ExportDoc Copilot — check report' +
      (r.title ? ' — ' + esc(r.title) : '') + '</title><style>' +
      'body{font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;max-width:900px;margin:32px auto;padding:0 20px;color:#111}' +
      'h1{font-size:22px}h2{font-size:17px;margin-top:28px}table{border-collapse:collapse;width:100%;font-size:13px}' +
      'th,td{border:1px solid #bbb;padding:6px 8px;text-align:left;vertical-align:top}' +
      'th{background:#eee}.verdict{font-size:18px;font-weight:700}.meta{color:#444;font-size:13px}' +
      '@media print{body{margin:0}}</style></head><body>' +
      '<h1>ExportDoc Copilot — document check report</h1>' +
      '<p class="meta">Generated ' + esc(r.generated_at) + ' · Source: ' + esc(r.source) +
      (r.title ? ' · ' + esc(r.title) : '') + '</p>' +
      '<p class="verdict">Verdict: ' + esc(verdictLabel(r.verdict)) + '</p>' +
      '<p>' + esc(r.summary) + '</p>' +
      '<p>' + r.checked_fields + ' fields compared · ' + r.mismatches.length + ' mismatch(es) · ' +
      r.compliance_findings.length + ' compliance finding(s).</p>' +
      '<h2>Agent trace</h2><ol>' + r.trace.map(function (t) {
        return '<li><strong>' + esc(t.agent) + '</strong> (' + esc(t.action) + '): ' + esc(t.detail) + '</li>';
      }).join('') + '</ol>' +
      '<h2>Mismatches (invoice vs packing list)</h2>' + mismatchRows() +
      '<h2>Compliance findings</h2>' + findingRows() +
      '<p class="meta">' + esc(r.disclaimer) + ' Founded by Mohammed Saque N.</p>' +
      '</body></html>';
  }

  /* Browser-only: trigger a file download. */
  function download(filename, content, mime) {
    var blob = new Blob([content], { type: mime || 'application/octet-stream' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click();
    setTimeout(function () { document.body.removeChild(a); URL.revokeObjectURL(url); }, 500);
  }

  return { buildReportJSON: buildReportJSON, buildReportHTML: buildReportHTML, download: download, esc: esc };
});
