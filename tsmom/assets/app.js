/* Project page: reads data/*.json and fills every number and chart. */
"use strict";

const FILES = ["summary", "monthly", "yearly", "grid", "costs", "regimes", "worst", "contrib", "benchmarks", "futures"];
const PLOT_CONFIG = { displaylogo: false, responsive: true, modeBarButtonsToRemove: ["lasso2d", "select2d"] };
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const state = { volcond: false };
let D = null; // loaded data

/* ---------- formatting (null/NaN -> en dash) ---------- */
const ok = (x) => x != null && Number.isFinite(Number(x));
const f2 = (x) => (ok(x) ? Number(x).toFixed(2) : "–");
const f3 = (x) => (ok(x) ? Number(x).toFixed(3) : "–");
const pct = (x, d = 1) => (ok(x) ? (x * 100).toFixed(d) + "%" : "–");
const signed2 = (x) => (ok(x) ? (x >= 0 ? "+" : "") + f2(x) : "–");
const monthName = (ym) => MONTHS[Number(ym.slice(5, 7)) - 1] + " " + ym.slice(0, 4);
const setText = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
const byModel = (rows, model) => (rows || []).find((r) => r.model === model) || {};

/* ---------- theme ---------- */
function theme() {
  const cs = getComputedStyle(document.documentElement);
  const g = (n) => cs.getPropertyValue(n).trim();
  return {
    text: g("--text"), secondary: g("--secondary"), muted: g("--muted"),
    grid: g("--grid"), axis: g("--axis"), shade: g("--shade"),
    blue: g("--blue"), orange: g("--orange"), aqua: g("--aqua"), surface: g("--surface"),
  };
}

function baseLayout(t) {
  const ax = () => ({
    gridcolor: t.grid, zerolinecolor: t.axis, linecolor: t.axis,
    tickfont: { color: t.secondary }, showline: true, automargin: true,
  });
  return {
    paper_bgcolor: "rgba(0,0,0,0)",
    plot_bgcolor: "rgba(0,0,0,0)",
    font: { family: '-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif', size: 13, color: t.secondary },
    margin: { l: 64, r: 18, t: 12, b: 44 },
    hovermode: "closest",
    hoverlabel: { bgcolor: t.surface, bordercolor: t.axis, font: { color: t.text } },
    showlegend: false,
    xaxis: ax(), yaxis: ax(),
  };
}

function withLegend(lay, t) {
  lay.showlegend = true;
  lay.legend = { orientation: "h", x: 0, y: 1.02, yanchor: "bottom", font: { color: t.secondary } };
  lay.margin.t = 34;
  return lay;
}

/* ---------- data helpers ---------- */
// Growth of $1; a missing month breaks the line instead of being treated as 0%.
function cumprod(vals) {
  let acc = 1;
  return vals.map((v) => { if (!ok(v)) return null; acc *= 1 + v; return acc; });
}
function title(t, text) { return { text, font: { color: t.secondary, size: 12 } }; }

/* ---------- fills ---------- */
function fillText(s) {
  const inS = s.in || {}, outS = s.out || {}, volcond = s.volcond || {};
  const regIn = byModel(s.reg_in, "market"), regOut = byModel(s.reg_out, "market");

  setText("tile-in-sharpe", f2(inS.sharpe));
  setText("tile-out-sharpe", f2(outS.sharpe));
  setText("tile-volcond-p", "p = " + f3(volcond.p_one_sided));

  setText("in-ann-mean", pct(inS.ann_mean));
  setText("in-ann-vol", pct(inS.ann_vol));
  setText("in-sharpe", f2(inS.sharpe));
  setText("in-nw-t", f2(inS.nw_tstat_mean));
  setText("in-ci-low", f2(inS.sharpe_ci_low));
  setText("in-ci-high", f2(inS.sharpe_ci_high));
  setText("in-beta", f2(regIn.beta_mkt_rf));

  setText("dsr", f3(s.dsr && s.dsr.dsr));

  setText("out-sharpe", f2(outS.sharpe));
  setText("out-nw-t", f2(outS.nw_tstat_mean));

  setText("volcond-b", f2(volcond.sharpe_b));
  setText("volcond-a", f2(volcond.sharpe_a));
  setText("volcond-delta", signed2(volcond.delta_sharpe));
  setText("volcond-p", f3(volcond.p_one_sided));
  if (volcond.supported !== false) console.warn("summary.volcond.supported is not false; page text says 'not supported'.");

  // comparison table (cells are numbers/labels only, so textContent is safe)
  const neg = (x) => (ok(x) ? -x : null);
  const rows = [
    ["Sharpe ratio", f2(inS.sharpe), f2(outS.sharpe)],
    ["Mean return per year", pct(inS.ann_mean), pct(outS.ann_mean)],
    ["95% interval", f2(inS.sharpe_ci_low) + " to " + f2(inS.sharpe_ci_high),
      f2(outS.sharpe_ci_low) + " to " + f2(outS.sharpe_ci_high)],
    ["Newey–West t-statistic", f2(inS.nw_tstat_mean), f2(outS.nw_tstat_mean)],
    ["Max drawdown", pct(neg(inS.max_drawdown)), pct(neg(outS.max_drawdown))],
    ["Market beta (market model)", f2(regIn.beta_mkt_rf), f2(regOut.beta_mkt_rf)],
  ];
  fillTable("#compare-table tbody", rows);

  fillTable("#costs-table tbody", (D.costs || []).map((c) =>
    [ok(c.cost_bp) ? String(Number(c.cost_bp)) : "–", f2(c.net_sharpe)]));
  fillExtra();
}

