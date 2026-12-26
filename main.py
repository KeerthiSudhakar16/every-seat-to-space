"""
main.py - builds the "Every seat to space" visualization 
==============================================================================
Run:      python3 main.py              
Result:   every_seat_to_space.html     

Python prepares the data and joins the pieces. D3 (JavaScript) draws the charts,
one file per chart, all in the visualization/ folder.
"""
import json
import sys
import webbrowser
from pathlib import Path

HERE = Path(__file__).resolve().parent
VIS = HERE / "visualization"
OUT = HERE / "every_seat_to_space.html"
sys.path.insert(0, str(VIS))
import prepare_data

# The order: shared code first, one file per chart, controls.
STYLES = ["colours.css", "style.css"]       
SCRIPTS = [
    "lib/d3.v7.min.js",     # the D3 library, saved locally
    "shared.js",            # colours, tooltip, filters shared by all charts
    "seats_chart.js",       # main chart: seats per year
    "heatmaps.js",          # citizenship by operator, and by destination
    "bubbles.js",           # age group by gender
    "people.js",            # passenger list and career timeline
    "controls.js",          # top strip: summary, menus, reset
]


def main():
    data = prepare_data.load(HERE / "clean_data")
    as_json = json.dumps(data, ensure_ascii=False, separators=(",", ":"))
    pieces = ["const DATA = " + as_json.replace("</", "<\\/") + ";"]
    pieces += [(VIS / name).read_text(encoding="utf-8") for name in SCRIPTS]
    # first draw
    pieces += ["update();"]                                     

    page = (VIS / "template.html").read_text(encoding="utf-8")
    page = page.replace("/*STYLE*/", "\n".join((VIS / name).read_text(encoding="utf-8") for name in STYLES))
    page = page.replace("<!--SCRIPTS-->", "\n".join(f"<script>\n{p}\n</script>" for p in pieces))
    OUT.write_text(page, encoding="utf-8")
    print(f"Built {OUT.name}: {len(data['rides'])} seats, {len(data['walks'])} spacewalk rows")


if __name__ == "__main__":
    main()
    if "--no-open" not in sys.argv:
        webbrowser.open(OUT.as_uri())
