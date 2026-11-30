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
    const [summary, meta] = await Promise.all([getJSON("data/summary.json"), getJSON("data/meta.json")]);
    const kept = summary.filter((r) => r.file);
    const excluded = summary.filter((r) => !r.retained);
    $("#n-kept").textContent = kept.length;
    $("#n-excl").textContent = excluded.length;
    $("#n-countries").textContent = new Set(kept.map((r) => r.iso3)).size;
    const years = kept.map((r) => +year(r.election_date)).filter(Boolean);
    $("#span").textContent = Math.min(...years) + "–" + Math.max(...years);

    const MEASURES = {
      loss_abs: { label: "Allocation loss", tip: "Allocation loss", kind: "loss", rank: "rank_abs", col: "var(--s-alloc)" },
      supply: { label: "Supply loss", tip: "Supply loss", kind: "loss", col: "var(--s-supply)" },
      conflict: { label: "Conflict loss", tip: "Conflict loss", kind: "loss", col: "var(--s-conflict)" },
      realised: { label: "Realised representation", tip: "Realised representation", kind: "level", col: "var(--s-realised)" },
    };
    const state = { q: "", regime: "all", sort: "country", dir: 1, iso: null, m: "loss_abs" };
    const tbody = $("#tbl tbody");
    const val = (r) => r[state.m];

    function render() {
      const M = MEASURES[state.m];
      const mx = Math.max(...kept.map((r) => val(r) || 0));
      $("#mhead").textContent = { loss_abs: "Allocation", conflict: "Conflict", supply: "Supply", realised: "Realised" }[state.m] + " ↕";
      let rows = kept.filter((r) =>
        (state.regime === "all" || r.regime === state.regime) &&
        (!state.iso || r.isonum === state.iso) &&
        (!state.q || (r.country + " " + year(r.election_date)).toLowerCase().includes(state.q)));
      const key = {
        country: (r) => r.country + r.election_date,
        date: (r) => r.election_date,
        measure: (r) => val(r) ?? -1,
        realised: (r) => r.realised,
      }[state.sort];
      rows.sort((a, b) => (key(a) > key(b) ? 1 : key(a) < key(b) ? -1 : 0) * state.dir);
      tbody.replaceChildren();
      if (!rows.length) { tbody.append(el("tr", null, el("td", { colspan: 7, class: "empty" }, "No election matches."))); return; }
      for (const r of rows) {
        const href = "election.html?id=" + encodeURIComponent(r.id);
        const v = val(r);
        const bar = el("div", { class: "minibar" }, el("span", { style: `width:${100 * (v || 0) / mx}%;background:${M.col}` }));
        const rk = M.rank && r[M.rank] ? `<br>Rank ${r[M.rank]} of 146 (1 = largest loss)` : (M.rank && !r.main_sample ? "<br>Pure presidential election, not ranked" : "");
        tipOn(bar, `${M.tip}: <b>${fmt(v)}</b>${rk}`);
        const g = el("div", { class: "minigauge" },
          ...[[r.realised, "var(--s-realised)"], [r.loss_abs, "var(--s-alloc)"], [r.supply, "var(--s-supply)"], [r.conflict, "var(--s-conflict)"]].map(([v, c]) => el("span", { style: `width:${100 * Math.max(0, v || 0)}%;background:${c}` })));
        tipOn(g, `Realised representation: <b>${fmt(r.realised, 2)}</b><br>Allocation loss: ${fmt(r.loss_abs)}<br>Supply loss: ${fmt(r.supply)}<br>Conflict loss: ${fmt(r.conflict)}`);
        const tr = el("tr", { class: "link", onclick: () => { location.href = href; } },
          el("td", null, el("a", { href }, r.country)),
          el("td", { class: "num" }, fmtDate(r.election_date)),
          el("td", null, regimeLabel[r.regime] || "–"),
          el("td", { class: "num" }, (r.n_actual ?? "–") + " → " + (r.n_opt_rel ?? "–")),
          el("td", { class: "num" }, fmt(v, M.kind === "level" ? 2 : 3)),
          el("td", null, bar),
          el("td", null, g));
        tbody.append(tr);
      }
      $("#count").textContent = rows.length + " of " + kept.length + " elections";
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
      const by = {};
      for (const r of kept) (by[r.isonum] = by[r.isonum] || []).push(r);
      const NS = "http://www.w3.org/2000/svg";
      const svg = document.createElementNS(NS, "svg");
      svg.setAttribute("viewBox", mp.world.join(" "));
      svg.setAttribute("role", "img");
      svg.setAttribute("aria-label", "World map of the countries in the atlas");
      const covered = [];
      for (const c of mp.countries) {
        const p = document.createElementNS(NS, "path");
        p.setAttribute("d", c.d); p.setAttribute("class", "c");
        const key = c.id || c.name;
        const rows = by[key];
        if (rows) {
          p.classList.add("has"); p.dataset.iso = key;
          p.setAttribute("tabindex", "0");
          const name = rows[0].country;
          p.addEventListener("click", () => selectCountry(key, name, true));
          p.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); selectCountry(key, name, true); } });
          covered.push([p, rows]);
        }
        svg.append(p);
      }
      covered.forEach(([p]) => svg.append(p));
      $("#map").append(svg);
      paintMap = () => {
        const M = MEASURES[state.m];
        const mean = (rows) => { const a = rows.map(val).filter((x) => x !== null && x !== undefined); return a.length ? a.reduce((s, x) => s + x, 0) / a.length : null; };
        const ms = covered.map(([, rows]) => mean(rows)).filter((x) => x !== null);
        const lo = Math.floor(Math.min(...ms) * 20) / 20;
        const hi = Math.ceil(Math.max(...ms) * 20) / 20;
        $("#lo").textContent = lo.toFixed(2);
        $("#hi").textContent = hi.toFixed(2);
        $("#maptitle").textContent = `Country mean of the ${M.tip.toLowerCase()}. Click a country to list its elections.`;
        for (const [p, rows] of covered) {
          const m = mean(rows);
          const t = m === null ? 0 : Math.max(0, Math.min(1, (m - lo) / (hi - lo)));
          p.setAttribute("style", `fill:color-mix(in oklab, var(--heat-hi) ${(18 + 82 * t).toFixed(0)}%, var(--heat-lo))`);
          const name = rows[0].country;
          const ys = rows.map((r) => +year(r.election_date)).sort((a, b) => a - b);
          p.setAttribute("aria-label", `${name}: ${rows.length} elections, mean ${M.label.toLowerCase()} ${fmt(m, M.kind === "level" ? 2 : 3)}`);
          tipOn(p, `<b>${name}</b><br>${rows.length} election${rows.length > 1 ? "s" : ""}, ${ys[0]}${ys.length > 1 ? "–" + ys[ys.length - 1] : ""}<br>${M.tip}, mean: <b>${fmt(m, M.kind === "level" ? 2 : 3)}</b>`);
        }
      };
      const views = { world: mp.world, europe: mp.europe };
      document.querySelectorAll("#mapview button").forEach((b) => b.addEventListener("click", () => {
        document.querySelectorAll("#mapview button").forEach((x) => x.setAttribute("aria-pressed", "false"));
        b.setAttribute("aria-pressed", "true");
        svg.setAttribute("viewBox", views[b.dataset.v].join(" "));
      }));
    } catch (e) { if ($(".mapcard")) $(".mapcard").hidden = true; }
    const msel = $("#measure");
    if (msel) {
      msel.replaceChildren(...Object.entries(MEASURES).map(([k, M]) => el("option", { value: k }, M.label)));
      msel.addEventListener("change", () => { state.m = msel.value; paintMap(); render(); });
    }
    paintMap();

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
    render();

    const etb = $("#excl tbody");
    excluded.sort((a, b) => (a.country + a.election_date > b.country + b.election_date ? 1 : -1));
    for (const r of excluded) etb.append(el("tr", null,
      el("td", null, r.country), el("td", { class: "num" }, fmtDate(r.election_date)),
      el("td", null, regimeLabel[r.regime] || "–"), el("td", null, cap(r.exclusion_reason))));
  }

  // ---------- election page ----------
  async function initElection() {
    const id = new URLSearchParams(location.search).get("id");
    const [summary, meta] = await Promise.all([getJSON("data/summary.json"), getJSON("data/meta.json")]);
    const row = summary.find((r) => r.id === id && r.file);
    const root = $("#content");
    if (!row) { root.replaceChildren(el("p", null, "Election not found. ", el("a", { href: "index.html" }, "Back to the list."))); return; }
    const d = await getJSON("data/" + row.file);
    const md = d.metadata, cx = d.context, P = d.parties;
    document.title = `${md.country} ${year(md.election_date)} · Atlas of executive representation`;
    const nameOf = Object.fromEntries(P.map((p) => [String(p.id), p.short_name || p.name]));
    const kap = meta.kappa;

    // header: back link, previous / next election of the same country, and the country's timeline
    function countryNav() {
      const same = summary.filter((r) => r.file && r.iso3 === row.iso3 && (r.source || "CSES") === (row.source || "CSES"))
        .sort((a, b) => (a.election_date > b.election_date ? 1 : -1));
      const i = same.findIndex((r) => r.id === row.id);
      const href = (r) => "election.html?id=" + encodeURIComponent(r.id);
      const prev = i > 0 ? same[i - 1] : null, next = i < same.length - 1 ? same[i + 1] : null;
      const arrow = (r, dir) => r
        ? el("a", { class: "navarrow", href: href(r), title: `${dir === "prev" ? "Previous" : "Next"} election: ${fmtDate(r.election_date)}`, "aria-label": `${dir === "prev" ? "Previous" : "Next"} election in ${r.country}` }, dir === "prev" ? "←" : "→")
        : el("span", { class: "navarrow off", "aria-hidden": "true" }, dir === "prev" ? "←" : "→");
      const yCount = {}; same.forEach((r) => { const y = year(r.election_date); yCount[y] = (yCount[y] || 0) + 1; });
      const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
      const lab = (r) => { const y = year(r.election_date); return yCount[y] > 1 ? MON[+r.election_date.slice(5, 7) - 1] + " " + y : y; };
      const chips = el("span", { class: "yearchips" }, ...same.map((r) => r.id === row.id
        ? el("span", { class: "yc cur", "aria-current": "page" }, lab(r))
        : el("a", { class: "yc", href: href(r), title: fmtDate(r.election_date) }, lab(r))));
      document.addEventListener("keydown", (e) => {
        if (e.target.closest && e.target.closest("input,select,textarea")) return;
        if (e.key === "ArrowLeft" && prev) location.href = href(prev);
        if (e.key === "ArrowRight" && next) location.href = href(next);
      });
      return el("div", { class: "cnav" },
        el("a", { class: "note", href: "index.html" }, "← All elections"),
        el("span", { class: "cnav-r" }, arrow(prev, "prev"), chips, arrow(next, "next")));
    }
    const head = el("div", null,
      countryNav(),
      el("h1", null, `${md.country}, ${fmtDate(md.election_date)}`),
      el("p", { class: "lede" },
        (cx.cabinet_name && !/^WHOGOV/i.test(cx.cabinet_name)) ? `Executive formed after the election: cabinet ${cx.cabinet_name}` + (cx.cabinet_start ? `, from ${fmtDate(cx.cabinet_start)}` : "") + `, ${cx.partisan_posts} partisan posts.` : `Executive formed after the election: ${cx.partisan_posts} partisan posts` + (md.regime === "presidential" ? " in the president's first cabinet." : ".")),
      el("div", { class: "badges" },
        el("span", { class: "badge" }, regimeLabel[md.regime] || "–"),
        md.rule_family ? el("span", { class: "badge" }, cap(md.rule_family) + " rule") : null,
        md.effective_magnitude ? el("span", { class: "badge" }, "Effective magnitude " + Number(md.effective_magnitude).toFixed(1)) : null,
        el("span", { class: "badge" }, md.main_sample ? "Main sample" : "Pure presidential, evaluated separately"),
        cx.respondents_rounded_to_ten ? el("span", { class: "badge" }, "≈ " + cx.respondents_rounded_to_ten.toLocaleString("en-GB") + " respondents") : null));

    // ---------- representation and its losses: one gauge, two bases ----------
    const rl = d.relative_loss;
    const chn = rl.conversion_chain || null;
    const isRef = (e) => Math.abs(e - meta.eta) < 1e-6;
    const lv = (g, q) => { const x = g && g.levels.find((l) => l.quantity === q); return x ? x.certainty_equivalent : null; };
    const etas = d.gauges_absolute.map((g) => g.eta);
    let etaSel = etas.find(isRef) ?? etas[0];
    let basis = "abs";
    const BASES = {
      abs: { label: "Absolute affinities", desc: "How much representation citizens obtain from the executive actually formed, and why it is not higher. Absolute affinities: they account for how highly citizens rate the parties on offer.", anchor: "1 = the whole executive held by a party the citizen rates 10/10." },
      rel: { label: "Relative affinities (Section 6)", desc: "Takes each citizen's most valued party on offer as her reference for full representation, as in Section 6 of the paper.", anchor: "1 = the whole executive held by the citizen's own most valued party." },
    };
    const basisSeg = el("div", { class: "seg", role: "group", "aria-label": "Affinities" });
    const etaSeg = el("div", { class: "seg", role: "group", "aria-label": "Curvature" });
    const pressOnly = (seg, b) => { seg.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", "false")); b.setAttribute("aria-pressed", "true"); };
    for (const k of ["abs", "rel"]) {
      const b = el("button", { type: "button", "aria-pressed": String(k === basis) }, BASES[k].label);
      b.addEventListener("click", () => { basis = k; pressOnly(basisSeg, b); drawLevels(); });
      basisSeg.append(b);
    }
    for (const e of etas) {
      const b = el("button", { "aria-pressed": String(e === etaSel), type: "button" }, "η = " + (isRef(e) ? "0.74 (estimate)" : e.toFixed(2)));
      b.addEventListener("click", () => { etaSel = e; pressOnly(etaSeg, b); drawLevels(); });
      etaSeg.append(b);
    }
    const tiles = el("div", { class: "grid4" });
    const gaugeInner = el("div", { class: "gauge" });
    const basisDesc = el("p", { class: "note", style: "margin:8px 0 0" });
    const unitNote = el("p", { class: "note", style: "margin:10px 0 0" });
    const cmpLine = el("p", { class: "cmpline" });
    const PAIRS = { low: ["optimum_eta_low_posts", "absolute_optimum_eta_low_posts"], ref: ["optimum_posts", "absolute_optimum_posts"], high: ["optimum_eta_high_posts", "absolute_optimum_eta_high_posts"] };
    const pairFor = (e) => PAIRS[isRef(e) ? "ref" : e < meta.eta ? "low" : "high"];
    function optDiff(kr, ka) {
      if (!P.some((p) => p[ka] !== null && p[ka] !== undefined) || !P.some((p) => p[kr] !== null && p[kr] !== undefined)) return null;
      const ch = P.filter((p) => (p[kr] || 0) !== (p[ka] || 0)).map((p) => `${p.short_name || p.name} ${p[ka] || 0} instead of ${p[kr] || 0}`);
      const moved = P.reduce((t, p) => t + Math.abs((p[kr] || 0) - (p[ka] || 0)), 0) / 2;
      return { moved, ch };
    }
    const etaNote = el("span", { class: "note" });
    function levels() {
      if (basis === "rel") {
        const lr = rl.levels_relative || (chn ? { ce_actual: chn.ce_actual, ce_optimum: chn.ce_optimum, potential_relative: 1 } : null);
        if (!lr) return { na: "Levels in relative affinities are unavailable for this election; the allocation loss is " + fmt(rl.certainty_equivalent_loss) + "." };
        return { real: lr.ce_actual, best: lr.ce_optimum, pot: lr.potential_relative ?? 1, rank: md.main_sample ? rl.main_sample_rank : null };
      }
      const g = d.gauges_absolute.find((x) => x.eta === etaSel);
      if (!g || !g.optimum_available) return { na: (g && g.unavailable_reason) || "Unavailable." };
      return { real: lv(g, "realised_representation"), best: lv(g, "best_attainable_representation"), pot: lv(g, "supply_potential"), rank: isRef(etaSel) && md.main_sample ? row.rank_abs : null };
    }
    const nz = (v) => (Math.abs(v) < 5e-7 ? 0 : v);
    function drawLevels() {
      // relative levels are exported at the estimate only (until the relative grid): other η buttons are disabled, layout stays put
      etaSeg.querySelectorAll("button").forEach((b, i) => {
        const off = basis === "rel" && !isRef(etas[i]);
        b.disabled = off; b.title = off ? "Relative affinities: available at the estimate only" : "";
      });
      if (basis === "rel" && !isRef(etaSel)) { etaSel = etas.find(isRef); etaSeg.querySelectorAll("button").forEach((b, i) => b.setAttribute("aria-pressed", String(isRef(etas[i])))); }
      basisDesc.textContent = BASES[basis].desc;
      unitNote.replaceChildren(
        el("strong", null, BASES[basis].anchor), " Each figure is a certainty equivalent: the represented share which, enjoyed equally by all citizens, would yield the same total welfare. Realised representation and the three losses add up to 1.",
        ...(basis === "abs" ? [" Absolute affinities reflect both party evaluations and respondents' use of the rating scale: compare across countries with care, especially the supply loss."] : [" Each citizen's most valued party is her reference, so the supply of parties is not assessed. Where some citizens' most valued party lies outside the parties covered, a thin remainder appears before the conflict loss."]));
      const L = levels();
      tiles.replaceChildren(); gaugeInner.replaceChildren(); cmpLine.replaceChildren();
      if (basis === "abs") {
        const [kr, ka] = pairFor(etaSel);
        const df = optDiff(kr, ka);
        if (df) {
          const show = el("button", { type: "button", class: "linkbtn" }, "Show it below");
          show.addEventListener("click", () => { sel.value = ka; drawAlloc(); drawPipe(); $("#execs").scrollIntoView({ behavior: "smooth", block: "start" }); });
          cmpLine.append(df.moved === 0
            ? "The optimal executive is the same in absolute and in relative affinities: it is the one shown below."
            : `The optimal executive in absolute affinities differs from the relative optimum shown below by ${df.moved} post${df.moved > 1 ? "s" : ""} (${df.ch.join(", ")}). `, ...(df.moved === 0 ? [] : [show]));
        }
      }
      if (L.na) { gaugeInner.append(el("p", { class: "note" }, L.na)); return; }
      tiles.append(
        stat("Realised representation", fmt(L.real, 2), "with the actual executive"),
        stat("Allocation loss", fmt(nz(L.best - L.real), 3), "the actual executive falls short of the optimal one"),
        ...(basis === "abs" ? [stat("Supply loss", fmt(nz(1 - L.pot), 3), "no party on offer fully represents citizens")] : []),
        stat("Conflict loss", fmt(nz(L.pot - L.best), 3), "citizens must share one executive"));
      tiles.className = basis === "abs" ? "grid4" : "grid3";
      const segs = [
        ["Realised representation", L.real, "var(--s-realised)"],
        ["Allocation loss", L.best - L.real, "var(--s-alloc)"],
        [basis === "abs" ? "Supply loss" : "Most valued party outside the parties covered", 1 - L.pot, "var(--s-supply)"],
        ["Conflict loss", L.pot - L.best, "var(--s-conflict)"],
      ];
      const bar = el("div", { class: "bar" });
      for (const [lab, v, col] of segs) {
        if (v <= 1e-9) continue;
        const s = el("div", { style: `width:${100 * v}%;background:${col}` });
        tipOn(s, `${lab}: <b>${fmt(v, 3)}</b>`);
        bar.append(s);
      }
      gaugeInner.append(bar, el("div", { class: "scale" }, ...[0, 0.25, 0.5, 0.75, 1].map((x) => el("span", null, x.toFixed(2)))),
        el("div", { class: "legend" }, ...segs.filter(([lab]) => basis === "abs" || lab !== segs[2][0]).map(([lab, v, col]) => el("span", null, el("i", { style: `background:${col}` }), `${lab} ${fmt(Math.max(0, v), lab.endsWith("loss") ? 3 : 2)}`))));
    }
    const gaugeBox = el("div", { class: "card", style: "margin-top:18px" },
      el("div", { class: "gaugehead" }, el("strong", null, "From full representation to the executive actually formed")),
      el("div", { class: "gaugectl" }, etaSeg),
      basisDesc, tiles, gaugeInner, cmpLine, unitNote);

    // ---------- actual and optimal executives ----------
    const OPTS = [
      ["Relative affinities (Section 6)", [
        ["optimum_posts", "η = 0.74, κ = 0 (reference)"],
        ["optimum_eta_low_posts", "η = 0.52"],
        ["optimum_eta_high_posts", "η = 0.93"],
        ["fixed_party_count_optimum_posts", "With the actual number of parties"],
        ["declared_vote_reweighted_optimum_posts", "Respondents reweighted by recalled vote"]]],
      ["Absolute affinities", [
        ["absolute_optimum_posts", "η = 0.74, κ = 0", "optimum_posts"],
        ["absolute_optimum_eta_low_posts", "η = 0.52, κ = 0", "optimum_eta_low_posts"],
        ["absolute_optimum_eta_high_posts", "η = 0.93, κ = 0", "optimum_eta_high_posts"],
        ["optimum_kappa_lower_posts", `κ = ${kap.lower_5th.toFixed(2).replace("-", "−")}, net benefits of sharing (Section 7)`],
        ["optimum_kappa_upper_posts", `κ = ${kap.upper_95th.toFixed(2)}, upper bound on costs (Section 7)`],
        ["optimum_kappa_sensitivity_posts", `κ = ${kap.sensitivity_bound.toFixed(2)}, sensitivity bound (Section 7)`]]],
    ];
    const has = (k) => P.some((p) => p[k] !== null && p[k] !== undefined);
    const optLabel = (g, k, l, twin) => {
      let t = (g.startsWith("Absolute") ? "Absolute · " : "Relative · ") + l;
      if (twin) { const df = optDiff(twin, k); if (df && df.moved === 0) t += " (same as relative)"; }
      return t;
    };
    const sel = el("select", { "aria-label": "Optimal executive" },
      ...OPTS.map(([g, os]) => el("optgroup", { label: g }, ...os.filter(([k]) => has(k)).map(([k, l, twin]) => el("option", { value: k }, optLabel(g, k, l, twin))))));
    const allocBody = el("tbody");
    const totalPosts = (k) => P.reduce((s, p) => s + (p[k] || 0), 0);
    function drawAlloc() {
      const k = sel.value;
      const ta = totalPosts("actual_posts"), tc = totalPosts(k);
      const mx = Math.max(...P.map((p) => Math.max(p.actual_posts || 0, p[k] || 0)), 1);
      allocBody.replaceChildren();
      for (const p of P) {
        const posts = (n, t) => (n === null || n === undefined) ? "–" : `${n} (${pct(t ? n / t : 0)})`;
        const bars = [el("td", { class: "num" }, posts(p.actual_posts || 0, ta)), el("td", { class: "num" + ((p[k] || 0) !== (p.actual_posts || 0) ? " chg" : "") }, posts(p[k] || 0, tc))];
        allocBody.append(el("tr", null,
          el("td", null, el("strong", null, p.short_name || p.name), el("div", { class: "note" }, p.short_name ? p.name : "")),
          el("td", { class: "num" }, p.first_preference_masked ? "–" : pct(p.first_preference_share)),
          el("td", { class: "num" }, pct(p.official_vote_share)),
          el("td", { class: "num" }, pct(p.official_seat_share)),
          ...bars));
      }
    }
    // pipeline: first preferences -> votes -> seats -> actual posts -> optimal posts
    const LR = ["#b2182b", "#d6604d", "#e3866a", "#c98fa6", "#9a8cc4", "#6f9bd0", "#4a86c5", "#2c6aa8", "#174a7c"];
    const colorOf = {};
    P.forEach((p, i) => { colorOf[p.id] = LR[Math.round(i * (LR.length - 1) / Math.max(1, P.length - 1))]; });
    const lightText = (hex) => { const n = parseInt(hex.slice(1), 16); const r = n >> 16, g = (n >> 8) & 255, b2 = n & 255; return (0.299 * r + 0.587 * g + 0.114 * b2) < 150; };
    const pipe = el("div", { class: "pipe" });
    function drawPipe() {
      const k = sel.value;
      const postsTot = cx.partisan_posts || totalPosts("actual_posts");
      const optTot = totalPosts(k) || 1;
      const cols = [
        ["First preferences", P.map((p) => p.first_preference_masked ? null : p.first_preference_share)],
        ["Votes", P.map((p) => p.official_vote_share)],
        ["Seats", P.map((p) => p.official_seat_share)],
        ["Actual executive", P.map((p) => (p.actual_posts || 0) / postsTot)],
        ["Optimal executive", P.map((p) => (p[k] || 0) / optTot)],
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
          tipOn(seg, `${lab}<br><b>${p.short_name || p.name}</b>: ${pct(v, 1)}` + (ci >= 3 ? ` (${ci === 3 ? p.actual_posts : p[k]} posts)` : ""));
          stack.append(seg);
        });
        if (sum < 0.995) {
          const seg = el("div", { class: "other", style: `height:${100 * (1 - sum)}%` }, (1 - sum) >= 0.07 ? "Other" : "");
          tipOn(seg, `${lab}<br>Parties outside the rated universe, or not reported: ${pct(1 - sum, 1)}`);
          stack.append(seg);
        }
        col.append(stack, el("div", { class: "plab" }, lab));
        pipe.append(col);
      });
    }
    const pipeLegend = el("div", { class: "legend" }, ...P.map((p) => el("span", null, el("i", { style: `background:${colorOf[p.id]}` }), p.short_name || p.name)),
      el("span", null, el("i", { class: "otherswatch" }), "Other / not covered"));
    sel.addEventListener("change", () => { drawAlloc(); drawPipe(); });
    sel.value = has("optimum_posts") ? "optimum_posts" : sel.value;
    drawAlloc(); drawPipe(); drawLevels();
    const allocBox = el("div", null,
      el("h2", { id: "execs" }, "Actual and optimal executives given the existing party supply"),
      el("p", { class: "note" }, "How could the same posts be better divided among the parties on offer? In relative affinities, as in Section 6 of the paper: each citizen's most valued party is her reference. The optimal executive maximises citizens' welfare given how much they value every rated party. The menu shows how it changes with the curvature of utility and other choices, and gives the optima in absolute affinities, including those with the governance costs of Section 7."),
      el("div", { class: "grid2 relstats" },
        stat("Allocation loss", fmt(rl.certainty_equivalent_loss, 3), "relative affinities, η = 0.74, κ = 0 (Section 6)"),
        stat("Rank", md.main_sample && rl.main_sample_rank ? `${rl.main_sample_rank} / 146` : "–", md.main_sample ? "in the main sample (1 = largest loss)" : "pure presidential elections are not ranked")),
      el("div", { class: "controls" }, el("label", null, "Optimal executive: ", sel)),
      el("div", { class: "card" }, pipe, pipeLegend,
        el("p", { class: "note", style: "margin:8px 0 0" }, "From first preferences to posts: parties' shares of first preferences (declared closest party), of official votes and seats, and of partisan posts in the actual and the optimal executive. Parties are coloured from left (red) to right (blue).")),
      el("details", { class: "posts" }, el("summary", null, "Posts by party (table)"),
        el("div", { class: "tablewrap" }, el("table", { class: "alloc" },
          el("thead", null, el("tr", null, el("th", null, "Party"), el("th", { class: "num" }, "First pref."), el("th", { class: "num" }, "Votes"), el("th", { class: "num" }, "Seats"), el("th", { class: "num" }, "Posts, actual"), el("th", { class: "num" }, "Posts, optimal"))),
          allocBody)),
        el("p", { class: "note" }, "Posts: number of partisan posts, and share of the executive's partisan posts in brackets. Bold: the optimal executive gives the party a different number of posts.")));

    // governance
    const gv = d.governance;
    const govLines = [];
    if (gv.threshold_status && gv.threshold_status.startsWith("unavailable")) govLines.push("Governance thresholds are unavailable: " + gv.threshold_status.replace("unavailable: ", "") + ".");
    else {
      if (gv.actual_optimality_exists) govLines.push(`The actual executive becomes optimal for net governance costs κ ≥ ${fmt(gv.actual_optimality_threshold)}` + (gv.actual_optimality_interval_end ? ` and up to ${fmt(gv.actual_optimality_interval_end)}` : "") + ".");
      else govLines.push("No net governance cost κ ≥ 0 makes the actual executive optimal.");
      if (gv.single_party_threshold !== null && gv.single_party_threshold !== undefined) govLines.push(`The optimal executive becomes single-party for κ ≥ ${fmt(gv.single_party_threshold)}.`);
      govLines.push(`For comparison, the data bound κ above at ${kap.upper_95th.toFixed(3)} (and at ${kap.sensitivity_bound.toFixed(2)} under the sensitivity analysis).`);
    }
    const govBox = el("div", { class: "card" }, el("h3", { style: "margin-top:0" }, "Governance costs"),
      ...govLines.map((t) => el("p", { style: "margin:4px 0" }, t)),
      el("p", { class: "note" }, `Executive dispersion: ${fmt(gv.Q_actual)} for the actual executive, ${fmt(gv.Q_absolute_optimum)} for the optimum (absolute affinities).`));

    // conversion chain
    const ch = chn;
    const chainBox = ch ? chainCard(ch) : el("div", { class: "card" }, el("h3", { style: "margin-top:0" }, "Where the allocation loss arises"),
      el("p", { class: "note" }, md.regime === "presidential" ? "The decomposition along the conversion chain is reported for parliamentary and semi-presidential elections only." : "Not available: first preferences are missing for this election."));
    function chainCard(ch) {
    const chainItems = [["Overlap of constituencies", ch.overlap], ["Preferences → votes", ch.p_to_vote], ["Votes → seats", ch.vote_to_seat], ["Seats → government", ch.seat_to_government]];
    const span = Math.max(0.02, ...chainItems.map(([, v]) => Math.abs(v || 0)));
    const chainBox = el("div", { class: "card chain" }, el("h3", { style: "margin-top:0" }, "Where the allocation loss arises"),
      el("p", { class: "note", style: "margin-top:0" }, "Contributions to the allocation loss along the conversion of first preferences into posts, in relative affinities (Section 6 and Appendix E of the paper); negative values bring the allocation closer to the optimum."),
      ...chainItems.map(([lab, v]) => {
        const w = 50 * Math.abs(v || 0) / span, left = v >= 0 ? 50 : 50 - w;
        const axis = el("div", { class: "axis" }, el("div", { class: "zero", style: "left:50%" }),
          el("div", { class: "seg2", style: `left:${left}%;width:${w}%;background:${v >= 0 ? "var(--s-conflict)" : "var(--s-alloc)"}` }));
        return el("div", { class: "row" }, el("span", null, lab), axis, el("span", { class: "num", style: "text-align:right" }, fmt(v)));
      }),
      el("div", { class: "row" }, el("strong", null, "Allocation loss (relative)"), el("span"), el("strong", { style: "text-align:right" }, fmt(ch.total_loss))));
    return chainBox;
    }

    // presidential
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

    // affinity matrix
    const matBox = el("div", null, el("h2", null, "Who values whom"));
    if (!d.electorate_availability.available) matBox.append(el("p", { class: "note" }, d.electorate_availability.reason || "Unavailable."));
    else {
      const t = el("table", { class: "heat" });
      t.append(el("thead", null, el("tr", null, el("th", { class: "row" }, "Supporters of ↓ / rating of →"), el("th", null, "Share"), ...P.map((p) => el("th", { title: p.name }, p.short_name || p.name)))));
      const tb = el("tbody");
      const order = Object.fromEntries(P.map((p, i) => [String(p.id), i]));
      const E = [...d.electorates].sort((a, b) => (order[String(a.anchor_party_id)] ?? 99) - (order[String(b.anchor_party_id)] ?? 99));
      for (const e of E) {
        const cells = P.map((p) => {
          const c = e.affinities.find((a) => String(a.party_id) === String(p.id));
          if (!c || c.masked || c.mean_relative_affinity === null) {
            const td = el("td", { class: "masked" }, "–");
            tipOn(td, "Masked: fewer than ten ratings support this cell.");
            return td;
          }
          const v = c.mean_relative_affinity;
          const td = el("td", { style: `background:color-mix(in oklab, var(--heat-hi) ${Math.round(100 * v)}%, var(--heat-lo));color:${v > 0.55 ? "#fff" : "var(--ink)"}` }, v.toFixed(2));
          tipOn(td, `Supporters of <b>${nameOf[String(e.anchor_party_id)] || e.name}</b> give <b>${p.short_name || p.name}</b> a mean relative affinity of <b>${v.toFixed(2)}</b>`);
          return td;
        });
        tb.append(el("tr", null, el("th", { class: "row" }, nameOf[String(e.anchor_party_id)] || e.name),
          el("td", { class: e.share_masked ? "masked" : "", style: "color:var(--ink-2)" }, e.share_masked ? "–" : pct(e.sample_share)), ...cells));
      }
      t.append(tb);
      matBox.append(el("p", { class: "note" }, "Mean relative affinity of each party's supporters (rows) for each rated party (columns): 1 is the respondent's best-rated party, 0 a party she does not value or does not rate. Share: weight of each electorate in the sample. Hatched cells rest on fewer than ten respondents and are not shown."),
        el("div", { class: "tablewrap", style: "padding:8px" }, t));
    }

    root.replaceChildren(head, gaugeBox, allocBox, ...(presBox ? [presBox] : []), matBox);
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