function fillExtra() {
  const B = D.benchmarks || {}, F = D.futures || {};
  const row = (sample, name) => (B.bench || []).find((r) => r.sample === sample && r.portfolio === name) || {};
  const AL = "Always long, same sizing", ST = "Strategy (net)";
  setText("bm-al-in", f2(row("in", AL).sharpe));
  setText("bm-st-in", f2(row("in", ST).sharpe));
  for (const s of ["in", "out"]) {
    setText("bm-dd-st-" + s, pct(row(s, ST).max_drawdown));
    setText("bm-dd-al-" + s, pct(row(s, AL).max_drawdown));
    setText("bm-corr-" + s, f2(row(s, "US stocks").corr_with_strategy));
  }
  const ov = (s, w) => (B.overlay || []).find((r) => r.sample === s && r.overlay_weight === w) || {};
  for (const s of ["in", "out"]) {
    setText("ov-dd0-" + s, pct(ov(s, 0).max_drawdown));
    setText("ov-dd1-" + s, pct(ov(s, 0.25).max_drawdown));
    setText("ov-d-" + s, signed2(ov(s, 0.25).delta_sharpe_vs_6040));
  }
  const fs = F.summary || {};
  const p3 = (F.stats || []).find((r) => r.variant === "main" && r.period === "P3") || {};
  setText("fu-n", ok(fs.contracts_kept) ? String(fs.contracts_kept) : "–");
  setText("fu-sharpe", f2(fs.full_sharpe));
  setText("fu-t", f2(fs.full_nw_t));
  setText("fu-p3", f2(p3.sharpe));
  setText("fu-p3-t", "t = " + f2(p3.nw_tstat_mean));
  setText("fu-corr", f2(fs.corr_with_etf_strategy));
  const eff = (B.breadth || []).filter((r) => r.scope === "all").map((r) => r.effective_n);
  setText("lim-effn", eff.length ? String(Math.round(eff.reduce((a, b) => a + b, 0) / eff.length)) : "–");
}

function fillTable(sel, rows) {
  const tb = document.querySelector(sel);
  tb.replaceChildren(...rows.map(([head, ...cells]) => {
    const tr = document.createElement("tr");
    const th = document.createElement("th");
    th.scope = "row"; th.textContent = head; tr.append(th);
    cells.forEach((c) => { const td = document.createElement("td"); td.className = "num"; td.textContent = c; tr.append(td); });
    return tr;
  }));
}

/* ---------- charts ---------- */
function chart1(t) {
  const m = D.monthly;
  const x = m.map((d) => d.month);
  const firstOut = (m.find((d) => d.sample === "out") || {}).month;
  const last = x[x.length - 1];
  const line = (key, name, color) => ({
    x, y: cumprod(m.map((d) => d[key])), type: "scatter", mode: "lines", name,
    line: { color, width: 2 }, connectgaps: false, xhoverformat: "%b %Y",
    hovertemplate: "%{x}: $%{y:.2f}<extra>" + name + "</extra>",
  });
  const traces = [line("base", "Baseline", t.blue)];
  if (state.volcond) traces.push(line("volcond", "half-size variant", t.aqua));
  const lay = baseLayout(t);
  if (traces.length > 1) withLegend(lay, t);
  lay.xaxis.type = "date";
  lay.yaxis.tickprefix = "$";
  lay.yaxis.tickformat = ".2f";
  lay.yaxis.title = title(t, "Growth of $1");
  if (firstOut) {
    lay.shapes = [{
      type: "rect", xref: "x", yref: "paper", x0: firstOut, x1: last,
      y0: 0, y1: 1, fillcolor: t.shade, line: { width: 0 }, layer: "below",
    }];
    lay.annotations = [{
      x: firstOut, y: 1, xref: "x", yref: "paper", text: "out-of-sample (run once)", xshift: 6,
      showarrow: false, xanchor: "left", yanchor: "top", font: { size: 11, color: t.secondary },
    }];
  }
  Plotly.react("chart1", traces, lay, PLOT_CONFIG);
}

