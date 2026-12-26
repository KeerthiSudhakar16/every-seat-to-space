/* controls.js - top menu bar: summary sentence, menus, traveller-type buttons, reset */
{
const MENUS = { op: "#f-op", veh: "#f-veh", country: "#f-country" };
for (const [key, id] of Object.entries(MENUS)) {
  const options = d3.rollups(rides, v => v.length, d => d[key])
    .sort((a, b) => key === "country" ? d3.ascending(a[0], b[0]) : b[1] - a[1]);
  d3.select(id).on("change", e => set(key, e.target.value || null))
    .selectAll("option").data([["", 0], ...options]).join("option").attr("value", d => d[0]).text(d => d[0] ? `${d[0]} (${d[1]})` : "All");
}
d3.select("#legend").selectAll("button").data([...TYPES].reverse()).join("button").attr("type", "button")
  .html(t => `<i style="background:${t.colour}"></i>${t.name}`).on("click", (_, t) => set("g", F.g === t.g ? null : t.g));
d3.select("#filters").on("submit", e => e.preventDefault());
d3.select("#reset").on("click", () => { for (const k in F) F[k] = null; PANEL.open = false; update(); });

// The rest of the headline displays the filters,
// e.g. "18 private workers flown by NASA" or "56 women in their 40s"
// Places that need "the" in the headline, e.g. "from the United States"
const THE = ["United States", "United Kingdom", "Netherlands", "United Arab Emirates", "Moon", "ISS"];
const named = place => (THE.includes(place) ? "the " : "") + place;
function who(n, on) {
  if (F.p) return `<b>${tidy(on[0].name)}</b>`;
  const one = n === 1;
  let noun = F.g !== null ? TYPES.find(t => t.g === F.g).name.toLowerCase().slice(0, one ? -1 : undefined) : one ? "person" : "people";
  if (F.sex && F.g === null && F.sex !== "Non-binary") noun = { Male: ["men", "man"], Female: ["women", "woman"] }[F.sex][+one];
  else if (F.sex) noun = F.sex.toLowerCase() + " " + noun;
  const words = [];
  if (F.ages) words.push({ "Under 30": "under 30", "70+": "aged 70 or over", Unknown: "of unknown age" }[F.ages] || "in their " + F.ages);
  if (F.country) words.push("from " + named(F.country));
  if (F.op) words.push("flown by " + F.op);
  if (F.veh) words.push("on " + F.veh);
  if (F.dest) words.push({ "Suborbital hop": "on suborbital hops", "Orbit, no station": "to orbit but no station" }[F.dest] || "to " + named(F.dest));
  if (F.years) words.push(F.years[0] === F.years[1] ? "in " + F.years[0] : `between ${F.years[0]} and ${F.years[1]}`);
  if (!words.length && F.g === null && !F.sex) words.push(`from ${FIRST} to ${LAST}`);
  return `<button type="button" title="See who they are"><b>${d3.format(",")(n)}</b> ${noun}</button> ${words.join(" ")}`;
}

function drawStrip(on) {
  const people = new Set(on.map(d => d.p)).size;
  d3.select("#summary").html(on.length
    ? `<b>${seats(on.length)}</b> taken by ${who(people, on)}`
    : "No seats match these filters. Change one, or reset all.");
  for (const [key, id] of Object.entries(MENUS)) d3.select(id).property("value", F[key] ?? "").classed("on", F[key] !== null);
  d3.select("#legend").classed("some", F.g !== null).selectAll("button").attr("aria-pressed", t => F.g === t.g);
}

CHARTS.push(drawStrip);
}
