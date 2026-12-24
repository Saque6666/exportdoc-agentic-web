/* ExportDoc Copilot browser runtime for the Open Agentic Web MVP profile.
   Written for this site: loads agent-manifest.json + the published network
   JSON, validates the graph, runs the front agent in the browser against a
   visitor-chosen OpenAI-compatible router (BYOK: the key stays in this
   browser and is sent only to that router), dispatches agent-to-agent calls
   and website_* site actions, and confirms before irreversible actions.
   Also executes the network deterministically (no key) on structured data. */
(function (root) {
  'use strict';
  var SETTINGS_KEY = 'exportdoc.byok';
  var state = { manifest: null, network: null, agents: {}, history: [], steps: 0 };

  function settings() {
    var d = { base_url: 'https://api.otari.ai/api/v1', model: 'alibaba/qwen3.8-flash', api_key: '',
      default_currency: 'USD', strictness: 'standard' };
    try { Object.assign(d, JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}')); } catch (e) {}
    if (d.strictness !== 'strict' && d.strictness !== 'standard') d.strictness = 'standard';
    if (!/^[A-Z]{3}$/.test(String(d.default_currency || '').toUpperCase())) d.default_currency = 'USD';
    d.default_currency = String(d.default_currency).toUpperCase();
    return d;
  }
  function saveSettings(s) { localStorage.setItem(SETTINGS_KEY, JSON.stringify(s)); }
  function clearSettings() { localStorage.removeItem(SETTINGS_KEY); }

  function validateNetwork(manifest, network) {
    var errors = [];
    if (!manifest || !Array.isArray(manifest.networks) || !manifest.networks.length) errors.push('manifest has no networks');
    var entry = manifest && manifest.networks && manifest.networks[0];
    if (!entry || !entry.name || !entry.front_man || !entry.hocon) errors.push('manifest network needs name, front_man, hocon');
    var tools = (network && network.tools) || [];
    var names = {};
    tools.forEach(function (t) {
      if (!t.name) errors.push('agent without a name');
      if (names[t.name]) errors.push('duplicate agent name: ' + t.name);
      names[t.name] = t;
      if (!t.toolbox && (!t.function || !t.function.description)) errors.push('agent ' + t.name + ' has no function.description');
    });
    if (entry && !names[entry.front_man]) errors.push('front_man ' + entry.front_man + ' is not an agent in the network');
    var actionNames = ((manifest.actions || {}).agentTools || []).map(function (a) { return 'website_' + a; });
    tools.forEach(function (t) {
      (t.tools || []).forEach(function (ref) {
        if (typeof ref !== 'string') { errors.push('unsupported tool reference in ' + t.name); return; }
        if (!names[ref] && actionNames.indexOf(ref) === -1 && !/^https:\/\//.test(ref)) {
          errors.push('agent ' + t.name + ' references unknown tool ' + ref);
        }
      });
    });
    var agents = {};
    tools.forEach(function (t) { if (!t.toolbox) agents[t.name] = t; });
    return { ok: errors.length === 0, errors: errors, agents: agents, entry: entry };
  }

  function load(base) {
    base = base || './';
    return fetch(base + 'agent-manifest.json').then(function (r) {
      if (!r.ok) throw new Error('agent-manifest.json returned ' + r.status);
      return r.json();
    }).then(function (manifest) {
      var entry = manifest.networks[0];
      return fetch(new URL(entry.hocon, new URL(base, location.href)).href).then(function (r) {
        if (!r.ok) throw new Error('network file returned ' + r.status);
        return r.json();
      }).then(function (network) {
        var v = validateNetwork(manifest, network);
        if (!v.ok) throw new Error('Invalid agent network: ' + v.errors.join('; '));
        state.manifest = manifest; state.network = network; state.agents = v.agents; state.entry = entry;
        return { manifest: manifest, network: network, entry: entry };
      });
    });
  }

  function toolDefs(agent) {
    return (agent.tools || []).map(function (ref) {
      if (state.agents[ref]) {
        var a = state.agents[ref];
        return { type: 'function', function: { name: ref, description: a.function.description, parameters: a.function.parameters || { type: 'object', properties: { request: { type: 'string' } }, required: ['request'] } } };
      }
      var action = (root.ExportDocActions || []).filter(function (x) { return 'website_' + x.name === ref; })[0];
      if (action) return { type: 'function', function: { name: ref, description: action.description, parameters: action.parameters } };
      return null;
    }).filter(Boolean);
  }

  function confirmIrreversible(name, args) {
    return new Promise(function (resolve) {
      var dlg = document.getElementById('confirm-dialog');
      if (!dlg || typeof dlg.showModal !== 'function') { resolve(window.confirm('Confirm ' + name + '?\n' + JSON.stringify(args))); return; }
      document.getElementById('confirm-text').textContent =
        'The agent wants to run "' + name + '" with: ' + JSON.stringify(args) +
        '. This is marked irreversible in your workflow. Nothing is filed with customs. Run it?';
      var yes = document.getElementById('confirm-yes'), no = document.getElementById('confirm-no');
      function done(v) { yes.onclick = no.onclick = dlg.oncancel = null; try { dlg.close(); } catch (e) {} resolve(v); }
      yes.onclick = function () { done(true); };
      no.onclick = function () { done(false); };
      dlg.oncancel = function () { done(false); }; // Escape = No
      dlg.showModal();
    });
  }

  function dispatch(name, args, onTrace) {
    if (state.agents[name]) {
      onTrace('agent → ' + name);
      var prompt = (args && args.request) || JSON.stringify(args || {});
      return runAgent(state.agents[name], prompt, onTrace, args);
    }
    var action = (root.ExportDocActions || []).filter(function (x) { return 'website_' + x.name === name; })[0];
    if (!action) return Promise.resolve({ error: 'unknown tool ' + name });
    if (action.effect === 'irreversible') {
      return confirmIrreversible(name, args).then(function (ok) {
        onTrace(name + (ok ? ' confirmed by visitor' : ' refused by visitor'));
        if (!ok) return { refused: true, note: 'The visitor declined. Do not retry this action.' };
        return action.handler(args || {});
      });
    }
    onTrace(name + ' (read)');
    return Promise.resolve(action.handler(args || {}));
  }

  function modelCall(messages, tools) {
    var s = settings();
    if (!s.api_key) return Promise.reject(new Error('No LLM key saved. Add your own key in AI model settings (it stays in this browser and goes only to your chosen router), or use the no-key sample check.'));
    return fetch(s.base_url.replace(/\/$/, '') + '/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + s.api_key },
      body: JSON.stringify({ model: s.model, messages: messages, tools: tools.length ? tools : undefined, tool_choice: tools.length ? 'auto' : undefined })
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (body) {
        if (!r.ok) throw new Error('Router returned ' + r.status + ': ' + JSON.stringify(body).slice(0, 300));
        return body;
      });
    });
  }

  function runAgent(agent, userText, onTrace, structuredArgs) {
    var maxSteps = (state.network && state.network.max_steps) || 12;
    var messages = [
      { role: 'system', content: agent.instructions },
      { role: 'user', content: structuredArgs && (structuredArgs.invoice || structuredArgs.packing_list)
          ? userText + '\nDocuments (structured): ' + JSON.stringify(structuredArgs) : userText }
    ];
    var tools = toolDefs(agent);
    function step(n) {
      if (n >= maxSteps) return Promise.resolve('Stopped: agent step limit (' + maxSteps + ') reached.');
      return modelCall(messages, tools).then(function (body) {
        var msg = body.choices && body.choices[0] && body.choices[0].message;
        if (!msg) throw new Error('Router reply had no message.');
        var calls = msg.tool_calls || [];
        if (!calls.length) return msg.content || '';
        messages.push(msg);
        var chain = Promise.resolve();
        calls.forEach(function (call) {
          chain = chain.then(function () {
            var args = {};
            try { args = JSON.parse(call.function.arguments || '{}'); } catch (e) {}
            return dispatch(call.function.name, args, onTrace).then(function (result) {
              messages.push({ role: 'tool', tool_call_id: call.id, content: typeof result === 'string' ? result : JSON.stringify(result) });
            });
          });
        });
        return chain.then(function () { return step(n + 1); });
      });
    }
    return step(0);
  }

  function chat(userText, onTrace) {
    onTrace = onTrace || function () {};
    var ready = state.network ? Promise.resolve() : load('./');
    return ready.then(function () {
      var front = state.agents[state.entry.front_man];
      return runAgent(front, userText, onTrace, null);
    });
  }

  root.ExportDocRuntime = {
    load: load, chat: chat, settings: settings, saveSettings: saveSettings,
    clearSettings: clearSettings, validateNetwork: validateNetwork,
    runDeterministic: function (docs) { return root.ExportDocCore.runNetwork(docs || root.ExportDocCore.SAMPLE); },
    state: state
  };
})(typeof self !== 'undefined' ? self : this);