function chart2(t) {
  const lbs = [1, 3, 6, 9, 12, 24], hs = [1, 3, 6];
  const z = lbs.map((lb) => hs.map((h) => {
    const r = D.grid.find((g) => g.lookback === lb && g.holding === h);
    return r && ok(r.net_sharpe) ? r.net_sharpe : null;
  }));
  // The colour scale is fixed (near-white at 0) in both themes, so label colour depends on the cell, not the theme.
  const ann = [];
  z.forEach((row, i) => row.forEach((v, j) => {
    if (v == null) return;
    ann.push({
      // Category index, not the label: "6" would be read as index 6 and stretch the axis.
      x: j, y: i, text: v.toFixed(2), showarrow: false,
      font: { size: 12, color: Math.abs(v) > 0.55 ? "#ffffff" : "#0b0b0b" },
    });
  }));
  const bi = lbs.indexOf(12), bj = hs.indexOf(1);
  const lay = baseLayout(t);
  lay.xaxis = { ...lay.xaxis, type: "category", gridcolor: "rgba(0,0,0,0)", title: title(t, "Holding period (months)") };
  lay.yaxis = { ...lay.yaxis, type: "category", autorange: "reversed", gridcolor: "rgba(0,0,0,0)", title: title(t, "Lookback (months)") };
  lay.margin = { l: 70, r: 18, t: 12, b: 48 };
  lay.shapes = [{
    type: "rect", xref: "x", yref: "y", x0: bj - 0.5, x1: bj + 0.5, y0: bi - 0.5, y1: bi + 0.5,
    line: { color: t.text, width: 2 }, fillcolor: "rgba(0,0,0,0)",
  }];
  lay.annotations = ann;
  const trace = {
    type: "heatmap", x: hs.map(String), y: lbs.map(String), z,
    colorscale: [[0, "#b3312b"], [0.5, "#f5f4f1"], [1, "#2a78d6"]], zmin: -1, zmax: 1,
    showscale: true, xgap: 2, ygap: 2,
    hovertemplate: "Lookback %{y} m, holding %{x} m: Sharpe %{z:.2f}<extra></extra>",
    colorbar: { thickness: 12, outlinewidth: 0, tickfont: { color: t.secondary }, title: { text: "Sharpe", font: { color: t.secondary, size: 11 } } },
  };
  Plotly.react("chart2", [trace], lay, PLOT_CONFIG);
}

function chart3(t) {
  const rows = D.yearly.filter((d) => ok(d.base));
  const x = rows.map((d) => String(d.year));
  // Label a partial final year with its month range, from the data ("Jan–Sep").
  const lastMonth = D.monthly[D.monthly.length - 1].month;
  const partial = lastMonth.slice(5, 7) !== "12" ? lastMonth.slice(0, 4) : null;
  const range = partial && "Jan–" + MONTHS[Number(lastMonth.slice(5, 7)) - 1];
  const ticktext = x.map((yr) => (yr === partial ? yr + "<br>" + range : yr));
  const lay = baseLayout(t);
  lay.xaxis = { ...lay.xaxis, type: "category", tickmode: "array", tickvals: x, ticktext, tickangle: -45, title: "" };
  lay.yaxis = { ...lay.yaxis, ticksuffix: "%", title: title(t, "Net return") };
  lay.bargap = 0.28;
  lay.margin.b = 60;
  Plotly.react("chart3", [{
    type: "bar", x, y: rows.map((d) => d.base * 100),
    marker: { color: rows.map((d) => (d.sample === "in" ? t.blue : t.orange)) },
    customdata: x.map((yr) => (yr === partial ? " (" + range + ")" : "")),
    hovertemplate: "%{x}%{customdata}: %{y:.1f}%<extra></extra>",
  }], lay, PLOT_CONFIG);
}

