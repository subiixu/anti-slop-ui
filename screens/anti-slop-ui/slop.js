// Anti Slop UI: the list of AI-looking UI Nayo found, each as before and after, the user's answer to
// each one (agree, keep, comment), and the brief that sends those answers to Nayo. Also shows the rules.
//
// Reads from the plugin's folder in the project (.araniko/plugins/anti-slop-ui/):
//   findings.json   written by the find-slop skill, updated by fix-slop (format in find-slop's SKILL.md)
//   ui-rules.md     written when the plugin is turned on
// Keeps in storage:
//   "decisions"     {<finding id>: {c: "fix" | "keep" | null, note: "<comment>", sent: "<ISO>" | null}}
//
// The frame's rules forbid inline styles and frames, so a preview is rebuilt node by node:
// only known tags from Nayo's HTML, and each style set through the element's style object.
(function () {
  "use strict";
  var A = window.araniko;
  var ICONS = window.ASU_ICONS || {};
  function $(s) { return document.querySelector(s); }
  function icon(key) {
    var p = ICONS[key];
    return p ? '<svg class="i" viewBox="0 0 24 24" fill="none" aria-hidden="true">' + p + "</svg>" : "";
  }
  function paintIcons(root) {
    (root || document).querySelectorAll("[data-icon]").forEach(function (n) {
      if (n.querySelector("svg")) return;
      n.insertAdjacentHTML("afterbegin", icon(n.getAttribute("data-icon")));
    });
  }
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function plural(n, one, many) { return n + " " + (n === 1 ? one : many); }
  paintIcons();

  if (!A) { $("#outside").hidden = false; return; }
  $("#app").hidden = false;

  var FOLDER = ".araniko/plugins/anti-slop-ui/";
  var POLL_MS = 20000;
  var TYPE_AFTER = 300;
  var NOTE_MAX = 500;
  var BRIEF_MAX = 12000;

  var store = A.storage && typeof A.storage.get === "function" ? A.storage : null;
  var canRead = A.files && typeof A.files.read === "function";
  var project = "this project";
  var data = null;        // findings.json, checked; null when missing or unreadable
  var rulesText = null;   // ui-rules.md
  var modified = 0;       // findings.json's last change, ms (0 when unknown)
  var loadedOnce = false;
  var decisions = {};
  var toggled = {};       // cards the user opened or closed by hand: {id: bool}
  var view = "review";
  var show = "look";
  var sending = false;

  // ---------- Floating line ----------
  var lineEl = $("#line"), lineTimer = 0;
  function setStatus(text, ms) {
    clearTimeout(lineTimer);
    if (!text) { lineEl.hidden = true; return; }
    lineEl.textContent = text;
    lineEl.hidden = false;
    lineTimer = setTimeout(function () { lineEl.hidden = true; }, ms || 4000);
  }

  // ---------- Storage ----------
  function unwrap(r) { return r && typeof r === "object" && "value" in r ? r.value : r; }
  function warn(what) { return function (e) { console.warn("[Anti Slop UI] " + what + ":", (e && e.message) || e); }; }
  var saveTimer = 0;
  function save() {
    clearTimeout(saveTimer); saveTimer = 0;
    if (!store) return;
    Promise.resolve(store.set("decisions", decisions)).catch(warn("answers not saved"));
  }
  function saveSoon() { clearTimeout(saveTimer); saveTimer = setTimeout(save, TYPE_AFTER); }
  window.addEventListener("pagehide", function () { if (saveTimer) save(); });

  // ---------- Reading the folder ----------
  var KINDS = { colour: "Colour", color: "Colour", effects: "Effects", labels: "Labels", status: "Status", copy: "Wording",
    emoji: "Emoji", icons: "Icons", layout: "Layout", type: "Type", spacing: "Spacing", motion: "Motion", other: "" };
  function str(v, max) { return typeof v === "string" ? v.slice(0, max || 2000) : ""; }
  function side(v) {
    v = v && typeof v === "object" ? v : {};
    return { html: str(v.html, 6000), code: str(v.code, 6000) };
  }
  function checked(raw) {
    var j;
    try { j = JSON.parse(raw); } catch (e) { return null; }
    if (!j || typeof j !== "object") return null;
    var seen = {};
    var list = (Array.isArray(j.findings) ? j.findings : []).map(function (f) {
      if (!f || typeof f !== "object") return null;
      var id = str(f.id, 60);
      if (!id || seen[id]) return null;
      seen[id] = true;
      var files = (Array.isArray(f.files) ? f.files : []).map(function (x) { return str(x, 300); }).filter(Boolean).slice(0, 12);
      return { id: id, title: str(f.title, 200) || "Untitled", kind: str(f.kind, 20).toLowerCase(), where: str(f.where, 200),
        files: files, why: str(f.why), change: str(f.change), before: side(f.before), after: side(f.after),
        status: f.status === "fixed" || f.status === "kept" ? f.status : "open", note: str(f.note) };
    }).filter(Boolean).slice(0, 80);
    var c = j.canvas && typeof j.canvas === "object" ? j.canvas : {};
    return { state: ["scanning", "ready", "fixing", "failed"].indexOf(j.state) >= 0 ? j.state : "ready",
      level: str(j.level, 10), summary: str(j.summary, 600), error: str(j.error, 600),
      canvas: { background: str(c.background, 200), text: str(c.text, 60), font: str(c.font, 200) }, findings: list };
  }
  function readFile(name) {
    if (!canRead) return Promise.resolve(null);
    return Promise.resolve().then(function () { return A.files.read(name); })
      .then(function (t) { return typeof t === "string" ? t : null; }, function (e) { warn("couldn't read " + name)(e); return null; });
  }
  function readModified() {
    if (!A.files || typeof A.files.list !== "function") return Promise.resolve(0);
    return Promise.resolve().then(function () { return A.files.list(); }).then(function (list) {
      var f = (Array.isArray(list) ? list : []).filter(function (x) { return x && x.name === "findings.json"; })[0];
      return f && f.modified ? Date.parse(f.modified) || 0 : 0;
    }, function () { return 0; });
  }
  var lastRaw;
  function load() {
    return Promise.all([readFile("findings.json"), readFile("ui-rules.md"), readModified()]).then(function (r) {
      var raw = (r[0] || "") + "\u0000" + (r[1] || "");
      modified = r[2];
      if (loadedOnce && raw === lastRaw) return;
      lastRaw = raw; loadedOnce = true;
      data = r[0] ? checked(r[0]) : null;
      rulesText = r[1];
      tidyDecisions();
      render();
    });
  }
  // Answers for findings that are gone or done are dropped. An answer that was sent but whose
  // finding is still open after Nayo finished is opened up again, so the user can answer it again.
  function tidyDecisions() {
    if (!data) return;
    var open = {}, changed = false;
    data.findings.forEach(function (f) { if (f.status === "open") open[f.id] = true; });
    Object.keys(decisions).forEach(function (id) {
      var d = decisions[id];
      if (!open[id]) { delete decisions[id]; changed = true; return; }
      if (d.sent && data.state === "ready" && modified && modified > Date.parse(d.sent) + 5000) { d.sent = null; changed = true; }
    });
    if (changed) save();
  }

  // ---------- Previews ----------
  var TAGS = { div: 1, span: 1, p: 1, h1: 1, h2: 1, h3: 1, h4: 1, button: 1, a: 1, ul: 1, ol: 1, li: 1, strong: 1, b: 1,
    em: 1, i: 1, small: 1, label: 1, code: 1, hr: 1, br: 1 };
  var SVG_TAGS = { svg: 1, g: 1, path: 1, circle: 1, rect: 1, line: 1, polyline: 1 };
  var SVG_ATTRS = ["viewBox", "width", "height", "fill", "stroke", "stroke-width", "stroke-linecap", "stroke-linejoin", "d",
    "cx", "cy", "r", "x", "y", "x1", "y1", "x2", "y2", "rx", "ry", "points", "transform", "opacity"];
  var UNSAFE = /url\s*\(|expression\s*\(|javascript:|@import|\\/i;
  var SVG_NS = "http://www.w3.org/2000/svg";
  function applyStyle(node, css) {
    String(css || "").split(";").forEach(function (decl) {
      var at = decl.indexOf(":");
      if (at < 1) return;
      var prop = decl.slice(0, at).trim().toLowerCase();
      var value = decl.slice(at + 1).replace(/!important/i, "").trim();
      if (!/^[a-z-]+$/.test(prop) || !value || UNSAFE.test(value)) return;
      if (prop === "position" && /fixed|sticky/i.test(value)) return;
      try { node.style.setProperty(prop, value); } catch (e) { /* not a style this browser knows */ }
    });
  }
  function rebuild(src, into, budget) {
    Array.prototype.forEach.call(src.childNodes, function (n) {
      if (budget.left <= 0) return;
      if (n.nodeType === 3) { into.appendChild(document.createTextNode(n.nodeValue)); return; }
      if (n.nodeType !== 1) return;
      var tag = n.tagName.toLowerCase();
      budget.left--;
      var out;
      if (SVG_TAGS[tag]) {
        out = document.createElementNS(SVG_NS, tag);
        SVG_ATTRS.forEach(function (a) {
          var v = n.getAttribute(a);
          if (v != null && !UNSAFE.test(v)) out.setAttribute(a, v);
        });
      } else if (TAGS[tag]) {
        out = document.createElement(tag === "a" ? "span" : tag);
        out.style.margin = "0";
        out.style.boxSizing = "border-box";
        if (tag === "button") { out.type = "button"; out.tabIndex = -1; out.style.font = "inherit"; out.style.color = "inherit"; }
      } else {
        return; // unknown tags are left out, children included
      }
      applyStyle(out, n.getAttribute("data-s") || n.getAttribute("style"));
      rebuild(n, out, budget);
      into.appendChild(out);
    });
  }
  function preview(html, canvas) {
    var stage = el("div", "stage");
    if (canvas.background && !UNSAFE.test(canvas.background)) stage.style.background = canvas.background;
    var host = el("div", "pv");
    host.setAttribute("inert", "");
    host.setAttribute("aria-hidden", "true");
    if (canvas.text && !UNSAFE.test(canvas.text)) host.style.color = canvas.text;
    if (canvas.font && !UNSAFE.test(canvas.font)) host.style.fontFamily = canvas.font;
    // Parsed in a separate, inert document; "style" is renamed first so the parser has no inline styles to refuse.
    var doc = new DOMParser().parseFromString("<body>" + html.replace(/\sstyle\s*=/gi, " data-s=") + "</body>", "text/html");
    var root = host.attachShadow ? host.attachShadow({ mode: "closed" }) : host;
    rebuild(doc.body, root, { left: 400 });
    stage.appendChild(host);
    return stage;
  }
  function pane(label, s, canvas, changeText) {
    var p = el("div", "pane");
    p.appendChild(el("div", "lab", label));
    var want = show === "look" ? (s.html ? "look" : s.code ? "code" : "") : (s.code ? "code" : s.html ? "look" : "");
    if (want === "look") {
      var st;
      try { st = preview(s.html, canvas); } catch (e) { warn("preview not drawn")(e); }
      if (st) p.appendChild(st); else p.appendChild(el("pre", "", s.code || s.html));
    } else if (want === "code") {
      p.appendChild(el("pre", "", s.code));
    } else {
      p.appendChild(el("div", "none", changeText ? "See what changes below." : "Nothing to show for this one."));
    }
    return p;
  }

  // ---------- Cards ----------
  function decisionOf(id) { return decisions[id] || (decisions[id] = { c: null, note: "", sent: null }); }
  function statusOf(f) {
    if (f.status === "fixed") return { text: "Fixed" };
    if (f.status === "kept") return { text: "Kept as it is" };
    var d = decisions[f.id];
    if (d && d.sent) return { text: "Sent to Nayo", teal: true };
    if (d && d.c === "fix") return { text: "Agreed" };
    if (d && d.c === "keep") return { text: "Keeping it" };
    return { text: "" };
  }
  function isOpen(f) {
    if (f.id in toggled) return toggled[f.id];
    if (f.status !== "open") return false;
    var d = decisions[f.id];
    return !(d && (d.c || d.sent));
  }
  function card(f) {
    var open = isOpen(f), d = decisions[f.id] || {}, st = statusOf(f);
    var c = el("div", "card" + (open ? " open" : ""));
    var head = el("button", "chead");
    head.type = "button";
    head.setAttribute("aria-expanded", open ? "true" : "false");
    var m = el("div");
    m.appendChild(el("div", "t", f.title));
    var kind = KINDS[f.kind] || "";
    var sub = [f.where, kind].filter(Boolean).join(" · ");
    if (sub) m.appendChild(el("div", "s", sub));
    head.appendChild(m);
    head.appendChild(el("span", "st" + (st.teal ? " teal" : ""), st.text));
    head.insertAdjacentHTML("beforeend", icon("down"));
    head.addEventListener("click", function () { toggled[f.id] = !open; swap(c, f); });
    c.appendChild(head);
    if (!open) return c;

    var b = el("div", "cbody");
    if (f.why) b.appendChild(el("p", "why", f.why));
    var pair = el("div", "pair");
    pair.appendChild(pane("Before", f.before, data.canvas, f.change));
    pair.appendChild(pane("After", f.after, data.canvas, f.change));
    b.appendChild(pair);
    if (f.change) {
      var ch = el("p", "change");
      ch.appendChild(el("b", "", "What changes: "));
      ch.appendChild(document.createTextNode(f.change));
      b.appendChild(ch);
    }
    if (f.files.length) b.appendChild(el("p", "files", f.files.join("  ")));
    if (f.note) {
      var nn = el("p", "nayonote");
      nn.insertAdjacentHTML("afterbegin", icon("info"));
      nn.appendChild(el("span", "", f.note));
      b.appendChild(nn);
    }
    if (f.status === "open") b.appendChild(actions(c, f, d));
    c.appendChild(b);
    return c;
  }
  function actions(c, f, d) {
    var locked = !!d.sent || (data && data.state === "fixing");
    var acts = el("div", "acts");
    function choice(key, label, ic) {
      var bt = el("button", "btn pick" + (d.c === key ? " on" : ""));
      bt.type = "button";
      bt.insertAdjacentHTML("afterbegin", icon(ic));
      bt.appendChild(el("span", "", label));
      bt.setAttribute("aria-pressed", d.c === key ? "true" : "false");
      bt.disabled = locked;
      bt.addEventListener("click", function () {
        var dd = decisionOf(f.id);
        dd.c = dd.c === key ? null : key;
        toggled[f.id] = true;
        save(); swap(c, f); renderCounts();
      });
      return bt;
    }
    acts.appendChild(choice("fix", "Agree", "tick"));
    acts.appendChild(choice("keep", "Keep as it is", "cancel"));
    var input = el("input", "comment");
    input.type = "text"; input.maxLength = NOTE_MAX; input.autocomplete = "off";
    input.placeholder = "Add a comment for Nayo";
    input.setAttribute("aria-label", "Comment for Nayo about: " + f.title);
    input.value = d.note || "";
    input.disabled = locked;
    input.addEventListener("input", function () { decisionOf(f.id).note = input.value; saveSoon(); });
    acts.appendChild(input);
    if (d.sent && data.state !== "fixing") {
      var again = el("button", "link", "Change my answer");
      again.type = "button";
      again.addEventListener("click", function () { decisionOf(f.id).sent = null; toggled[f.id] = true; save(); swap(c, f); renderCounts(); });
      acts.appendChild(again);
    }
    return acts;
  }
  function swap(old, f) {
    var fresh = card(f);
    if (old.parentNode) old.parentNode.replaceChild(fresh, old);
    var keep = fresh.querySelector(".chead");
    if (keep) keep.focus({ preventScroll: true });
  }

  // ---------- Views ----------
  function openFindings() { return data ? data.findings.filter(function (f) { return f.status === "open"; }) : []; }
  function doneFindings() { return data ? data.findings.filter(function (f) { return f.status !== "open"; }) : []; }
  function counts() {
    var c = { fix: 0, keep: 0, none: 0, sent: 0 };
    openFindings().forEach(function (f) {
      var d = decisions[f.id];
      if (d && d.sent) c.sent++; else if (d && d.c === "fix") c.fix++; else if (d && d.c === "keep") c.keep++; else c.none++;
    });
    return c;
  }
  function message(ic, tone, title, text, btn, fn) {
    var s = $("#state");
    $("#stateIcon").className = "si" + (tone ? " " + tone : "");
    $("#stateIcon").innerHTML = icon(ic);
    $("#stateTitle").textContent = title;
    $("#stateText").textContent = text;
    var b = $("#stateBtn");
    b.hidden = !btn;
    if (btn) { b.textContent = btn; b.onclick = fn; }
    s.hidden = false;
  }
  function renderCounts() {
    var open = openFindings().length, done = doneFindings().length, c = counts();
    $("#nReview").textContent = open ? String(open) : "";
    $("#nDone").textContent = done ? String(done) : "";
    var busy = data && data.state === "fixing";
    $("#foot").hidden = !(view === "review" && open > 0 && !busy);
    var parts = [];
    if (c.fix) parts.push(c.fix + " to fix");
    if (c.keep) parts.push(c.keep + " to keep");
    if (c.sent) parts.push(c.sent + " sent");
    if (c.none) parts.push(c.none + " not decided");
    var note = $("#footNote");
    if (!note.classList.contains("bad")) note.textContent = parts.join(", ");
    $("#send").disabled = sending || !(c.fix + c.keep);
    $("#agreeAll").hidden = !c.none || busy;
    $("#scanLabel").textContent = data ? "Scan again" : "Scan the UI";
    $("#scan").disabled = sending || (data && (data.state === "scanning" || data.state === "fixing"));
  }
  function render() {
    ["#state", "#review", "#doneView", "#rules"].forEach(function (s) { $(s).hidden = true; });
    document.querySelectorAll(".view").forEach(function (b) {
      b.setAttribute("aria-selected", b.getAttribute("data-view") === view ? "true" : "false");
    });
    $("#footNote").classList.remove("bad");
    renderCounts();
    if (!loadedOnce) return;
    if (view === "rules") return renderRules();
    if (view === "done") return renderDone();

    var open = openFindings();
    if (!canRead) return message("alert", "", "This needs a newer Araniko", "Update Araniko to see what Nayo found.");
    if (!data && !rulesText) {
      return message("clock", "teal", "Nayo is setting this up",
        "Nayo is writing the UI rules for " + project + " and going through its screens. This page fills in when it's done.");
    }
    if (!data) {
      return message("brush", "", "No scan yet",
        "The UI rules are in place. Ask Nayo to go through the screens that are already built.", "Scan the UI", askScan);
    }
    if (data.state === "failed") {
      return message("alert", "red", "The scan didn't finish", data.error || "Nayo couldn't go through the UI.", "Scan again", askScan);
    }
    if (!open.length) {
      if (data.state === "scanning") {
        return message("clock", "teal", "Nayo is going through the UI", "The list shows up here when the scan is done. Nothing is changed during a scan.");
      }
      if (data.state === "fixing") {
        return message("clock", "teal", "Nayo is fixing what you agreed to", "Fixed ones move to Done as Nayo finishes them.");
      }
      if (!data.findings.length) {
        return message("done", "", "Nothing here looks AI-made", data.summary || "Nayo went through the UI and found nothing to change.");
      }
      return message("done", "", "Nothing left to review", "Everything on the list is fixed or kept. Scan again after the UI changes.");
    }
    $("#reviewTitle").textContent = open.length === 1
      ? "1 thing in " + project + " looks AI-made"
      : open.length + " things in " + project + " look AI-made";
    $("#reviewSub").textContent = data.state === "fixing" ? "Nayo is working on what you sent. Fixed ones move to Done."
      : data.state === "scanning" ? "Nayo is scanning again. This list updates when it's done."
      : (data.summary ? data.summary + " " : "") + "Agree to the ones you want fixed and keep the ones you like. Nothing changes until you send your answers to Nayo.";
    var list = $("#list");
    list.textContent = "";
    open.forEach(function (f) { list.appendChild(card(f)); });
    $("#review").hidden = false;
  }
  function renderDone() {
    var done = doneFindings();
    if (!done.length) return message("done", "", "Nothing done yet", "What Nayo fixes, and what you choose to keep, is listed here.");
    var fixed = done.filter(function (f) { return f.status === "fixed"; }).length;
    var kept = done.length - fixed;
    $("#doneSub").textContent = [fixed ? fixed + " fixed" : "", kept ? kept + " kept as " + (kept === 1 ? "it is" : "they are") : ""].filter(Boolean).join(", ");
    var list = $("#doneList");
    list.textContent = "";
    done.forEach(function (f) { list.appendChild(card(f)); });
    $("#doneView").hidden = false;
  }

  // ---------- UI rules (a small Markdown reader: headings, lists, bold, code) ----------
  function inline(into, text) {
    var re = /\*\*([^*]+)\*\*|`([^`]+)`/g, last = 0, m;
    while ((m = re.exec(text))) {
      if (m.index > last) into.appendChild(document.createTextNode(text.slice(last, m.index)));
      into.appendChild(el(m[1] != null ? "strong" : "code", "", m[1] != null ? m[1] : m[2]));
      last = re.lastIndex;
    }
    if (last < text.length) into.appendChild(document.createTextNode(text.slice(last)));
  }
  function renderRules() {
    if (!rulesText) return message("clock", "", "No UI rules yet", "Nayo writes them when Anti Slop UI is turned on. They show up here.");
    var out = $("#rulesBody"), ul = null, para = null;
    out.textContent = "";
    rulesText.replace(/<!--[\s\S]*?-->/g, "").split(/\r?\n/).forEach(function (line) {
      var t = line.trim(), h = /^(#{1,3})\s+(.*)$/.exec(t), li = /^[-*]\s+(.*)$/.exec(t);
      if (!li) ul = null;
      if (!t || h || li || t === "---") para = null;
      if (!t) return;
      if (h) { var hd = el("h" + h[1].length); inline(hd, h[2]); out.appendChild(hd); return; }
      if (t === "---") { out.appendChild(el("hr")); return; }
      if (li) {
        if (!ul) { ul = el("ul"); out.appendChild(ul); }
        var item = el("li"); inline(item, li[1]); ul.appendChild(item); return;
      }
      if (para) { para.appendChild(document.createTextNode(" ")); inline(para, t); return; }
      para = el("p"); inline(para, t); out.appendChild(para);
    });
    $("#rules").hidden = false;
  }

  // ---------- Sending ----------
  function sendError(e) {
    var msg = (e && e.message) || String(e || "");
    var m = /(\d+)\s*min/i.exec(msg);
    if (/this hour/i.test(msg)) return "Too many sent to " + project + " this hour. Try again " + (m ? "in " + m[1] + " min" : "later") + ".";
    return msg && msg.length < 200 ? msg : "That didn't send. Try again.";
  }
  function send(title, brief) {
    if (typeof A.sendBrief !== "function") return Promise.reject(new Error("Open Anti Slop UI in Araniko to send it."));
    return Promise.resolve().then(function () { return A.sendBrief({ title: title, brief: brief }); })
      .then(function (r) { return { waiting: !!(r && r.waiting) }; });
  }
  function entry(f, d) {
    var s = "- " + f.id + ": " + f.title + (f.where ? " (" + f.where + ")" : "");
    var note = String(d.note || "").replace(/\s+/g, " ").trim();
    if (note) s += "\n  The user's comment: " + note;
    return s;
  }
  function answersBrief() {
    var fix = [], keep = [];
    openFindings().forEach(function (f) {
      var d = decisions[f.id];
      if (!d || d.sent || !d.c) return;
      (d.c === "fix" ? fix : keep).push({ f: f, d: d });
    });
    var lines = ["Use the `fix-slop` skill. The user went through the list in `" + FOLDER + "findings.json` and answered these.", ""];
    if (fix.length) {
      lines.push("Fix these:");
      fix.forEach(function (x) { lines.push(entry(x.f, x.d)); });
      lines.push("");
    }
    if (keep.length) {
      lines.push("Keep as it is (the user said no; mark each `kept` and add it under \"Exceptions\" in `ui-rules.md`):");
      keep.forEach(function (x) { lines.push(entry(x.f, x.d)); });
      lines.push("");
    }
    lines.push("A comment wins over the \"after\" shown for that finding. Leave every finding not named here as it is, and change nothing else in the UI.");
    var title = "Anti Slop UI: " + [fix.length ? "fix " + fix.length : "", keep.length ? "keep " + keep.length : ""].filter(Boolean).join(", ");
    return { title: title, brief: lines.join("\n").slice(0, BRIEF_MAX), ids: fix.concat(keep).map(function (x) { return x.f.id; }), fix: fix.length };
  }
  function footBad(text) { var n = $("#footNote"); n.textContent = text; n.classList.add("bad"); }

  $("#send").addEventListener("click", function () {
    if (sending) return;
    var b = answersBrief();
    if (!b.ids.length) return;
    sending = true;
    $("#sendLabel").textContent = "Sending…";
    $("#footNote").classList.remove("bad");
    renderCounts();
    send(b.title, b.brief).then(function (r) {
      var now = new Date().toISOString();
      b.ids.forEach(function (id) { decisionOf(id).sent = now; delete toggled[id]; });
      save();
      setStatus(r.waiting ? "Saved. Nayo starts on it when it's running." : "Sent to Nayo.");
    }, function (e) { footBad(sendError(e)); }).then(function () {
      sending = false;
      $("#sendLabel").textContent = "Send to Nayo";
      var bad = $("#footNote").classList.contains("bad"), text = $("#footNote").textContent;
      render();
      if (bad) footBad(text);
    });
  });

  function askScan() {
    if (sending) return;
    var brief = ["Scan this project's UI with the `find-slop` skill and write `" + FOLDER + "findings.json`.",
      "Scan only: don't change any UI. Keep findings already marked fixed or kept, and keep the id of anything still there."];
    if (!rulesText) brief.push("`" + FOLDER + "ui-rules.md` is missing. Write it first from Anti Slop UI's `templates/ui-rules.md`, fitted to this project.");
    sending = true;
    renderCounts();
    send("Anti Slop UI: scan the UI", brief.join("\n")).then(function (r) {
      setStatus(r.waiting ? "Saved. Nayo scans when it's running." : "Asked Nayo to scan. The list updates when it's done.", 6000);
    }, function (e) { setStatus(sendError(e), 6000); }).then(function () { sending = false; renderCounts(); });
  }
  $("#scan").addEventListener("click", askScan);

  $("#agreeAll").addEventListener("click", function () {
    openFindings().forEach(function (f) {
      var d = decisionOf(f.id);
      if (!d.c && !d.sent) { d.c = "fix"; delete toggled[f.id]; }
    });
    save(); render();
  });
  document.querySelectorAll(".view").forEach(function (b) {
    b.addEventListener("click", function () { view = b.getAttribute("data-view"); render(); $("#body").scrollTop = 0; });
  });
  document.querySelectorAll(".segb").forEach(function (b) {
    b.addEventListener("click", function () {
      show = b.getAttribute("data-show");
      document.querySelectorAll(".segb").forEach(function (x) { x.classList.toggle("on", x === b); });
      render();
    });
  });

  // ---------- Start ----------
  var ctx = typeof A.context === "function" ? Promise.resolve(A.context()).catch(function () { return null; }) : Promise.resolve(null);
  var saved = store ? Promise.resolve(store.get("decisions")).then(unwrap, function () { return null; }) : Promise.resolve(null);
  Promise.all([ctx, saved]).then(function (r) {
    var c = r[0];
    if (c && c.project && typeof c.project.name === "string" && c.project.name) project = c.project.name;
    if (r[1] && typeof r[1] === "object" && !Array.isArray(r[1])) {
      Object.keys(r[1]).forEach(function (id) {
        var d = r[1][id];
        if (!d || typeof d !== "object") return;
        decisions[id] = { c: d.c === "fix" || d.c === "keep" ? d.c : null, note: str(d.note, NOTE_MAX), sent: typeof d.sent === "string" ? d.sent : null };
      });
    }
    return load();
  }).catch(warn("couldn't start"));

  if (typeof A.on === "function") {
    try { A.on("files.changed", function () { load().catch(warn("couldn't reload")); }); } catch (e) { warn("no files.changed")(e); }
  }
  setInterval(function () { if (!document.hidden) load().catch(warn("couldn't reload")); }, POLL_MS);
})();
