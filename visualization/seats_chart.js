/* seats_chart.js - main chart: seats flown per year
   Idiom:     stacked horizontal bars
   Channels:  x = launch year, height = number of seats, colour = traveller type
   Filters:   click a year or drag across several                            */
{
const allByYear = d3.rollup(rides, v => v.length, d => d.year);

const svg = d3.select("#seats").append("svg").attr("role", "img")
  .attr("aria-label", "Stacked bars of seats flown to space per year by traveller type");
const gGrid = svg.append("g").attr("class", "grid"), gGhost = svg.append("g"),
      gBars = svg.append("g"), gYears = svg.append("g").attr("class", "years"), gNote = svg.append("text"),
      drag = svg.append("rect").attr("class", "drag"), hit = svg.append("rect").attr("class", "hit");
const M = { top: 8, right: 4, bottom: 22, left: 30 };
let x, y, table;                                      // scales and seat counts, shared with the pointer code

function drawSeats(on) {
  const { width: W, height: H } = document.getElementById("seats").getBoundingClientRect();
  const floor = H - M.bottom;
  table = d3.rollup(on, v => v.length, d => d.year, d => d.g);
  const stacked = YEARS.map(year => {
    let at = 0;
    return TYPES.map(t => { const n = table.get(year)?.get(t.g) || 0; at += n; return { year, t, n, y0: at - n, y1: at }; });
  }).flat();
  const top = d3.max(allByYear.values());
  x = d3.scaleBand(YEARS, [M.left, W - M.right]).paddingInner(.16);
  y = d3.scaleLinear([0, top], [floor, M.top]).nice(4);

  move(gGrid.attr("transform", `translate(${M.left},0)`))
    .call(d3.axisLeft(y).tickValues(y.ticks(4).filter(Number.isInteger)).tickFormat(d3.format("d")).tickSize(-(W - M.left - M.right)).tickPadding(6));
  gYears.attr("transform", `translate(0,${floor})`)
    .call(d3.axisBottom(x).tickValues(YEARS.filter(v => v % (W < 700 ? 10 : 5) === 0 && v <= 2020)).tickSize(4));

  // all seats stay visible in grey, so a selection is seen as part of the whole
  gGhost.selectAll("rect").data(YEARS).join("rect").attr("class", "ghost")
    .attr("x", d => x(d)).attr("width", x.bandwidth())
    .attr("y", d => y(allByYear.get(d) || 0)).attr("height", d => floor - y(allByYear.get(d) || 0));
  gBars.selectAll("rect").data(stacked).join("rect").style("fill", d => d.t.colour)
    .attr("x", d => x(d.year)).attr("width", x.bandwidth())
    .call(sel => move(sel).attr("y", d => y(d.y1)).attr("height", d => Math.max(0, y(d.y0) - y(d.y1) - (d.y0 && d.n ? 1 : 0))));

  // the last year (2026) is incomplete, adding label
  gNote.attr("x", W - M.right).attr("y", floor + 16).attr("text-anchor", "end").text("2026 (to Nov)");
  hit.attr("x", M.left).attr("y", 0).attr("width", W - M.left - M.right).attr("height", H);
  drag.attr("y", M.top).attr("height", floor - M.top).attr("width", 0);
}

const yearAt = px => YEARS[Math.max(0, Math.min(YEARS.length - 1, Math.floor((px - M.left) / x.step())))];
let from = null;                                      
hit.on("pointerdown", e => { from = yearAt(d3.pointer(e)[0]); hit.node().setPointerCapture(e.pointerId); hideTip(); })
  .on("pointermove", e => {
    const [px, py] = d3.pointer(e), year = yearAt(px);
    if (from !== null && year !== from) {
      const [a, b] = d3.extent([from, year]);
      drag.attr("x", x(a)).attr("width", x(b) + x.bandwidth() - x(a));
      return showTip(e, `<b>${a} to ${b}</b>`);
    }
    drag.attr("width", 0);
    // Identify which part of the stack the pointer is placed at
    let at = 0; const value = y.invert(py), row = table.get(year);
    const over = TYPES.find(t => { at += row?.get(t.g) || 0; return value >= 0 && value < at; });
    gBars.selectAll("rect").attr("opacity", d => over && d.t !== over ? .35 : 1);
    const total = d3.sum(TYPES, t => row?.get(t.g) || 0);
    const overall = over && d3.sum(table.values(), r => r.get(over.g) || 0);
    showTip(e, `<b>${year}</b>: ${filtered() ? `${total} of ${seats(allByYear.get(year) || 0)} match` : seats(total)}<table>` +
      [...TYPES].reverse().map(t => `<tr class="${t === over ? "now" : ""}"><td><i style="background:${t.colour}"></i>${t.name}</td><td>${row?.get(t.g) || 0}</td></tr>`).join("") + "</table>" +
      (over ? `<p>${over.name} in ${filtered() ? "this selection" : "all years"}: <strong>${seats(overall)}</strong></p>` : ""));
  })
  .on("pointerup", e => {
    if (from === null) return;
    const [a, b] = d3.extent([from, yearAt(d3.pointer(e)[0])]); from = null;
    set("years", F.years && F.years[0] === a && F.years[1] === b ? null : [a, b]);   // same year again clears it
  })
  .on("pointercancel", () => { from = null; drag.attr("width", 0); })
  .on("pointerleave", () => { hideTip(); gBars.selectAll("rect").attr("opacity", 1); });

CHARTS.push(drawSeats);
}