function chart4(t) {
  const pts = (s) => D.monthly.filter((d) => d.sample === s && ok(d.market) && ok(d.base));
  const mk = (rows, color, name) => ({
    x: rows.map((d) => d.market * 100), y: rows.map((d) => d.base * 100),
    text: rows.map((d) => monthName(d.month)), type: "scatter", mode: "markers", name,
    marker: { color, size: 7, opacity: 0.85, line: { width: 0.5, color: t.surface } },
    hovertemplate: "%{text}<br>market %{x:.1f}%, strategy %{y:.1f}%<extra>" + name + "</extra>",
  });
  const traces = [mk(pts("in"), t.blue, "In-sample"), mk(pts("out"), t.orange, "Out-of-sample")];
  const lay = withLegend(baseLayout(t), t);
  lay.xaxis = { ...lay.xaxis, ticksuffix: "%", title: title(t, "US stock market excess return (month)"), zeroline: true };
  lay.yaxis = { ...lay.yaxis, ticksuffix: "%", title: title(t, "Strategy net return (month)"), zeroline: true };
  lay.annotations = ["2008-10", "2020-03", "2022-09"].flatMap((mo) => {
    const d = D.monthly.find((r) => r.month === mo);
    if (!d || !ok(d.market) || !ok(d.base)) return [];
    return [{ x: d.market * 100, y: d.base * 100, text: monthName(mo), showarrow: true, arrowhead: 0, arrowsize: 0.6,
      arrowcolor: t.muted, ax: 24, ay: -18, font: { size: 11, color: t.secondary } }];
  });
  Plotly.react("chart4", traces, lay, PLOT_CONFIG);
}

function chart5(t) {
  const get = (inReg, sample) => D.regimes.find((r) => r.regime === "high_vol" && r.in_regime === inReg && r.sample === sample) || {};
  const labels = ["High-volatility months", "Calm months"];
  const mk = (sample, color, name) => {
    const r = [get(true, sample), get(false, sample)];
    return {
      y: labels, x: r.map((x) => (ok(x.sharpe) ? x.sharpe : null)),
      type: "bar", orientation: "h", name, marker: { color },
      text: r.map((x) => f2(x.sharpe)), textposition: "outside", cliponaxis: false,
      textfont: { color: t.secondary, size: 11 },
      customdata: r.map((x) => x.months ?? "–"),
      hovertemplate: "%{y}: Sharpe %{x:.2f} (%{customdata} months)<extra>" + name + "</extra>",
    };
  };
  const lay = withLegend(baseLayout(t), t);
  lay.barmode = "group";
  lay.margin = { ...lay.margin, l: 150, r: 36 };
  lay.xaxis = { ...lay.xaxis, title: title(t, "Net Sharpe ratio (annualised)"), zeroline: true };
  lay.yaxis = { ...lay.yaxis, gridcolor: "rgba(0,0,0,0)" };
  Plotly.react("chart5", [mk("in", t.blue, "In-sample 2003–2015"), mk("out", t.orange, "Out-of-sample 2016–2026")], lay, PLOT_CONFIG);
}

function chart6(t) {
  const el = document.getElementById("chart6");
  if (!el.offsetWidth) return; // inside a closed <details>: drawn on open, at the real width
  const cols = [["equity", "Equity"], ["govt_bond", "Govt bonds"], ["credit", "Credit"],
    ["commodity", "Commodities"], ["currency", "Currencies"], ["real_estate", "Real estate"], ["cost", "Costs"]];
  const sum = (sample, key) => D.contrib.filter((r) => r.sample === sample).reduce((a, r) => a + (ok(r[key]) ? r[key] : 0), 0) * 100;
  const mk = (sample, color, name) => ({
    y: cols.map((c) => c[1]), x: cols.map((c) => sum(sample, c[0])),
    type: "bar", orientation: "h", name, marker: { color },
    hovertemplate: "%{y}: %{x:.2f} pp<extra>" + name + "</extra>",
  });
  const lay = withLegend(baseLayout(t), t);
  lay.barmode = "group";
  lay.margin = { ...lay.margin, l: 110, b: 48 };
  lay.xaxis = { ...lay.xaxis, title: title(t, "Summed contribution (percentage points)"), zeroline: true };
  lay.yaxis = { ...lay.yaxis, gridcolor: "rgba(0,0,0,0)", autorange: "reversed" };
  Plotly.react("chart6", [mk("in", t.blue, "In-sample 2003–2015"), mk("out", t.orange, "Out-of-sample 2016–2026")], lay, PLOT_CONFIG);
}

