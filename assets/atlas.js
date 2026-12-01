/* Atlas of executive representation — static client, no dependencies. */
(function () {
  "use strict";

  // ---------- utilities ----------
  const $ = (sel, root) => (root || document).querySelector(sel);
  const el = (tag, attrs, ...kids) => {
    const n = document.createElement(tag);
    if (attrs) for (const [k, v] of Object.entries(attrs)) {
      if (v === null || v === undefined || v === false) continue;
      if (k === "class") n.className = v;
      else if (k === "style") n.setAttribute("style", v);
      else if (k.startsWith("on")) n.addEventListener(k.slice(2), v);
      else n.setAttribute(k, v);
    }
    for (const kid of kids.flat()) if (kid !== null && kid !== undefined && kid !== false)
      n.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
    return n;
  };
  const fmt = (x, d = 3) => (x === null || x === undefined || Number.isNaN(x)) ? "–" : Number(x).toFixed(d);
  const pct = (x, d = 0) => (x === null || x === undefined) ? "–" : (100 * x).toFixed(d) + "%";
  const cap = (s) => s ? s.charAt(0).toUpperCase() + s.slice(1) : "–";
  const year = (d) => d ? d.slice(0, 4) : "";
  const fmtDate = (d) => {
    if (!d) return "–";
    const t = new Date(d + "T00:00:00");
    return t.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
  };
  const getJSON = (u) => fetch(u).then((r) => { if (!r.ok) throw new Error(u + " " + r.status); return r.json(); });

  // theme toggle (persists per viewer only)
  function initTheme() {
    let saved = null;
    try { saved = localStorage.getItem("atlas-theme"); } catch (e) {}
    if (saved) document.documentElement.setAttribute("data-theme", saved);
    const b = $("#theme");
    if (!b) return;
    b.addEventListener("click", () => {
      const cur = document.documentElement.getAttribute("data-theme") ||
        (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
      const next = cur === "dark" ? "light" : "dark";
      document.documentElement.setAttribute("data-theme", next);
      try { localStorage.setItem("atlas-theme", next); } catch (e) {}
    });
  }

  // tooltip
  let tip;
  function tipOn(target, html) {
    target.addEventListener("mousemove", (e) => {
      if (!tip) tip = $("#tip");
      tip.innerHTML = html; tip.style.display = "block";
      const x = Math.min(e.clientX + 14, window.innerWidth - tip.offsetWidth - 8);
      const y = Math.min(e.clientY + 14, window.innerHeight - tip.offsetHeight - 8);
      tip.style.left = x + "px"; tip.style.top = y + "px";
    });
    target.addEventListener("mouseleave", () => { if (tip) tip.style.display = "none"; });
  }

  const regimeLabel = { "parliamentary": "Parliamentary", "semi-presidential": "Semi-presidential", "presidential": "Presidential" };

  // ---------- index page ----------
  async function initIndex() {
    const [summary, summaryESS] = await Promise.all([getJSON("data/summary.json"), getJSON("data/summary_ess.json")]);
    const SRC = {
      CSES: { all: summary, unit: "elections", dateHead: "Election ↕",
        measures: {
          realised: { label: "Realised representation", tip: "Realised representation", col: "var(--s-realised)", head: "Realised", level: true },
          loss_abs: { label: "Allocation loss", tip: "Allocation loss", rank: "rank_abs", col: "var(--s-alloc)", head: "Allocation" },
          supply: { label: "Supply loss", tip: "Supply loss", col: "var(--s-supply)", head: "Supply" },
          conflict: { label: "Conflict loss", tip: "Conflict loss", col: "var(--s-conflict)", head: "Conflict" },
        } },
      ESS: { all: summaryESS, unit: "contexts", dateHead: "Survey ↕",
        measures: { loss: { label: "Allocation loss (relative, reconstructed)", tip: "Allocation loss, relative reconstructed affinities", rank: "rank", col: "var(--s-alloc)", head: "Allocation" } } },
    };
    const kept = (s) => SRC[s].all.filter((r) => r.file);
    const state = { src: new URLSearchParams(location.search).get("source") === "ESS" ? "ESS" : "CSES", q: "", regime: "all", sort: "country", dir: 1, iso: null, m: "realised" };
    const tbody = $("#tbl tbody");
    const val = (r) => r[state.m];
    const yrs = kept("CSES").map((r) => +year(r.election_date)).filter(Boolean);
    $("#n-kept").textContent = kept("CSES").length;
    $("#n-countries").textContent = new Set(kept("CSES").map((r) => r.iso3)).size;
    $("#span").textContent = Math.min(...yrs) + "–" + Math.max(...yrs);

    function render() {
      const S = SRC[state.src], M = S.measures[state.m], K = kept(state.src);
      const mx = Math.max(...K.map((r) => val(r) || 0));
      $("#mhead").textContent = M.head + " ↕";
      $("#dhead").textContent = S.dateHead;
      let rows = K.filter((r) =>
        (state.regime === "all" || r.regime === state.regime) &&
        (!state.iso || r.isonum === state.iso) &&
        (!state.q || (r.country + " " + year(r.election_date) + " " + (r.cabinet || "")).toLowerCase().includes(state.q)));
      const key = { country: (r) => r.country + r.election_date + (r.cabinet_start || ""), date: (r) => r.election_date, measure: (r) => val(r) ?? -1, realised: (r) => r.realised ?? -1 }[state.sort];
      rows.sort((a, b) => (key(a) > key(b) ? 1 : key(a) < key(b) ? -1 : 0) * state.dir);
      tbody.replaceChildren();
      if (!rows.length) { tbody.append(el("tr", null, el("td", { colspan: 7, class: "empty" }, "No " + S.unit + " match."))); }
      for (const r of rows) {
        const href = "election.html?id=" + encodeURIComponent(r.id);
        const v = val(r);
        const bar = el("div", { class: "minibar" }, el("span", { style: `width:${100 * (v || 0) / mx}%;background:${M.col}` }));
        const rk = M.rank && r[M.rank] ? `<br>Rank ${r[M.rank]} of ${state.src === "ESS" ? 196 : 146} (1 = largest loss)` : "";
        tipOn(bar, `${M.tip}: <b>${fmt(v)}</b>${rk}`);
        let g = el("span", { class: "muted" }, "–");
        if (state.src === "CSES") {
          g = el("div", { class: "minigauge" }, ...[[r.realised, "var(--s-realised)"], [r.loss_abs, "var(--s-alloc)"], [r.supply, "var(--s-supply)"], [r.conflict, "var(--s-conflict)"]].map(([x, c]) => el("span", { style: `width:${100 * Math.max(0, x || 0)}%;background:${c}` })));
          tipOn(g, `Realised representation: <b>${fmt(r.realised, 2)}</b><br>Allocation loss: ${fmt(r.loss_abs)}<br>Supply loss: ${fmt(r.supply)}<br>Conflict loss: ${fmt(r.conflict)}`);
        }
        tbody.append(el("tr", { class: "link", onclick: () => { location.href = href; } },
          el("td", null, el("a", { href }, r.country), state.src === "ESS" && r.cabinet ? el("div", { class: "note" }, "Cabinet " + r.cabinet) : null),
          el("td", { class: "num" }, state.src === "ESS" ? `Round ${r.wave}, ${year(r.election_date)}` : fmtDate(r.election_date)),
          el("td", null, regimeLabel[r.regime] || "–"),
          el("td", { class: "num" }, (r.n_actual ?? "–") + " → " + (r.n_opt_rel ?? "–")),
          el("td", { class: "num" }, fmt(v, M.level ? 2 : 3)),
          el("td", null, bar),
          el("td", null, g)));
      }
      $("#count").textContent = rows.length + " of " + K.length + " " + S.unit;
    }

    // ---------- map ----------
    const chip = $("#chip");
    function selectCountry(iso, name, scroll) {
      state.iso = (state.iso === iso) ? null : iso;
      document.querySelectorAll("#map path.c").forEach((p) => p.classList.toggle("sel", p.dataset.iso === state.iso));
      if (chip) { chip.hidden = !state.iso; if (state.iso) chip.textContent = name; }
      render();
      if (state.iso && scroll) {
        const t = $(".controls").getBoundingClientRect().top;
        if (t > window.innerHeight * 0.6 || t < 0) $(".controls").scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }
    if (chip) chip.addEventListener("click", () => selectCountry(state.iso, "", false));
    let paintMap = () => {};
    if ($("#map")) try {
      const mp = await getJSON("data/map.json");
      const NS = "http://www.w3.org/2000/svg";
      const svg = document.createElementNS(NS, "svg");
      svg.setAttribute("viewBox", mp.world.join(" "));
      svg.setAttribute("role", "img");
      svg.setAttribute("aria-label", "World map of the countries in the atlas");
      const paths = [];
      for (const c of mp.countries) {
        const p = document.createElementNS(NS, "path");
        p.setAttribute("d", c.d); p.setAttribute("class", "c");
        const key = c.id || c.name; p.dataset.key = key;
        p.addEventListener("click", () => { if (p.classList.contains("has")) selectCountry(key, p.dataset.name, true); });
        p.addEventListener("keydown", (e) => { if ((e.key === "Enter" || e.key === " ") && p.classList.contains("has")) { e.preventDefault(); selectCountry(key, p.dataset.name, true); } });
        paths.push(p); svg.append(p);
      }
      $("#map").append(svg);
      paintMap = () => {
        const S = SRC[state.src], M = S.measures[state.m];
        const by = {}; for (const r of kept(state.src)) (by[r.isonum] = by[r.isonum] || []).push(r);
        const mean = (rows) => { const a = rows.map(val).filter((x) => x !== null && x !== undefined); return a.length ? a.reduce((s, x) => s + x, 0) / a.length : null; };
        const ms = Object.values(by).map(mean).filter((x) => x !== null);
        const lo = Math.floor(Math.min(...ms) * 20) / 20, hi = Math.ceil(Math.max(...ms) * 20) / 20;
        $("#lo").textContent = lo.toFixed(2); $("#hi").textContent = hi.toFixed(2);
        $("#maptitle").textContent = `Country mean of the ${M.tip.toLowerCase()}${state.src === "ESS" ? " across ESS contexts" : ""}. Click a country to list its ${S.unit}.`;
        for (const p of paths) {
          const rows = by[p.dataset.key];
          p.classList.toggle("has", !!rows);
          if (!rows) { p.removeAttribute("style"); p.removeAttribute("tabindex"); p.onmousemove = null; continue; }
          const m = mean(rows), t = m === null ? 0 : Math.max(0, Math.min(1, (m - lo) / (hi - lo || 1)));
          p.setAttribute("style", `fill:color-mix(in oklab, var(--heat-hi) ${(18 + 82 * t).toFixed(0)}%, var(--heat-lo))`);
          p.setAttribute("tabindex", "0"); p.dataset.name = rows[0].country;
          const ys = rows.map((r) => +year(r.election_date)).sort((a, b) => a - b);
          p.setAttribute("aria-label", `${rows[0].country}: ${rows.length} ${S.unit}, mean ${fmt(m)}`);
          if (!p.dataset.tip) { tipOn(p, ""); p.dataset.tip = "1"; }
          const html = `<b>${rows[0].country}</b><br>${rows.length} ${rows.length > 1 ? S.unit : S.unit.slice(0, -1)}, ${ys[0]}${ys.length > 1 ? "–" + ys[ys.length - 1] : ""}<br>${M.tip}, mean: <b>${fmt(m, M.level ? 2 : 3)}</b>`;
          p.onmousemove = () => { const t2 = $("#tip"); if (t2) t2.innerHTML = html; };
        }
        svg.querySelectorAll("path.has").forEach((p) => svg.append(p));
      };
      const views = { world: mp.world, europe: mp.europe };
      document.querySelectorAll("#mapview button").forEach((b) => b.addEventListener("click", () => {
        document.querySelectorAll("#mapview button").forEach((x) => x.setAttribute("aria-pressed", "false"));
        b.setAttribute("aria-pressed", "true");
        svg.setAttribute("viewBox", views[b.dataset.v].join(" "));
      }));
    } catch (e) { if ($(".mapcard")) $(".mapcard").hidden = true; }

    // ---------- source switch, measure menu, excluded list ----------
    const msel = $("#measure");
    function fillMeasures() {
      const ms = SRC[state.src].measures;
      if (!ms[state.m]) state.m = Object.keys(ms)[0];
      msel.replaceChildren(...Object.entries(ms).map(([k, M]) => el("option", { value: k }, M.label)));
      msel.value = state.m; msel.disabled = Object.keys(ms).length < 2;
    }
    function fillExcluded() {
      const ex = SRC[state.src].all.filter((r) => !r.retained);
      $("#n-excl").textContent = ex.length; $("#excl-unit").textContent = SRC[state.src].unit;
      const etb = $("#excl tbody"); etb.replaceChildren();
      ex.sort((a, b) => (a.country + (a.election_date || a.wave) > b.country + (b.election_date || b.wave) ? 1 : -1));
      for (const r of ex) etb.append(el("tr", null, el("td", null, r.country),
        el("td", { class: "num" }, state.src === "ESS" ? "Round " + r.wave : fmtDate(r.election_date)),
        el("td", null, regimeLabel[r.regime] || "–"), el("td", null, cap(r.exclusion_reason))));
    }
    function setSource(s) {
      state.src = s; state.iso = null; if (chip) chip.hidden = true;
      document.querySelectorAll("#source button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.v === s)));
      $("#esswarn").hidden = s !== "ESS"; $("#csesleg").hidden = s !== "CSES";
      const u = new URL(location.href); if (s === "ESS") u.searchParams.set("source", "ESS"); else u.searchParams.delete("source"); history.replaceState(null, "", u);
      fillMeasures(); fillExcluded(); paintMap(); render();
      const vb = document.querySelector(`#mapview button[data-v="${s === "ESS" ? "europe" : "world"}"]`); if (vb) vb.click();
    }
    msel.addEventListener("change", () => { state.m = msel.value; paintMap(); render(); });
    document.querySelectorAll("#source button").forEach((b) => b.addEventListener("click", () => setSource(b.dataset.v)));
    $("#q").addEventListener("input", (e) => { state.q = e.target.value.trim().toLowerCase(); render(); });
    document.querySelectorAll("#regime button").forEach((b) => b.addEventListener("click", () => {
      document.querySelectorAll("#regime button").forEach((x) => x.setAttribute("aria-pressed", "false"));
      b.setAttribute("aria-pressed", "true"); state.regime = b.dataset.v; render();
    }));
    document.querySelectorAll("th.sortable").forEach((th) => th.addEventListener("click", () => {
      const k = th.dataset.k;
      if (state.sort === k) state.dir *= -1; else { state.sort = k; state.dir = (k === "measure") ? -1 : 1; }
      render();
    }));
    setSource(state.src);
  }

  // ---------- election page ----------
  // Grid helpers. A grid row r: e (eta), s (segments [k0,k1,R,Q,posts]), o (overrides [k,R,Q,posts]),
  // a ([R,Q] of the actual executive), pi (R of the supply potential), z ([R,posts] at kappa = 0),
  // iv ([c, power, denominator, log_normalizer, kind]), cv ([k0,k1,posOK,negOK,posReason,negReason]).
  const ETA_REF = 0.7361451849485136;
  const near = (a, b, t = 1e-6) => Math.abs(a - b) < t;
  function invU(iv, W) {
    if (W === null || W === undefined || !Number.isFinite(W)) return null;
    const [c, p, den0, ln, kind] = iv;
    if (kind === "log") return c * Math.exp(W * ln) - c;
    const den = den0 ?? (Math.pow(1 + c, p) - Math.pow(c, p));
    const base = Math.pow(c, p) + W * den;
    if (!(base > 0)) return null;
    return Math.pow(base, 1 / p) - c;
  }
  function optAt(r, k) {
    if (!r) return { na: "Not computed for this curvature." };
    for (const o of r.o) if (Math.abs(o[0] - k) < 1e-9) return { R: o[1], Q: o[2], posts: o[3] };
    if (k === 0 && r.z) return { R: r.z[0], Q: null, posts: r.z[1] };
    const [k0, k1, posOK, negOK, posWhy, negWhy] = r.cv;
    if (k > 0 && posOK === false) return { na: posWhy || "Not certified for κ > 0." };
    if (k < 0 && negOK === false) return { na: negWhy || "Not certified for κ < 0." };
    for (const s of r.s) if (k >= s[0] - 1e-12 && k <= s[1] + 1e-12) return { R: s[2], Q: s[3], posts: s[4] };
    return { na: "No certified optimum at this value of κ." };
  }
  const Wof = (R, Q, k) => (k === 0 ? R : (Q === null || Q === undefined ? null : R - k * Q));

  async function initElection() {
    const qs = new URLSearchParams(location.search);
    const id = qs.get("id");
    const [summary, summaryESS, meta] = await Promise.all([getJSON("data/summary.json"), getJSON("data/summary_ess.json"), getJSON("data/meta.json")]);
    const row = summary.find((r) => r.id === id && r.file) || summaryESS.find((r) => r.id === id && r.file);
    const root = $("#content");
    if (!row) { root.replaceChildren(el("p", null, "Election not found. ", el("a", { href: "index.html" }, "Back to the list."))); return; }
    const isESS = row.source === "ESS";
    const [d, G] = await Promise.all([getJSON("data/" + row.file), getJSON("data/" + (isESS ? row.file.replace(/^ess\//, "ess_grid/") : row.grid)).catch(() => null)]);
    const md = d.metadata, cx = d.context;
    // parties ordered from left to right; parties without a position go last
    const P = [...d.parties].map((p, i) => [p, i]).sort((a, b) => ((a[0].left_right ?? 99) - (b[0].left_right ?? 99)) || (a[1] - b[1])).map((x) => x[0]);
    const kap = meta.kappa;
    const nameOf = Object.fromEntries(P.map((p) => [String(p.id), p.short_name || p.name]));
    const order = G ? G.party_order.map(String) : P.map((p) => String(p.id));
    const byOrder = (posts) => Object.fromEntries(order.map((pid, i) => [pid, posts ? posts[i] : null]));
    document.title = `${md.country} ${isESS ? "ESS round " + md.ess_round : year(md.election_date)} · Atlas of executive representation`;

    // ---------- state: eta and kappa (shared by the whole page, kept in the URL) ----------
    const relRows = G && G.rel ? G.rel : null, absRows = G && G.abs ? G.abs : null;
    const etas = (relRows || absRows || []).map((r) => r.e).sort((a, b) => a - b);
    let iEta = Math.max(0, etas.findIndex((e) => near(e, ETA_REF)));
    let kappa = 0;
    if (qs.get("eta") !== null && etas.length) { const v = +qs.get("eta"); let b = 0; etas.forEach((e, i) => { if (Math.abs(e - v) < Math.abs(etas[b] - v)) b = i; }); iEta = b; }
    if (qs.get("kappa") !== null) kappa = Math.max(kap.lower_5th, Math.min(kap.upper_95th, +qs.get("kappa") || 0));
    const eta = () => etas[iEta] ?? ETA_REF;
    const atRef = () => near(eta(), ETA_REF) && kappa === 0;
    const rowOf = (rows) => rows ? rows.find((r) => near(r.e, eta())) : null;
    const keepParams = () => (atRef() ? "" : `&eta=${+eta().toFixed(4)}&kappa=${+kappa.toFixed(3)}`);
    function syncURL() {
      const u = new URL(location.href);
      if (atRef()) { u.searchParams.delete("eta"); u.searchParams.delete("kappa"); }
      else { u.searchParams.set("eta", String(+eta().toFixed(4))); u.searchParams.set("kappa", String(+kappa.toFixed(3))); }
      history.replaceState(null, "", u);
      document.querySelectorAll("a[data-keep]").forEach((a) => { a.href = a.dataset.base + keepParams(); });
    }

    // ---------- header: navigation within the same source and country ----------
    function countryNav() {
      const pool = isESS ? summaryESS : summary;
      const same = pool.filter((r) => r.file && r.iso3 === row.iso3).sort((a, b) => ((a.election_date + (a.cabinet_start || "")) > (b.election_date + (b.cabinet_start || "")) ? 1 : -1));
      const i = same.findIndex((r) => r.id === row.id);
      const base = (r) => "election.html?id=" + encodeURIComponent(r.id);
      const prev = i > 0 ? same[i - 1] : null, next = i < same.length - 1 ? same[i + 1] : null;
      const label = (r) => isESS ? `R${r.wave}` : year(r.election_date);
      const counts = {}; same.forEach((r) => { counts[label(r)] = (counts[label(r)] || 0) + 1; });
      const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
      const lab = (r) => counts[label(r)] > 1 ? (isESS ? `${label(r)} · ${(r.cabinet || "").split(",")[0]} ${year(r.cabinet_start)}` : MON[+r.election_date.slice(5, 7) - 1] + " " + year(r.election_date)) : label(r);
      const link = (r, cls, kids, title) => el("a", { class: cls, href: base(r) + keepParams(), "data-keep": "1", "data-base": base(r), title }, kids);
      const arrow = (r, dir) => r ? link(r, "navarrow", dir === "prev" ? "←" : "→", `${dir === "prev" ? "Previous" : "Next"}: ${isESS ? "ESS round " + r.wave : fmtDate(r.election_date)}`)
        : el("span", { class: "navarrow off", "aria-hidden": "true" }, dir === "prev" ? "←" : "→");
      const chips = el("span", { class: "yearchips" }, ...same.map((r) => r.id === row.id
        ? el("span", { class: "yc cur", "aria-current": "page" }, lab(r))
        : link(r, "yc", lab(r), isESS ? `ESS round ${r.wave}, cabinet ${r.cabinet || ""}` : fmtDate(r.election_date))));
      document.addEventListener("keydown", (e) => {
        if (e.target.closest && e.target.closest("input,select,textarea")) return;
        if (e.key === "ArrowLeft" && prev) location.href = base(prev) + keepParams();
        if (e.key === "ArrowRight" && next) location.href = base(next) + keepParams();
      });
      return el("div", { class: "cnav" }, el("a", { class: "note", href: isESS ? "index.html?source=ESS" : "index.html" }, "← All " + (isESS ? "ESS contexts" : "elections")),
        el("span", { class: "cnav-r" }, arrow(prev, "prev"), chips, arrow(next, "next")));
    }
    const crossLinks = [];
    if (isESS && md.matched_cses_id) {
      const c = summary.find((r) => r.id === md.matched_cses_id);
      if (c) crossLinks.push(el("a", { href: "election.html?id=" + encodeURIComponent(c.id) }, `Same executive in the CSES: ${c.country}, ${fmtDate(c.election_date)} →`));
    }
    if (!isESS && row.ess && row.ess.length) {
      for (const eid of row.ess) {
        const e = summaryESS.find((r) => r.id === eid);
        if (e) crossLinks.push(el("a", { href: "election.html?id=" + encodeURIComponent(e.id) }, `Also in the ESS: round ${e.wave} (reconstructed affinities) →`));
      }
    }
    const head = el("div", null, countryNav(),
      el("h1", null, isESS ? `${md.country}, ESS round ${md.ess_round}` : `${md.country}, ${fmtDate(md.election_date)}`),
      el("p", { class: "lede" }, isESS
        ? `Cabinet ${cx.cabinet_name} in office during fieldwork (${fmtDate(md.fieldwork_start)} – ${fmtDate(md.fieldwork_end)}), formed after the election of ${fmtDate(md.preceding_legislative_election)}; ${cx.partisan_posts} partisan posts.`
        : ((cx.cabinet_name && !/^WHOGOV/i.test(cx.cabinet_name)) ? `Executive formed after the election: cabinet ${cx.cabinet_name}` + (cx.cabinet_start ? `, from ${fmtDate(cx.cabinet_start)}` : "") + `, ${cx.partisan_posts} partisan posts.` : `Executive formed after the election: ${cx.partisan_posts} partisan posts` + (md.regime === "presidential" ? " in the president's first cabinet." : "."))),
      el("div", { class: "badges" },
        isESS ? el("span", { class: "badge warn" }, "ESS · reconstructed affinities") : el("span", { class: "badge" }, "CSES · declared affinities"),
        el("span", { class: "badge" }, regimeLabel[md.regime] || "–"),
        md.rule_family ? el("span", { class: "badge" }, cap(md.rule_family) + " rule") : null,
        md.effective_magnitude ? el("span", { class: "badge" }, "Effective magnitude " + Number(md.effective_magnitude).toFixed(1)) : null,
        isESS ? null : el("span", { class: "badge" }, md.main_sample ? "Main sample" : "Pure presidential, evaluated separately"),
        cx.respondents_rounded_to_ten ? el("span", { class: "badge" }, "≈ " + cx.respondents_rounded_to_ten.toLocaleString("en-GB") + (isESS ? " partisans" : " respondents")) : null),
      crossLinks.length ? el("p", { class: "xlinks" }, ...crossLinks) : null,
      isESS ? el("div", { class: "warnbox" }, el("strong", null, "Reconstructed affinities. "),
        "In the ESS, affinities for parties other than a respondent's closest party are reconstructed from the parties' profiles, not declared, and absolute levels of representation are not identified. They are published with a warning: " + md.warning.charAt(0).toUpperCase() + md.warning.slice(1)) : null);

    // ---------- controls: eta and kappa sliders ----------
    const ctl = el("div", { class: "paramsbar" });
    let redraw = () => {};
    if (etas.length) {
      const etaIn = el("input", { type: "range", min: 0, max: etas.length - 1, step: 1, value: iEta, "aria-label": "Curvature η" });
      const kapIn = el("input", { type: "range", min: kap.lower_5th, max: kap.upper_95th, step: 0.002, value: kappa, "aria-label": "Net governance costs κ" });
      const etaVal = el("output", { class: "pval" }), kapVal = el("output", { class: "pval" });
      const pos = (i) => (100 * i / (etas.length - 1));
      const iOf = (v) => { let b = 0; etas.forEach((e, i) => { if (Math.abs(e - v) < Math.abs(etas[b] - v)) b = i; }); return b; };
      const kpos = (v) => (100 * (v - kap.lower_5th) / (kap.upper_95th - kap.lower_5th));
      const etaTicks = el("div", { class: "ticks" },
        el("span", { class: "band", style: `left:${pos(iOf(0.52))}%;width:${pos(iOf(0.93)) - pos(iOf(0.52))}%` }),
        ...[[0.52, "0.52"], [ETA_REF, "0.74"], [0.93, "0.93"], [-0.5, "−0.5"], [0, "0"], [1.5, "1.5"], [2, "2"]].map(([v, t]) =>
          el("span", { class: "tick" + (v === ETA_REF ? " main" : "") + (pos(iOf(v)) < 1 ? " first" : pos(iOf(v)) > 99 ? " last" : ""), style: `left:${pos(iOf(v))}%` }, t)));
      const kapTicks = el("div", { class: "ticks" },
        ...[[kap.lower_5th, kap.lower_5th.toFixed(2).replace("-", "−") + " (net benefits)"], [0, "0"], [kap.upper_95th, kap.upper_95th.toFixed(2) + " (net costs)"]].map(([v, t]) =>
          el("span", { class: "tick" + (v === 0 ? " main" : "") + (kpos(v) < 1 ? " first" : kpos(v) > 99 ? " last" : ""), style: `left:${kpos(v)}%` }, t)));
      const reset = el("button", { type: "button", class: "chipbtn" }, "Paper estimate: η = 0.74, κ = 0");
      const show = () => {
        etaVal.textContent = "η = " + (near(eta(), ETA_REF) ? "0.736" : eta().toFixed(2));
        kapVal.textContent = "κ = " + (kappa === 0 ? "0" : kappa.toFixed(3).replace("-", "−"));
        reset.disabled = atRef();
      };
      etaIn.addEventListener("input", () => { iEta = +etaIn.value; show(); redraw(); syncURL(); });
      kapIn.addEventListener("input", () => {
        let v = +kapIn.value;
        for (const s of [0, kap.lower_5th, kap.upper_95th]) if (Math.abs(v - s) < 0.004) v = s;
        kappa = Math.abs(v) < 1e-12 ? 0 : v; show(); redraw(); syncURL();
      });
      reset.addEventListener("click", () => { iEta = iOf(ETA_REF); kappa = 0; etaIn.value = iEta; kapIn.value = 0; show(); redraw(); syncURL(); });
      show();
      ctl.append(
        el("div", { class: "pgroup" }, el("div", { class: "plabel" }, el("strong", null, "Curvature of utility "), etaVal, el("span", { class: "note" }, " shaded: 95% set")), etaIn, etaTicks),
        el("div", { class: "pgroup" }, el("div", { class: "plabel" }, el("strong", null, "Net governance costs "), kapVal, el("span", { class: "note" }, " within its one-sided 95% bounds")), kapIn, kapTicks),
        el("div", { class: "preset" }, reset));
    }

    // ---------- gauge (CSES, absolute affinities) ----------
    let gaugeBox = null;
    const tiles = el("div", { class: "grid4" }), gaugeInner = el("div", { class: "gauge" }), cmpLine = el("p", { class: "cmpline" });
    const nz = (v) => (Math.abs(v) < 5e-7 ? 0 : v);
    let sel; // menu of the executives section, defined below
    function drawGauge() {
      tiles.replaceChildren(); gaugeInner.replaceChildren(); cmpLine.replaceChildren();
      const r = rowOf(absRows);
      if (!r) { gaugeInner.append(el("p", { class: "note" }, "Not available for this election.")); return; }
      const o = optAt(r, kappa);
      const Wa = Wof(r.a[0], r.a[1], kappa);
      if (o.na || Wa === null) { gaugeInner.append(el("p", { class: "note" }, o.na || "The dispersion of the actual executive is unavailable, so its welfare is defined only at κ = 0.")); return; }
      const Wo = Wof(o.R, o.Q, kappa);
      const ce = (W) => invU(r.iv, W);
      const L = { real: ce(Wa), opt: ce(Wo), star: ce(r.z ? r.z[0] : Wo), pot: ce(r.pi) };
      if (Object.values(L).some((v) => v === null)) { gaugeInner.append(el("p", { class: "note" }, "At these values, net welfare lies outside the range in which it converts into a represented share.")); return; }
      const alloc = nz(L.opt - L.real), gov = nz(L.star - L.opt), supply = nz(1 - L.pot), conflict = nz(L.pot - L.star);
      const govOn = kappa !== 0;
      tiles.className = govOn ? "grid5" : "grid4";
      tiles.append(
        stat(govOn ? "Realised welfare" : "Realised representation", fmt(L.real, 2), govOn ? "with the actual executive, net of governance" : "with the actual executive"),
        stat("Allocation loss", fmt(alloc, 3), "the actual executive falls short of the optimal one"),
        ...(govOn ? [stat(gov >= 0 ? "Governance loss" : "Governance gain", fmt(Math.abs(gov), 3), gov >= 0 ? "governance costs at the optimum" : "net benefits of sharing at the optimum")] : []),
        stat("Supply loss", fmt(supply, 3), "no party on offer fully represents citizens"),
        stat("Conflict loss", fmt(conflict, 3), "citizens must share one executive"));
      const segs = [["Realised " + (govOn ? "welfare" : "representation"), L.real, "var(--s-realised)", ""], ["Allocation loss", alloc, "var(--s-alloc)", ""]];
      if (govOn && gov > 0) segs.push(["Governance loss", gov, "var(--s-gov)", ""]);
      segs.push(["Supply loss", supply, "var(--s-supply)", ""], ["Conflict loss", conflict, "var(--s-conflict)", ""]);
      const total = segs.reduce((t, s) => t + Math.max(0, s[1]), 0), scale = Math.max(1, total);
      const bar = el("div", { class: "bar" });
      for (const [lab, v, col] of segs) { if (v <= 1e-9) continue; const s = el("div", { style: `width:${100 * v / scale}%;background:${col}` }); tipOn(s, `${lab}: <b>${fmt(v, 3)}</b>`); bar.append(s); }
      const wrap = el("div", { class: "barwrap" }, bar, scale > 1 ? el("span", { class: "fullmark", style: `left:${100 / scale}%` }) : null);
      gaugeInner.append(wrap, el("div", { class: "scale", style: scale > 1 ? `width:${100 / scale}%` : "" }, ...[0, 0.25, 0.5, 0.75, 1].map((x) => el("span", null, x.toFixed(2)))),
        el("div", { class: "legend" }, ...segs.map(([lab, v, col]) => el("span", null, el("i", { style: `background:${col}` }), `${lab} ${fmt(Math.max(0, v), lab.endsWith("loss") ? 3 : 2)}`)),
          govOn && gov < 0 ? el("span", null, `Governance gain ${fmt(-gov, 3)}: welfare above the representation it rests on`) : null));
      // compare with the relative optimum shown below
      const rr = rowOf(relRows), orel = rr ? optAt(rr, kappa) : { na: true };
      if (!orel.na) {
        const mapA = byOrder(o.posts), mapR = byOrder(orel.posts);
        const ch = order.filter((pid) => (mapA[pid] || 0) !== (mapR[pid] || 0)).map((pid) => `${nameOf[pid] || pid} ${mapA[pid] || 0} instead of ${mapR[pid] || 0}`);
        const moved = order.reduce((t, pid) => t + Math.abs((mapA[pid] || 0) - (mapR[pid] || 0)), 0) / 2;
        if (moved === 0) cmpLine.append("The optimal executive is the same in absolute and in relative affinities: it is the one shown below.");
        else {
          const b = el("button", { type: "button", class: "linkbtn" }, "Show it below");
          b.addEventListener("click", () => { sel.value = "abs"; drawExec(); $("#execs").scrollIntoView({ behavior: "smooth", block: "start" }); });
          cmpLine.append(`In absolute affinities, the optimal executive differs from the relative optimum shown below by ${moved} post${moved > 1 ? "s" : ""} (${ch.join(", ")}). `, b);
        }
      }
    }
    if (!isESS) {
      gaugeBox = el("div", { class: "card", style: "margin-top:18px" },
        el("div", { class: "gaugehead" }, el("strong", null, "From full representation to the executive actually formed")),
        el("p", { class: "note", style: "margin:6px 0 0" }, "How much representation citizens obtain from the executive actually formed, and why it is not higher. Absolute affinities: they account for how highly citizens rate the parties on offer."),
        tiles, gaugeInner, cmpLine,
        el("p", { class: "note", style: "margin:10px 0 0" }, el("strong", null, "1 = the whole executive held by a party the citizen rates 10/10. "),
          "Each figure is a certainty equivalent: the represented share which, enjoyed equally by all citizens, would yield the same total welfare. The parts add up to 1, or to 1 plus the governance gain when sharing power has net benefits (κ < 0). With governance costs (κ ≠ 0), the allocation loss is measured against the optimal executive at that κ, and the governance loss is what governance costs take from the best executive. Absolute affinities reflect both party evaluations and respondents' use of the rating scale: compare across countries with care, especially the supply loss."));
    }

    // ---------- actual and optimal executives (relative affinities) ----------
    const OPTS = [["grid", "Optimal executive at the selected η and κ"]];
    if (!isESS && absRows) OPTS.push(["abs", "Absolute affinities, at the selected η and κ"]);
    if (P.some((p) => p.fixed_party_count_optimum_posts !== null && p.fixed_party_count_optimum_posts !== undefined)) OPTS.push(["fixed_party_count_optimum_posts", "With the actual number of parties (η = 0.74, κ = 0)"]);
    if (P.some((p) => p.declared_vote_reweighted_optimum_posts !== null && p.declared_vote_reweighted_optimum_posts !== undefined)) OPTS.push(["declared_vote_reweighted_optimum_posts", "Respondents reweighted by recalled vote (η = 0.74, κ = 0)"]);
    sel = el("select", { "aria-label": "Optimal executive" }, ...OPTS.map(([k, l]) => el("option", { value: k }, l)));
    const relStats = el("div", { class: "grid2 relstats" });
    const execNote = el("p", { class: "note execnote" });
    const allocBody = el("tbody");
    const LR = ["#b2182b", "#d6604d", "#e3866a", "#c98fa6", "#9a8cc4", "#6f9bd0", "#4a86c5", "#2c6aa8", "#174a7c"];
    const colorOf = {};
    const placed = P.filter((p) => p.left_right !== null && p.left_right !== undefined);
    // colour mixes the party's rank and its position on the 0-10 scale, so that colours stay distinct and comparable across elections
    placed.forEach((p, i) => { const t = 0.5 * (i / Math.max(1, placed.length - 1)) + 0.5 * Math.max(0, Math.min(1, p.left_right / 10)); colorOf[p.id] = LR[Math.round(t * (LR.length - 1))]; });
    P.forEach((p) => { if (!colorOf[p.id]) colorOf[p.id] = "#9a968c"; });
    const lightText = (hex) => { const n = parseInt(hex.slice(1), 16); const r = n >> 16, g = (n >> 8) & 255, b2 = n & 255; return (0.299 * r + 0.587 * g + 0.114 * b2) < 150; };
    const pipe = el("div", { class: "pipe" });
    function optimalPosts() {
      const k = sel.value;
      if (k === "grid" || k === "abs") {
        const r = rowOf(k === "abs" ? absRows : relRows);
        if (!r) {
          if (k === "grid" && atRef()) return { posts: Object.fromEntries(P.map((p) => [String(p.id), p.optimum_posts])) };
          return { na: "Not available for this election." };
        }
        const o = optAt(r, kappa);
        if (o.na) return { na: o.na };
        return { posts: byOrder(o.posts), r, o };
      }
      return { posts: Object.fromEntries(P.map((p) => [String(p.id), p[k]])) };
    }
    function drawExec() {
      const OP = optimalPosts();
      const opt = (p) => (OP.posts ? OP.posts[String(p.id)] : null);
      // relative allocation loss at the selected eta and kappa (option B)
      relStats.replaceChildren();
      const rr = rowOf(relRows);
      let lossTxt = "–", lossSub = "", rankTxt = "–", rankSub = "";
      if (rr) {
        const o = optAt(rr, kappa), Wa = Wof(rr.a[0], rr.a[1], kappa);
        if (!o.na && Wa !== null) {
          const a = invU(rr.iv, Wa), b = invU(rr.iv, Wof(o.R, o.Q, kappa));
          if (a !== null && b !== null) lossTxt = fmt(nz(b - a), 3);
        }
      } else if (atRef()) lossTxt = fmt(d.relative_loss.certainty_equivalent_loss, 3);
      lossSub = `relative affinities, η = ${near(eta(), ETA_REF) ? "0.74" : eta().toFixed(2)}, κ = ${kappa === 0 ? "0" : kappa.toFixed(3).replace("-", "−")}` + (atRef() && !isESS ? " (Section 6)" : "");
      if (atRef()) {
        const rk = isESS ? d.relative_loss.ess_rank : d.relative_loss.main_sample_rank;
        rankTxt = rk ? `${rk} / ${isESS ? 196 : 146}` : "–";
        rankSub = isESS ? "among the 196 ESS contexts (1 = largest loss)" : (md.main_sample ? "in the main sample (1 = largest loss)" : "pure presidential elections are not ranked");
      } else { rankSub = "ranks are given at the paper estimate (η = 0.74, κ = 0)"; }
      relStats.append(stat("Allocation loss", lossTxt, lossSub), stat("Rank", rankTxt, rankSub));
      execNote.textContent = OP.na ? "No certified optimum at these values: " + OP.na : "";
      // table
      const ta = P.reduce((s, p) => s + (p.actual_posts || 0), 0), tc = P.reduce((s, p) => s + (opt(p) || 0), 0);
      allocBody.replaceChildren();
      const posts = (n, t) => (n === null || n === undefined) ? "–" : `${n} (${pct(t ? n / t : 0)})`;
      for (const p of P) {
        const o = OP.posts ? (opt(p) || 0) : null;
        allocBody.append(el("tr", null,
          el("td", null, el("strong", null, p.short_name || p.name), el("div", { class: "note" }, p.short_name ? p.name : "")),
          el("td", { class: "num" }, p.first_preference_masked ? "–" : pct(p.first_preference_share)),
          el("td", { class: "num" }, pct(p.official_vote_share)),
          el("td", { class: "num" }, pct(p.official_seat_share)),
          el("td", { class: "num" }, posts(p.actual_posts || 0, ta)),
          el("td", { class: "num" + (o !== null && o !== (p.actual_posts || 0) ? " chg" : "") }, o === null ? "–" : posts(o, tc))));
      }
      // pipeline
      const postsTot = cx.partisan_posts || ta;
      const cols = [
        ["First preferences", P.map((p) => p.first_preference_masked ? null : p.first_preference_share)],
        ["Votes", P.map((p) => p.official_vote_share)],
        ["Seats", P.map((p) => p.official_seat_share)],
        ["Actual executive", P.map((p) => (p.actual_posts || 0) / postsTot)],
        ["Optimal executive", P.map((p) => (OP.posts && tc ? (opt(p) || 0) / tc : null))],
      ];
      pipe.replaceChildren();
      cols.forEach(([lab, sh], ci) => {
        const col = el("div", { class: "pcol" + (ci === 4 ? " opt" : "") });
        const stack = el("div", { class: "stack" });
        let sum = 0;
        P.forEach((p, i) => {
          const v = sh[i]; if (!v || v <= 0) return; sum += v;
          const c = colorOf[p.id];
          const seg = el("div", { style: `height:${100 * v}%;background:${c};color:${lightText(c) ? "#fff" : "#1c1c1a"}` }, v >= 0.07 ? (p.short_name || p.name) : "");
          tipOn(seg, `${lab}<br><b>${p.short_name || p.name}</b>: ${pct(v, 1)}` + (ci >= 3 ? ` (${ci === 3 ? p.actual_posts : opt(p)} posts)` : ""));
          stack.append(seg);
        });
        if (ci === 4 && !OP.posts) stack.append(el("div", { class: "other", style: "height:100%" }, "n/a"));
        else if (sum < 0.995) {
          const seg = el("div", { class: "other", style: `height:${100 * (1 - sum)}%` }, (1 - sum) >= 0.07 ? "Other" : "");
          tipOn(seg, `${lab}<br>Parties outside the rated universe, or not reported: ${pct(1 - sum, 1)}`);
          stack.append(seg);
        }
        col.append(stack, el("div", { class: "plab" }, lab));
        pipe.append(col);
      });
    }
    sel.addEventListener("change", drawExec);
    const pipeLegend = el("div", { class: "legend" }, ...P.map((p) => el("span", null, el("i", { style: `background:${colorOf[p.id]}` }), p.short_name || p.name)),
      el("span", null, el("i", { class: "otherswatch" }), "Other / not covered"));
    const allocBox = el("div", null,
      el("h2", { id: "execs" }, "Actual and optimal executives given the existing party supply"),
      el("p", { class: "note" }, "How could the same posts be better divided among the parties on offer? In relative affinities, as in Section 6 of the paper: each citizen's most valued party is her reference. The optimal executive maximises citizens' welfare given how much they value every rated party, at the curvature and governance costs set above." + (isESS ? " In the ESS, these affinities are reconstructed." : "")),
      relStats,
      el("div", { class: "controls" }, el("label", null, "Optimal executive: ", sel)),
      execNote,
      el("div", { class: "card" }, pipe, pipeLegend,
        el("p", { class: "note", style: "margin:8px 0 0" }, (isESS ? "From closest parties to posts: shares of anchored partisans by closest party, " : "From first preferences to posts: parties' shares of first preferences (declared closest party), ") + "of official votes and seats, and of partisan posts in the actual and the optimal executive. Parties are coloured from left (red) to right (blue).")),
      el("details", { class: "posts" }, el("summary", null, "Posts by party (table)"),
        el("div", { class: "tablewrap" }, el("table", { class: "alloc" },
          el("thead", null, el("tr", null, el("th", null, "Party"), el("th", { class: "num" }, isESS ? "Closest" : "First pref."), el("th", { class: "num" }, "Votes"), el("th", { class: "num" }, "Seats"), el("th", { class: "num" }, "Posts, actual"), el("th", { class: "num" }, "Posts, optimal"))),
          allocBody)),
        el("p", { class: "note" }, "Posts: number of partisan posts, and share of the executive's partisan posts in brackets. Bold: the optimal executive gives the party a different number of posts.")));

    // ---------- presidential ----------
    let presBox = null;
    if (d.presidential) {
      const pr = d.presidential;
      presBox = el("div", { class: "card", style: "margin-top:16px" }, el("h3", { style: "margin-top:0" }, "Presidential election"),
        el("dl", { class: "kv" },
          el("dt", null, "Winning candidate's party"), el("dd", null, nameOf[String(pr.winning_candidate_party)] || "–"),
          el("dt", null, "Leading candidate, first round"), el("dd", null, nameOf[String(pr.first_round_leading_candidate_party)] || "–"),
          el("dt", null, "Welfare-best single party"), el("dd", null, nameOf[String(pr.best_single_party)] || "–"),
          el("dt", null, "Same, reweighted by recalled vote"), el("dd", null, nameOf[String(pr.best_single_party_reweighted)] || "–")));
    }

    // ---------- affinity matrix (relative) ----------
    const matBox = el("div", null, el("h2", null, "Who values whom"));
    const E0 = (G && G.electorates) || d.electorates || [];
    if (d.electorate_availability && d.electorate_availability.available === false && !E0.length) matBox.append(el("p", { class: "note" }, d.electorate_availability.reason || "Unavailable."));
    else {
      const t = el("table", { class: "heat" });
      t.append(el("thead", null, el("tr", null, el("th", { class: "row" }, (isESS ? "Partisans of" : "Supporters of") + " ↓ / affinity for →"), el("th", null, "Share"), ...P.map((p) => el("th", { title: p.name }, p.short_name || p.name)))));
      const tb = el("tbody");
      const ord = Object.fromEntries(P.map((p, i) => [String(p.id), i]));
      const E = [...E0].sort((a, b) => (ord[String(a.anchor_party_id)] ?? 99) - (ord[String(b.anchor_party_id)] ?? 99));
      for (const e of E) {
        const isNone = e.anchor_party_id === null || e.anchor_party_id === undefined || /no declared/i.test(e.name || "");
        const cells = P.map((p) => {
          const c = (e.affinities || []).find((a) => String(a.party_id) === String(p.id));
          if (!c || c.masked || c.mean_relative_affinity === null || c.mean_relative_affinity === undefined) {
            const td = el("td", { class: "masked" }, "–"); tipOn(td, "Masked: fewer than ten respondents support this cell."); return td;
          }
          const v = c.mean_relative_affinity;
          const td = el("td", { style: `background:color-mix(in oklab, var(--heat-hi) ${Math.round(100 * Math.max(0, Math.min(1, v)))}%, var(--heat-lo));color:${v > 0.55 ? "#fff" : "var(--ink)"}` }, v.toFixed(2));
          tipOn(td, `${isNone ? "Respondents without a declared closest party" : `Supporters of <b>${nameOf[String(e.anchor_party_id)] || e.name}</b>`} give <b>${p.short_name || p.name}</b> a mean relative affinity of <b>${v.toFixed(2)}</b>`);
          return td;
        });
        tb.append(el("tr", { class: isNone ? "nonepart" : "" }, el("th", { class: "row" }, isNone ? "No declared closest party" : (nameOf[String(e.anchor_party_id)] || e.name)),
          el("td", { class: e.share_masked ? "masked" : "", style: "color:var(--ink-2)" }, e.share_masked ? "–" : pct(e.sample_share)), ...cells));
      }
      t.append(tb);
      matBox.append(el("p", { class: "note" }, (isESS
        ? "Mean reconstructed affinity of each party's anchored partisans (rows) for each party (columns), relative to the anchor party (1). "
        : "Mean relative affinity of each party's supporters (rows) for each rated party (columns): 1 is the respondent's best-rated party, 0 a party she does not value or does not rate. ") +
        "Share: weight of each group in the sample. Hatched cells rest on fewer than ten respondents and are not shown."),
        el("div", { class: "tablewrap", style: "padding:8px" }, t));
    }

    redraw = () => { if (!isESS) drawGauge(); drawExec(); };
    redraw();
    root.replaceChildren(head, ...(etas.length ? [ctl] : []), ...(gaugeBox ? [gaugeBox] : []), allocBox, ...(presBox ? [presBox] : []), matBox);
    syncURL();
  }

  function stat(label, value, sub) {
    return el("div", { class: "card stat" }, el("div", { class: "label" }, label), el("div", { class: "value" }, value), el("div", { class: "sub" }, sub));
  }
  function pbar(v, mx, col, tipText) {
    const track = el("div", { class: "track" }, el("div", { class: "fill", style: `width:${100 * (v || 0) / mx}%;background:${col}` }));
    const row = el("div", { class: "pbar" }, track, el("span", { class: "n" }, v ?? "–"));
    tipOn(row, tipText);
    return row;
  }

  document.addEventListener("DOMContentLoaded", () => {
    initTheme();
    const page = document.body.dataset.page;
    const run = page === "index" ? initIndex : page === "election" ? initElection : null;
    if (run) run().catch((e) => { const c = $("#content") || document.body; c.append(el("p", { class: "note" }, "Could not load the data: " + e.message)); });
  });
})();
