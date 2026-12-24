/* Site actions registered with the browser runtime. The runtime offers these
   to the model as website_<name> tools. Effect marks are owned by the site,
   never by the model: reads run at once, the irreversible action waits for
   the visitor to confirm in a dialog. */
(function (root) {
  'use strict';
  var core = root.ExportDocCore;
  var docProps = {
    invoice: { type: 'object', description: 'Commercial invoice as structured data (lines, currency, incoterm, country_of_origin, total_value, invoice_number).' },
    packing_list: { type: 'object', description: 'Packing list as structured data (lines, currency, incoterm, country_of_origin, total_value, invoice_number).' }
  };
  function docs(args) {
    args = args || {};
    if (!args.invoice || !args.packing_list) return core.SAMPLE; // sample documents when none supplied
    return { invoice: args.invoice, packing_list: args.packing_list };
  }
  root.ExportDocActions = [
    {
      name: 'extract_documents', effect: 'read',
      description: 'READ: validate and normalise structured invoice + packing-list data. Uses the built-in sample documents when none are supplied.',
      parameters: { type: 'object', properties: docProps },
      handler: function (args) { return core.extractDocuments(docs(args)); }
    },
    {
      name: 'cross_check_documents', effect: 'read',
      description: 'READ: compare invoice vs packing list field by field (HS code, quantity, unit, totals, currency, Incoterm, origin) and return every mismatch. Uses the built-in sample documents when none are supplied.',
      parameters: { type: 'object', properties: docProps },
      handler: function (args) { return core.crossCheckDocuments(docs(args)); }
    },
    {
      name: 'compliance_review', effect: 'read',
      description: 'READ: format/plausibility compliance review with a fix-before-filing or ready-for-broker-review verdict. Uses the built-in sample documents when none are supplied.',
      parameters: { type: 'object', properties: docProps },
      handler: function (args) { return core.complianceReview(docs(args)); }
    },
    {
      name: 'mark_ready_for_filing', effect: 'irreversible',
      description: 'IRREVERSIBLE: mark this shipment ready for filing in the visitor workflow. The runtime asks the visitor to confirm before this runs. It does not file anything with customs.',
      parameters: { type: 'object', properties: { invoice_number: { type: 'string', description: 'Invoice number being marked ready.' }, verdict: { type: 'string', description: 'Verdict being accepted.' } } },
      handler: function (args) {
        try { localStorage.setItem('exportdoc.ready', JSON.stringify({ at: new Date().toISOString(), args: args || {} })); } catch (e) {}
        return { marked_ready: true, invoice_number: (args && args.invoice_number) || core.SAMPLE.invoice.invoice_number, note: 'Marked ready in this browser only. Nothing was filed with customs.' };
      }
    }
  ];
})(typeof self !== 'undefined' ? self : this);