/* ---------- boot ---------- */
function chart7(t) {
  const names = ["Strategy (net)", "Always long, same sizing", "Long-only trend", "60/40 stocks/bonds", "US stocks"];
  const shown = ["Strategy", "Always long<br>(same sizing)", "Long-only<br>trend", "60/40<br>stocks/bonds", "US stocks"];
  const el = document.getElementById("chart7");
  const narrow = el && el.clientWidth < 520;
  const get = (sample, n) => D.benchmarks.bench.find((r) => r.sample === sample && r.portfolio === n) || {};
  const mk = (sample, color, name) => ({
    y: shown, x: names.map((n) => (ok(get(sample, n).sharpe) ? get(sample, n).sharpe : null)),
    type: "bar", orientation: "h", name, marker: { color },
    text: names.map((n) => f2(get(sample, n).sharpe)), textposition: "outside", cliponaxis: false,
    textfont: { color: t.secondary, size: 11 },
    hovertemplate: "%{y}: Sharpe %{x:.2f}<extra>" + name + "</extra>",
  });
  const lay = withLegend(baseLayout(t), t);
  lay.barmode = "group";
  lay.margin = { ...lay.margin, l: narrow ? 92 : 120, r: 36 };
  lay.xaxis = { ...lay.xaxis, title: title(t, "Net Sharpe ratio (annualised)"), zeroline: true, tickangle: 0, nticks: 5 };
  lay.yaxis = { ...lay.yaxis, gridcolor: "rgba(0,0,0,0)", autorange: "reversed", automargin: false };
  Plotly.react("chart7", [mk("in", t.blue, "In-sample 2003–2015"), mk("out", t.orange, "Out-of-sample 2016–2026")], lay, PLOT_CONFIG);
}

function chart8(t) {
  const m = D.futures.monthly;
  const x = m.map((d) => d.month);
  const n = (D.futures.summary || {}).contracts_kept;
  const line = (key, name, color) => ({
    x, y: cumprod(m.map((d) => d[key])), type: "scatter", mode: "lines", name,
    line: { color, width: 2 }, connectgaps: false, xhoverformat: "%b %Y",
    hovertemplate: "%{x}: $%{y:.2f}<extra>" + name + "</extra>",
  });
  const lay = withLegend(baseLayout(t), t);
  lay.xaxis.type = "date";
  lay.yaxis.tickprefix = "$";
  lay.yaxis.tickformat = ".2f";
  lay.yaxis.title = title(t, "Growth of $1");
  lay.shapes = [{
    type: "rect", xref: "x", yref: "paper", x0: "2016-01", x1: x[x.length - 1],
    y0: 0, y1: 1, fillcolor: t.shade, line: { width: 0 }, layer: "below",
  }];
  lay.annotations = [{
    x: "2016-01", y: 1, xref: "x", yref: "paper", text: "2016 onward", xshift: 6,
    showarrow: false, xanchor: "left", yanchor: "top", font: { size: 11, color: t.secondary },
  }];
  Plotly.react("chart8", [line("etf", "27 ETFs (baseline)", t.blue), line("fut", n + " futures, same rules", t.secondary)], lay, PLOT_CONFIG);
}

const CHARTS = { chart1, chart2, chart3, chart4, chart5, chart6, chart7, chart8 };

// Swap a chart for its static PNG (from data-fallback) when Plotly or the data is unavailable.
function showFallback(id) {
  const el = document.getElementById(id);
  const src = el && el.dataset.fallback;
  if (!src) return;
  const img = document.createElement("img");
  img.src = src; img.alt = el.dataset.alt || ""; img.className = "fallback";
  el.replaceWith(img);
}

function render(id, t = theme()) {
  try { CHARTS[id](t); } catch (e) { console.error(id, e); showFallback(id); }
}
const renderAll = () => { const t = theme(); Object.keys(CHARTS).forEach((id) => render(id, t)); };

async function init() {
  const loaded = await Promise.all(FILES.map((n) => fetch(`data/${n}.json`).then((r) => {
    if (!r.ok) throw new Error(`data/${n}.json: HTTP ${r.status}`);
    return r.json();
  })));
  D = Object.fromEntries(FILES.map((n, i) => [n, loaded[i]]));
  fillText(D.summary);

  if (typeof Plotly === "undefined") { Object.keys(CHARTS).forEach(showFallback); return; }

  const btn = document.getElementById("volcond-toggle");
  btn.addEventListener("click", () => {
    state.volcond = !state.volcond;
    btn.setAttribute("aria-pressed", String(state.volcond));
    render("chart1");
  });
  document.getElementById("contrib-details").addEventListener("toggle", (e) => { if (e.target.open) render("chart6"); });

  renderAll();
  window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", renderAll);
}

init().catch((e) => {
  console.error("Failed to initialise page:", e);
  Object.keys(CHARTS).forEach(showFallback);
});
