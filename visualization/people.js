/* people.js - passenger list and career timeline
   Opens over the age chart when a circle, or the number of people in the
   headline, is clicked. Picking a person filters every chart to their flights.
   Idiom:     timeline of flights, with one bar per flight for the trip length
   Channels:  position = launch date, bar length = days in space,
              colour = traveller type                                        */
{
const YEAR_LONG = 366;                                // days shown by a full bar, the same for everyone
const colourOf = d => TYPES.find(t => t.g === d.g).colour;

const walksOf = d3.rollup(DATA.walks, v => v.length, w => w.i);            // spacewalks on each ride
const people = d3.groups(rides.map((d, i) => { d.walks = walksOf.get(i) || 0; return d; }), d => d.p)
  .map(([p, flights]) => ({ p, flights, name: tidy(flights[0].name), country: flights[0].country }));

const where = d => ({ "Suborbital hop": ", suborbital", "Orbit, no station": ", orbit only", "Moon": " to the Moon" })[d.dest] || " to " + d.dest;
const plural = (n, word) => `${d3.format(",")(n)} ${word}${n === 1 ? "" : "s"}`;
function length(days) {
  if (days < 1 / 24) return plural(Math.max(1, Math.round(days * 1440)), "minute");
  if (days < 2) return plural(Math.round(days * 24), "hour");
  return plural(Math.round(days), "day");
}

const panel = d3.select("#people");
let search = "", lastFilters = "", kept = null;       // kept = the filters to return to from a career

function pick(person) {                               // show one career; other filters wait
  kept = { ...F };
  for (const k in F) F[k] = null;
  set("p", person.p);
}
function back() { Object.assign(F, kept); kept = null; set("p", null); }
function close() { PANEL.open = false; if (F.p) back(); else update(); }

function drawPeople(on) {
  panel.attr("hidden", PANEL.open ? null : true);
  if (!PANEL.open) { search = ""; panel.html(""); return; }
  panel.html("");
  const filters = JSON.stringify(F);
  if (!F.p && filters !== lastFilters) { search = ""; lastFilters = filters; }      // a new group starts with an empty search
  if (F.p) drawCareer(people.find(d => d.p === F.p)); else drawList(on);
}

function header(title, note) {
  const head = panel.append("div").attr("class", "phead");
  if (F.p) head.append("button").attr("type", "button").text("Back").on("click", back);
  const text = head.append("div");
  text.append("h2").text(title);
  text.append("p").text(note);
  head.append("button").attr("type", "button").attr("class", "close").text("Close").on("click", close);
  return head;
}

function drawList(on) {
  const ids = new Set(on.map(d => d.p)), group = [];
  if (F.sex) group.push(GENDER[F.sex]);
  if (F.ages) group.push(F.ages === "Unknown" ? "age unknown" : F.ages.toLowerCase());
  const list = people.filter(d => ids.has(d.p)).sort((a, b) => b.flights.length - a.flights.length || d3.ascending(a.name, b.name));
  const head = header(group.length ? group.join(", ") : "Passengers", `${ids.size === 1 ? "1 person" : d3.format(",")(ids.size) + " people"}, one dot per flight`);
  head.insert("input", ".close").attr("type", "search").attr("placeholder", "Find a name").attr("aria-label", "Find a name")
    .property("value", search).on("input", e => { search = e.target.value; rows(); });
  const box = panel.append("div").attr("class", "plist");
  function rows() {
    const found = list.filter(d => d.name.toLowerCase().includes(search.trim().toLowerCase()));
    const row = box.html("").selectAll("button").data(found).join("button").attr("type", "button").on("click", (_, d) => pick(d));
    row.append("span").attr("class", "name").text(d => d.name);
    row.append("span").attr("class", "soft").text(d => d.country);
    row.append("span").attr("class", "dots").attr("aria-label", d => plural(d.flights.length, "flight"))
      .selectAll("i").data(d => d.flights).join("i").style("background", colourOf);
    if (!found.length) box.append("p").text("No one in this group matches that name.");
  }
  rows();
}

function drawCareer(person) {
  const f = person.flights, walks = d3.sum(f, d => d.walks);
  header(person.name, [person.country, plural(f.length, "flight"), length(d3.sum(f, d => d.days)) + " in space" + (f.some(d => d.now) ? " so far" : ""), walks && plural(walks, "spacewalk")].filter(Boolean).join(", "));

  // timeline: the career on the same 1961 to 2026 span as the main chart
  const W = panel.node().clientWidth - 28, date = d => d3.utcParse("%Y-%m-%d")(d.date);
  const x = d3.scaleUtc([Date.UTC(FIRST, 0), Date.UTC(LAST + 1, 0)], [6, W - 6]);
  const svg = panel.append("svg").attr("class", "career").attr("width", W).attr("height", 42).attr("role", "img").attr("aria-label", "Flights by launch date");
  svg.append("g").attr("class", "years").attr("transform", "translate(0,22)").call(d3.axisBottom(x).tickValues(d3.range(1970, 2021, 10).map(y => Date.UTC(y, 0))).tickFormat(d3.utcFormat("%Y")).tickSize(4));
  svg.append("line").attr("class", "span").attr("x1", 0).attr("x2", W).attr("y1", 22).attr("y2", 22);
  svg.append("line").attr("class", "worked").attr("x1", x(date(f[0]))).attr("x2", x(date(f.at(-1)))).attr("y1", 12).attr("y2", 12);
  svg.selectAll("circle").data(f).join("circle").attr("cx", d => x(date(d))).attr("cy", 12).attr("r", 5).style("fill", colourOf);

  // one row per flight
  const row = panel.append("div").attr("class", "flights").selectAll("div").data(f).join("div");
  row.append("span").attr("class", "year").text(d => d.year);
  row.append("span").attr("class", "trip").text(d => d.veh + where(d));
  row.append("span").attr("class", "bar").append("i").style("background", colourOf).style("width", d => Math.min(100, d.days / YEAR_LONG * 100) + "%");
  row.append("span").attr("class", "soft").text(d => length(d.days) + (d.walks ? `, ${plural(d.walks, "spacewalk")}` : ""));
}

addEventListener("keydown", e => { if (e.key === "Escape" && PANEL.open) close(); });
d3.select("#summary").on("click", e => { if (e.target.closest("button")) { PANEL.open = true; update(); } });
CHARTS.push(drawPeople);
}
