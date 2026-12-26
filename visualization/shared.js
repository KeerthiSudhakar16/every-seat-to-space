/* shared.js - the data, colours, tooltip and filter state. Shared by every chart

  Linked view feature
     - F holds the current filters. One copy, shared by all charts.
     - A chart changes a filter by calling set("country", "France").
     - set() calls update(), which redraws every chart in CHARTS with the
       rides that pass all the filters.              */

// Traveller types, listed from the baseline upwards. g is the code in the data.
const TYPES = [
  { g: 2, name: "Tourists",         colour: "var(--tourists)" },
  { g: 1, name: "Private workers",  colour: "var(--private)" },
  { g: 0, name: "State astronauts", colour: "var(--state)" }];
const FIRST = 1961, LAST = 2026, YEARS = d3.range(FIRST, LAST + 1);

const rides = DATA.rides;
rides.forEach(d => {
  d.year = +d.date.slice(0, 4);
  d.ages = d.age === null ? "Unknown" : d.age < 30 ? "Under 30" : d.age >= 70 ? "70+" : Math.floor(d.age / 10) * 10 + "s";   // age group
});

const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const move = sel => sel.transition().duration(calm ? 0 : 450);
const seats = n => d3.format(",")(n) + (n === 1 ? " seat" : " seats");
const percent = p => p > 0 && p < .01 ? "under 1%" : p < 1 && p > .99 ? "over 99%" : d3.format(".0%")(p);

// "Glenn, John Herschel, Jr" -> "John Herschel Glenn Jr" (the source marks some names with *)
const tidy = name => { const [last, first, ...rest] = name.replaceAll("*", "").split(/, */); return [first, last, ...rest].filter(Boolean).join(" "); };

const tip = d3.select("#tip");
function showTip(event, html) {
  const box = tip.attr("hidden", null).html(html).node().getBoundingClientRect();
  tip.style("left", (event.clientX + 16 + box.width > innerWidth ? event.clientX - box.width - 16 : event.clientX + 16) + "px")
     .style("top", Math.max(8, Math.min(event.clientY + 12, innerHeight - box.height - 8)) + "px");
}
const hideTip = () => tip.attr("hidden", true);

// --------------------- filters and linked views -------------
// null means "no filter". Every chart reads F and changes it through set().
const F = { g: null, op: null, veh: null, country: null, dest: null, sex: null, ages: null, years: null, p: null };
const KEYS = ["g", "op", "veh", "country", "dest", "sex", "ages", "p"];
const filtered = () => Object.values(F).some(v => v !== null);
// skip: filters a chart wants to ignore, e.g. passes(d, ["country"])
const passes = (d, skip = []) => KEYS.every(k => F[k] === null || d[k] === F[k] || skip.includes(k)) &&
                    (!F.years || (d.year >= F.years[0] && d.year <= F.years[1]));
function set(key, value) {
  F[key] = value;
   // a new filter ends the look at one person
  if (key !== "p") F.p = null;                       
  hideTip(); update();
}
// The filters in short words, for the hover boxes, e.g. "Women, 40s, flown by NASA".
const GENDER = { Male: "Men", Female: "Women", "Non-binary": "Non-binary" };
function filterWords(skip = []) {
  const say = { p: () => tidy(rides.find(d => d.p === F.p).name), sex: () => GENDER[F.sex],
    ages: () => F.ages === "Unknown" ? "age unknown" : F.ages.toLowerCase(),
    op: () => "flown by " + F.op, veh: () => F.veh, dest: () => F.dest,
    years: () => F.years[0] === F.years[1] ? F.years[0] : F.years.join(" to ") };
  const words = Object.keys(say).filter(k => F[k] !== null && !skip.includes(k)).map(k => say[k]()).join(", ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}
// the passenger list
const PANEL = { open: false };                        
// each chart file adds its draw function
const CHARTS = [];                                    
function update() {
  const on = rides.filter(d => passes(d));
  CHARTS.forEach(draw => draw(on));
}
let timer; addEventListener("resize", () => { clearTimeout(timer); timer = setTimeout(update, 120); });
