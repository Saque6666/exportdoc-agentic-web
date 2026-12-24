/* ExportDoc Copilot history: check runs saved in the visitor's browser
   (localStorage), so a past verdict can be re-opened, exported or deleted.
   Storage is injected (localStorage in the browser, a plain object in
   tests/Node) so the logic is testable without a DOM. No server, no sync. */
(function (root, factory) {
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.ExportDocHistory = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var KEY = 'exportdoc.history.v1';
  var MAX_ENTRIES = 50;

  function read(store) {
    try {
      var raw = store.getItem(KEY);
      if (!raw) return [];
      var arr = JSON.parse(raw);
      return Array.isArray(arr) ? arr : [];
    } catch (e) { return []; }
  }
  function write(store, arr) {
    try { store.setItem(KEY, JSON.stringify(arr.slice(0, MAX_ENTRIES))); return true; }
    catch (e) { return false; }
  }
  function makeEntry(run, meta) {
    meta = meta || {};
    var now = new Date();
    return {
      id: 'run-' + now.getTime().toString(36) + '-' + Math.floor(Math.random() * 1e6).toString(36),
      saved_at: now.toISOString(),
      title: meta.title || '',
      invoice_number: (run.extraction && run.extraction.documents && run.extraction.documents.invoice.invoice_number) || '',
      verdict: run.verdict,
      mismatches: run.cross_check ? run.cross_check.mismatches.length : 0,
      high_severity: (run.cross_check ? run.cross_check.mismatches : []).filter(function (m) { return m.severity === 'high'; }).length +
        (run.compliance ? run.compliance.findings : []).filter(function (f) { return f.severity === 'high'; }).length,
      checked_fields: run.cross_check ? run.cross_check.checked_fields : 0,
      source: meta.source || 'upload',
      documents: meta.documents || null,
      result: run
    };
  }
  function saveRun(store, run, meta) {
    var arr = read(store);
    var entry = makeEntry(run, meta);
    arr.unshift(entry);
    write(store, arr);
    return entry;
  }
  function list(store) { return read(store); }
  function get(store, id) {
    var arr = read(store);
    for (var i = 0; i < arr.length; i++) if (arr[i].id === id) return arr[i];
    return null;
  }
  function remove(store, id) { return write(store, read(store).filter(function (e) { return e.id !== id; })); }
  function clear(store) {
    try { store.removeItem(KEY); return true; } catch (e) { return false; }
  }
  return { KEY: KEY, MAX_ENTRIES: MAX_ENTRIES, makeEntry: makeEntry, saveRun: saveRun, list: list, get: get, remove: remove, clear: clear };
});
