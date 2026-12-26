/* bubbles.js - people attribute chart: age at launch and gender
   Idiom:     bubble grid
   Channels:  column = age group, row = gender, circle area = number of seats
   Filters:   click a circle, an age group or a gender; a circle also opens
              the passenger list (people.js)                                 */
{
const GENDERS = Object.entries(GENDER);
const AGES = ["Under 30", "30s", "40s", "50s", "60s", "70+", "Unknown"];
const SMALLEST = 2.5;                                 // single seat still remain visible

const all = d3.rollup(rides, v => v.length, d => d.sex, d => d.ages);
const largest = d3.max(all.values(), row => d3.max(row.values()));
const grid = d3.cross(GENDERS, AGES).map(([g, a]) => ({ sex: g[0], label: g[1], ages: a, all: all.get(g[0])?.get(a) || 0 }));

const svg = d3.select("#bubbles").append("svg").attr("role", "img")
  .attr("aria-label", "Bubble grid of seats by age group at launch and gender");
const gNames = svg.append("g"), gAges = svg.append("g"), divider = svg.append("line").attr("class", "divider"), gGrid = svg.append("g");

const otherFilters = () => Object.keys(F).some(k => F[k] !== null && k !== "sex" && k !== "ages");

function drawBubbles() {
  const { width: W, height: H } = document.getElementById("bubbles").getBoundingClientRect();
  const left = 72, top = 34;
  const x = d3.scaleBand(AGES, [left, W]), y = d3.scaleBand(GENDERS.map(g => g[0]), [top, H]);
  const cx = a => x(a) + x.bandwidth() / 2, cy = s => y(s) + y.bandwidth() / 2;
  const area = d3.scaleSqrt([0, largest], [0, Math.min(x.bandwidth(), y.bandwidth()) / 2 - 1]);
  const r = n => n ? Math.max(SMALLEST, area(n)) : 0;

  // Like the heatmaps: ignore this chart's own filters and fade what is not picked.
  const now = d3.rollup(rides.filter(d => passes(d, ["sex", "ages"])), v => v.length, d => d.sex, d => d.ages);
  grid.forEach(d => { d.n = now.get(d.sex)?.get(d.ages) || 0; });

  gNames.selectAll("text").data(GENDERS).join("text").attr("class", "click").classed("picked", g => F.sex === g[0])
    .attr("x", 0).attr("y", g => cy(g[0])).attr("dy", ".35em").text(g => g[1])
    .on("click", (_, g) => set("sex", F.sex === g[0] ? null : g[0]));
  gAges.selectAll("text").data(AGES).join("text").attr("class", "click").classed("picked", a => F.ages === a)
    .attr("x", cx).attr("y", 20).attr("text-anchor", "middle").text(a => a)
    .on("click", (_, a) => set("ages", F.ages === a ? null : a));

  // age unknown is not part of the age scale, so a line divider sets it apart
  const edge = x("Unknown") - 5;
  divider.attr("x1", edge).attr("x2", edge).attr("y1", 8).attr("y2", H - 6);

  const cell = gGrid.selectAll("g").data(grid).join(enter => {
      const g = enter.append("g");
      g.append("rect"); g.append("circle").attr("class", "back"); g.append("circle").attr("class", "front"); return g; })
    .attr("class", d => "bubble" + (d.n ? " click" : ""))
    .classed("faded", d => (F.sex && F.sex !== d.sex) || (F.ages && F.ages !== d.ages))
    .attr("transform", d => `translate(${cx(d.ages)},${cy(d.sex)})`)
    .on("mousemove", (e, d) => showTip(e, `<b>${d.label}, ${d.ages === "Unknown" ? "age unknown" : d.ages.toLowerCase()}</b><br>` +
      (otherFilters() ? `<strong>${d3.format(",")(d.n)}</strong> of ${seats(d.all)} match` : `<strong>${seats(d.all)}</strong>`)))
    .on("mouseleave", hideTip)
    .on("click", (_, d) => {
      if (!d.n) return;
      const same = F.sex === d.sex && F.ages === d.ages;
      F.sex = same ? null : d.sex;
      if (!same) PANEL.open = true;                   // open panel to display people in the category
      set("ages", same ? null : d.ages);
    });
  // the whole cell reacts to the pointer, so small circles are easy to hit
  cell.select("rect").attr("x", -x.bandwidth() / 2).attr("y", -y.bandwidth() / 2).attr("width", x.bandwidth()).attr("height", y.bandwidth());
  cell.select(".back").attr("r", d => r(d.all));
  move(cell.select(".front")).attr("r", d => r(d.n));
  drawKey(r);
}

// size key: three example circles
function drawKey(r) {
  const sizes = [10, 50, 200], big = r(200);
  let at = 40;
  const marks = sizes.map(n => { const m = { n, x: at + r(n) }; at += 2 * r(n) + 5; m.tx = at; at += 30; return m; });
  const key = d3.select("#bubblekey").selectAll("svg").data([0]).join("svg").attr("width", at).attr("height", 2 * big);
  key.selectAll("text.k").data([["Seats", 0], ...marks.map(m => [m.n, m.tx])]).join("text").attr("class", "k").attr("x", d => d[1]).attr("y", big).attr("dy", ".35em").text(d => d[0]);
  key.selectAll("circle").data(marks).join("circle").attr("cx", m => m.x).attr("cy", big).attr("r", m => r(m.n));
}
CHARTS.push(drawBubbles);
}
