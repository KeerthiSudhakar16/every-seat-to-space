/* heatmaps.js - operators and destinations by citizenship
   Idiom:     two heatmaps side by side that share the same country rows
   Channels:  row = citizenship, column = operator or destination,
              colour (steps) = number of seats; the number shows on hover,
              and in the cell once it is clicked
   Filters:   click a cell, a country name or a column name                  */
{
const TOP = 9;                                        // countries with their own row
const STEPS = [[200, 4], [50, 3], [10, 2], [1, 1], [0, 0]];       // seats -> colour step
const step = n => STEPS.find(s => n >= s[0])[1];

// Column order and short two-line labels (the full name is in the hover box)
const SHORT = { "Soviet Union / Russia": "USSR /|Russia", "Blue Origin": "Blue|Origin", "Virgin Galactic": "Virgin|Gal.",
  "Axiom Space": "Axiom|Space", "X-15 (USAF / NASA)": "X-15", "Scaled Composites": "Scaled|Comp.",
  "Suborbital hop": "Sub-|orbital", "Orbit, no station": "Orbit|only", "Tiangong": "Tian-|gong" };
const bySize = key => d3.rollups(rides, v => v.length, d => d[key]).sort((a, b) => b[1] - a[1]).map(d => d[0]);
const MAPS = [
  { key: "op", title: "Flown by", cols: bySize("op") },
  { key: "dest", title: "Destination",
    cols: ["Suborbital hop", "Orbit, no station", "Salyut", "Skylab", "Mir", "ISS", "Tiangong", "Moon"] }];
const countries = bySize("country"), OTHERS = "others";

const svg = d3.select("#heatmaps").append("svg").attr("role", "img")
  .attr("aria-label", "Heatmaps of seats by citizenship and operator, and by citizenship and destination");
const gRowTitle = svg.append("text").attr("class", "title").attr("text-anchor", "end").text("Citizenship");
const gRows = svg.append("g"), gMaps = svg.append("g");

function drawHeatmaps() {
  const { width: W, height: H } = document.getElementById("heatmaps").getBoundingClientRect();
  // the country of a filter or picked person outside the top nine gets its own row
  const named = countries.slice(0, TOP);
  const wanted = F.country || (F.p && rides.find(d => d.p === F.p).country);
  if (wanted && !named.includes(wanted)) named.push(wanted);
  const rows = [...named, OTHERS], rowOf = d => named.includes(d.country) ? d.country : OTHERS;
  const left = 102, gap = 18, top = 46;
  const cell = (W - left - gap) / d3.sum(MAPS, m => m.cols.length);
  const y = d3.scaleBand(rows, [top, H]).paddingInner(.08), h = y.bandwidth();

  gRowTitle.attr("x", left - 8).attr("y", top - 6);
  gRows.selectAll("text").data(rows, d => d).join("text")
    .attr("class", d => d === OTHERS ? "" : "click").classed("picked", d => d === F.country)
    .attr("x", left - 8).attr("y", d => y(d) + h / 2).attr("dy", ".35em").attr("text-anchor", "end")
    .text(d => d === OTHERS ? `${countries.length - named.length} others` : d)
    .on("click", (_, d) => { if (d !== OTHERS) set("country", F.country === d ? null : d); });

  // Each heatmap ignores its own two filters, so the cells you could pick next stay readable.
  // The cells outside the selection fade instead.
  let x0 = left;
  MAPS.forEach(m => {
    const on = rides.filter(d => passes(d, ["country", m.key]));
    m.count = d3.rollup(on, v => v.length, rowOf, d => d[m.key]);
    m.total = d3.rollup(on, v => v.length, rowOf);
    m.x = d3.scaleBand(m.cols, [x0, x0 + cell * m.cols.length]).paddingInner(.05);
    x0 += cell * m.cols.length + gap;
  });
  const map = gMaps.selectAll("g.map").data(MAPS).join(enter => { const g = enter.append("g").attr("class", "map"); g.append("text").attr("class", "title"); return g; });
  map.select(".title").attr("x", m => m.x.range()[0]).attr("y", 11).text(m => m.title);

  map.selectAll("text.col").data(m => m.cols.map(c => ({ m, c }))).join("text").attr("class", "col click")
    .style("font-size", cell < 37 ? "9.5px" : null)        // narrow screens
    .classed("picked", d => F[d.m.key] === d.c)
    .on("click", (_, d) => set(d.m.key, F[d.m.key] === d.c ? null : d.c))
    .on("mousemove", (e, d) => showTip(e, `<b>${d.c}</b>`)).on("mouseleave", hideTip)
    .selectAll("tspan").data(d => { const lines = (SHORT[d.c] || d.c).split("|"); return lines.map((t, i) => ({ t, i, n: lines.length, px: d.m.x(d.c) + d.m.x.bandwidth() / 2 })); })
    .join("tspan").attr("x", d => d.px).attr("y", d => top - 6 - (d.n - 1 - d.i) * 11.5).attr("text-anchor", "middle").text(d => d.t);

  const cells = map.selectAll("g.cell").data(m => d3.cross(rows, m.cols).map(([r, c]) => ({ m, r, c, n: m.count.get(r)?.get(c) || 0 })), d => d.r + "|" + d.c)
    .join(enter => { const g = enter.append("g"); g.append("rect").attr("rx", 2); g.append("text").attr("dy", ".35em").attr("text-anchor", "middle"); return g; })
    .attr("class", d => "cell heat" + step(d.n))
    .classed("click", d => d.n > 0)
    .classed("faded", d => (F.country && F.country !== d.r) || (F[d.m.key] && F[d.m.key] !== d.c))
    .attr("transform", d => `translate(${d.m.x(d.c)},${y(d.r)})`)
    .on("mousemove", (e, d) => showTip(e, describe(d, rows, named))).on("mouseleave", hideTip)
    .on("click", (_, d) => {
      if (!d.n) return;
      const country = d.r === OTHERS ? null : d.r, same = F.country === country && F[d.m.key] === d.c;
      F.country = same ? null : country;
      set(d.m.key, same ? null : d.c);
    });
  cells.select("rect").attr("width", d => d.m.x.bandwidth()).attr("height", h);
  cells.select("text").attr("x", d => d.m.x.bandwidth() / 2).attr("y", h / 2)
    .text(d => F.country === d.r && F[d.m.key] === d.c ? d.n : "");
}

function describe(d, rows, named) {
  const who = d.r === OTHERS ? `${countries.length - named.length} other countries` : d.r;
  let more = "";
  if (d.r === OTHERS && d.n) {                        // say who the others are
    const list = d3.rollups(rides.filter(r => passes(r, ["country", d.m.key]) && r[d.m.key] === d.c && !named.includes(r.country)), v => v.length, r => r.country)
      .sort((a, b) => b[1] - a[1]);
    more = `<p>${list.slice(0, 4).map(l => `${l[0]} ${l[1]}`).join("<br>")}${list.length > 4 ? `<br>and ${list.length - 4} more` : ""}</p>`;
  }
  // the total counts every filter except this heatmap's own, so the box names them
  const all = d.m.total.get(d.r) || 0, words = filterWords([d.m.key]);
  const type = F.g === null ? "" : TYPES.find(t => t.g === F.g).name.toLowerCase().slice(0, -1) + " ";
  return `<b>${who}</b><br>${d.c}: <strong>${d3.format(",")(d.n)}</strong> of ${d3.format(",")(all)} ${type}seat${all === 1 ? "" : "s"}` +
    (all ? ` (${percent(d.n / all)})` : "") + (words ? `<br><span class="soft">${words}</span>` : "") + more;
}

// colour key: the steps joined into one bar, with the boundary numbers underneath
const most = d3.max(d3.rollup(rides, v => v.length, d => d.country + d.op).values());
d3.select("#heatkey").html("Seats <span class='bar'>" + [["1", 1], ["2", 10], ["3", 50], ["4", 200]]
  .map(([s, from]) => `<i style="background:var(--heat-${s})"><u>${from}</u></i>`).join("") + `<u class="end">${most}</u></span>`);
CHARTS.push(drawHeatmaps);
}
