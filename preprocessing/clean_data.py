"""
clean_data.py  -  Pre-processing for CS7DS4 Assignment 3
=========================================================

Topic: Humans in space - from state astronauts to paying passengers.

Inputs (raw, never modified - kept in ../datasets/)
---------------------------------------------------
Jonathan McDowell's human spaceflight database, https://planet4589.org/space/astro/
(CC-BY; credit "Jonathan McDowell, planet4589.org"). Downloaded 2026-12-05,
files stamped "Updated 2026 Nov 29".
  astro.tsv     one row per space traveller (incl. chimps, aborted-launch crew)
  rides.tsv     one row per person per flight (incl. chimp and aborted rides)
  missions.tsv  one row per crewed flight (incl. aborts)
  evas.tsv      one row per person per spacewalk

Outputs (written to ../clean_data/)
-----------------------------------
  people.csv     one row per human who reached space (>= 80 km)
  rides.csv      one row per person per flight, with mission details joined
  missions.csv   one row per crewed flight that reached space
  evas.csv       one row per person per spacewalk
Every step, decision and row count is printed to the terminal.

Run from anywhere:   python3 preprocessing/clean_data.py
"""

from pathlib import Path

import numpy as np
import pandas as pd

# ---------------------------------------------------------------------------
# Configuration
# ---------------------------------------------------------------------------
ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "datasets"
OUT = ROOT / "clean_data"
SNAPSHOT = pd.Timestamp("2026-11-29")   # "Updated" stamp of the raw files

# Participant category (rides.Categ), from planet4589.org/space/astro/web/ridecols.html
CATEGORY = {
    "M":  "Military",
    "C":  "Government civilian",
    "PG": "Private, government-assigned",
    "PB": "Private, flown by employer",
    "PS": "Private, operator staff",
    "PT": "Space tourist",
}
CATEGORY_GROUP = {"M": "Government professional", "C": "Government professional",
                  "PG": "Private", "PB": "Private", "PS": "Private", "PT": "Private"}

# Mission program codes (missions.Program) -> operator name and sector
OPERATOR = {
    "NASA": ("NASA", "Government"), "RU": ("Soviet Union / Russia", "Government"),
    "CN": ("China", "Government"), "X-15": ("X-15 (USAF / NASA)", "Government"),
    "SPX": ("SpaceX", "Commercial"), "BLOR": ("Blue Origin", "Commercial"),
    "VG": ("Virgin Galactic", "Commercial"), "AXIOM": ("Axiom Space", "Commercial"),
    "SCL": ("Scaled Composites", "Commercial"), "BOCC": ("Boeing", "Commercial"),
}

# missions.Project -> readable spacecraft family
VEHICLE = {
    "Vostok": "Vostok / Voskhod", "Mercury": "Mercury", "Gemini": "Gemini",
    "Apollo": "Apollo", "Soyuz": "Soyuz", "Soyuz/MirCorp": "Soyuz",
    "STS": "Space Shuttle", "X-15": "X-15", "SZ": "Shenzhou",
    "SS1": "SpaceShipOne", "VG": "SpaceShipTwo", "NS": "New Shepard",
    "Dragon": "Crew Dragon", "Starliner": "Starliner", "Artemis": "Orion (Artemis)",
}

def station_name(code: str) -> str:
    """Collapse station variants (Salyut 6 / Salyut-7, TG / TG1 / TG2)."""
    if code in ("-", "", None):
        return "None"
    if code.startswith("Salyut"):
        return "Salyut"
    if code.startswith("TG"):
        return "Tiangong"
    if code.startswith("Skylab"):
        return "Skylab"
    return code                                   # ISS, Mir

# GCAT country codes found in astro.Citizen (checked against traveller names)
COUNTRY = {
    "US": "United States", "US?": "United States", "RU": "Russia / USSR",
    "CN": "China", "CA": "Canada", "J": "Japan", "D": "Germany",
    "DD": "East Germany", "F": "France", "UK": "United Kingdom", "I": "Italy",
    "UA": "Ukraine", "AU": "Australia", "KZ": "Kazakhstan", "AF": "Afghanistan",
    "AG": "Antigua and Barbuda", "AT": "Austria", "B": "Belgium",
    "BG": "Bulgaria", "BR": "Brazil", "BY": "Belarus", "CH": "Switzerland",
    "CSSR": "Czechoslovakia", "CU": "Cuba", "CY": "Cyprus", "DK": "Denmark",
    "E": "Spain", "EG": "Egypt", "HU": "Hungary", "IL": "Israel", "IN": "India",
    "KN": "Saint Kitts and Nevis", "KR": "South Korea", "MN": "Mongolia",
    "MT": "Malta", "MX": "Mexico", "MY": "Malaysia", "N": "Norway",
    "NG": "Nigeria", "NL": "Netherlands", "NZ": "New Zealand", "PAR": "Panama",
    "PK": "Pakistan", "PL": "Poland", "PT": "Portugal", "RO": "Romania",
    "S": "Sweden", "SA": "Saudi Arabia", "SK": "Slovakia", "SY": "Syria",
    "TR": "Turkey", "UAE": "United Arab Emirates", "VN": "Vietnam",
    "ZA": "South Africa",
}
GENDER = {"M": "Male", "F": "Female", "N": "Non-binary"}
STATUS = {"A": "Active", "R": "Retired", "D": "Deceased"}
FLAG = {"L": "Walked on the Moon", "DS": "Deep space (no landing)",
        "SO": "Suborbital only", "-": "Orbital"}

# ---------------------------------------------------------------------------
def log(msg: str = "", heading: bool = False) -> None:
    print(f"\n## {msg}\n" if heading else msg)


def load_tsv(name: str) -> pd.DataFrame:
    """Read a McDowell TSV. Line 1 is the header (prefixed '#'); other '#'
    lines are comments, and some files use '# <title>' lines as section
    headings (e.g. 'Flown Astronauts', 'Chimp Astronauts'). Each row keeps the
    section it came from in a 'section' column."""
    lines = (RAW / name).read_text(encoding="utf-8").splitlines()
    header = [h.strip() for h in lines[0].lstrip("#").split("\t")]
    rows, section = [], "main"
    for line in lines[1:]:
        if line.startswith("#"):
            text = line.lstrip("# ").strip()
            if text and not text.startswith("Updated"):
                section = text
            continue
        if line.strip():
            cells = line.split("\t")[: len(header)]
            cells += [""] * (len(header) - len(cells))
            rows.append(cells + [section])
    df = pd.DataFrame(rows, columns=header + ["section"])
    return df.apply(lambda c: c.str.strip())


def parse_date(s: pd.Series) -> pd.Series:
    """'1961 Apr 12 0607:00' or '1934 Mar  9' -> date (time of day dropped)."""
    return pd.to_datetime(s.str[:11].str.replace(r"\s+", " ", regex=True)
                          .str.strip().replace({"-": None, "": None}),
                          format="%Y %b %d", errors="coerce")


def parse_duration_days(s: pd.Series) -> tuple[pd.Series, pd.Series]:
    """'185:22:11:56' (d:h:m:s), '0:01:40' (d:h:m) or '138*' (days) -> days.
    A trailing '*' means still in space at the snapshot; '?' means uncertain."""
    ongoing = s.str.contains(r"\*", na=False)
    def one(x):
        x = str(x).replace("*", "").replace("?", "").strip()
        if x in ("", "-"):
            return np.nan
        parts = [float(p) for p in x.split(":")]
        parts += [0] * (4 - len(parts))
        d, h, m, sec = parts[:4]
        return d + h / 24 + m / 1440 + sec / 86400
    return s.map(one), ongoing


def parse_hhmm_hours(s: pd.Series) -> pd.Series:
    """EVA durations 'h:mm' -> hours."""
    def one(x):
        x = str(x).strip()
        if ":" not in x:
            return np.nan
        h, m = x.split(":")[:2]
        return int(h) + int(m) / 60
    return s.map(one)


# ===========================================================================
# STEP 1 - Missions
# ===========================================================================
def clean_missions() -> pd.DataFrame:
    log("Step 1 - Missions (missions.tsv)", heading=True)
    m = load_tsv("missions.tsv")
    log(f"- Read {len(m)} missions. Types: " + ", ".join(
        f"{k}={v}" for k, v in m.MType.value_counts().items()) + ".")
    n0 = len(m)
    m = m[m.MType == "FLT"].copy()
    log(f"- Kept crewed flights that reached space (MType = FLT): {n0} -> {len(m)}. "
        "Dropped launch aborts/failures below 80 km and the two chimpanzee flights.")

    m["launch_date"] = parse_date(m.LDate)
    m["landing_date"] = parse_date(m.EDate)
    m["duration_days"], m["in_space_now"] = parse_duration_days(m.Dur)
    m["operator"] = m.Program.map(lambda c: OPERATOR.get(c, (c, "Unknown"))[0])
    m["operator_sector"] = m.Program.map(lambda c: OPERATOR.get(c, (c, "Unknown"))[1])
    m["vehicle"] = m.Project.map(VEHICLE).fillna(m.Project)
    m["station"] = m.Station.map(station_name)
    m["flight_type"] = np.where(pd.to_numeric(m.DS, errors="coerce") > 0, "Deep space (Moon)",
                       np.where(m.OrbID.str.startswith("SO"), "Suborbital", "Orbital"))
    m["crew_at_launch"] = pd.to_numeric(m.Crew, errors="coerce")
    unmapped = sorted(set(m.Program) - set(OPERATOR)) + sorted(set(m.Project) - set(VEHICLE))
    log(f"- Decoded operator (program code), sector (government/commercial), vehicle "
        f"family (project code), station (variants merged: Salyut 1-7 -> Salyut, "
        f"TG/TG1/TG2 -> Tiangong) and flight type (orbital/suborbital/deep space). "
        f"Unmapped codes: {unmapped or 'none'}.")
    log("- Durations converted to days; a trailing '*' marks flights still in "
        f"progress on {SNAPSHOT.date()} ({int(m.in_space_now.sum())} flights).")
    log("- Flight types: " + ", ".join(f"{k}={v}" for k, v in
                                      m.flight_type.value_counts().items()) + ".")
    m = m.rename(columns={"HSFID": "mission_id", "HSFTAG": "mission_tag",
                          "Ship": "spacecraft", "Program": "program_code"})
    return m[["mission_id", "mission_tag", "spacecraft", "vehicle", "operator",
              "operator_sector", "program_code", "launch_date", "landing_date",
              "duration_days", "in_space_now", "crew_at_launch", "station",
              "flight_type"]]


# ===========================================================================
# STEP 2 - People
# ===========================================================================
def clean_people() -> pd.DataFrame:
    log("Step 2 - Space travellers (astro.tsv)", heading=True)
    a = load_tsv("astro.tsv")
    log(f"- Read {len(a)} rows. Sections: " + ", ".join(
        f"{k}={v}" for k, v in a.section.value_counts().items()) + ".")
    a = a[a.section == "Flown Astronauts"].copy()
    log(f"- Kept 'Flown Astronauts' (humans who flew above 80 km): {len(a)}. Dropped "
        "the two chimpanzees and the three Challenger STS-51L crew who never "
        "reached space (they are on the aborted list).")

    a["birth_date"] = parse_date(a.Born)
    a["death_date"] = parse_date(a.Died)
    a["total_days_in_space"], a["in_space_now"] = parse_duration_days(a.Duration)
    a["gender"] = a.G.map(GENDER)
    a["status"] = a.STA.map(STATUS)
    a["country"] = a.Citizen.map(COUNTRY)
    a["flight_class"] = a.FLAG.replace("", "-").map(FLAG)
    a["n_flights"] = pd.to_numeric(a.NFL, errors="coerce").astype("Int64")
    unmapped = sorted(a.loc[a.country.isna(), "Citizen"].unique())
    log(f"- Decoded gender, status, citizenship (GCAT country code -> name; "
        f"{a.country.nunique()} countries; unmapped: {unmapped or 'none'}) and flight "
        "class (Moon walker / deep space / suborbital only / orbital).")
    log("- Ethnicity (ETH) and the undocumented 'M' column are not carried over: "
        "ETH is sparsely coded and sensitive, and is not needed for the tasks.")
    log(f"- total_days_in_space parsed from d:h:m:s; {int(a.in_space_now.sum())} people "
        f"were in space on {SNAPSHOT.date()}.")
    a = a.rename(columns={"No": "person_id", "Name": "name", "ShortName": "short_name",
                          "Citizen": "country_code"})
    return a[["person_id", "name", "short_name", "gender", "birth_date", "death_date",
              "status", "country", "country_code", "n_flights", "total_days_in_space",
              "in_space_now", "flight_class"]]


# ===========================================================================
# STEP 3 - Rides (person x flight), joined with missions and people
# ===========================================================================
def clean_rides(missions: pd.DataFrame, people: pd.DataFrame) -> pd.DataFrame:
    log("Step 3 - Rides (rides.tsv) joined with missions and people", heading=True)
    r = load_tsv("rides.tsv")
    log(f"- Read {len(r)} rows. Sections: " + ", ".join(
        f"{k}={v}" for k, v in r.section.value_counts().items()) + ".")
    r = r[r.section == "Human Space Rides"].copy()
    log(f"- Kept 'Human Space Rides': {len(r)} (dropped chimp and aborted rides).")

    r["category"] = r.Categ.map(CATEGORY)
    r["traveller_group"] = r.Categ.map(CATEGORY_GROUP)
    r["ride_days"], _ = parse_duration_days(r.Duration)
    r = r.rename(columns={"ID": "person_id", "HSFID": "mission_id", "Role": "role",
                          "Employer": "employer", "Sponsor": "seat_sponsor",
                          "Categ": "category_code", "RoleCode": "role_code"})

    n0 = len(r)
    r = r.merge(missions, on="mission_id", how="left", validate="many_to_one")
    r = r.merge(people[["person_id", "name", "gender", "country", "birth_date"]],
                on="person_id", how="left", validate="many_to_one")
    miss_m = r.launch_date.isna().sum(); miss_p = r.name.isna().sum()
    log(f"- Joined mission details on mission_id and traveller details on person_id "
        f"({n0} rows before and {len(r)} after; unmatched missions: {miss_m}, "
        f"unmatched people: {miss_p}).")

    r["year"] = r.launch_date.dt.year
    r["age_at_launch"] = ((r.launch_date - r.birth_date).dt.days / 365.25).round(1)
    r = r.sort_values(["launch_date", "mission_id", "person_id"])
    r["flight_number"] = r.groupby("person_id").cumcount() + 1   # nth flight of this person
    r["first_flight"] = r.flight_number.eq(1)
    log("- Derived year, age_at_launch, flight_number (nth flight of that person) and "
        "first_flight (True for a person's first trip to space).")
    log("- Seats by traveller group: " + ", ".join(
        f"{k}={v}" for k, v in r.traveller_group.value_counts().items()) + "; by category: "
        + ", ".join(f"{k}={v}" for k, v in r.category.value_counts().items()) + ".")

    keep = ["person_id", "name", "gender", "country", "mission_id", "mission_tag",
            "spacecraft", "vehicle", "operator", "operator_sector", "flight_type",
            "station", "launch_date", "year", "ride_days", "in_space_now", "role",
            "category_code", "category", "traveller_group", "employer",
            "seat_sponsor", "age_at_launch", "flight_number", "first_flight"]
    return r[keep].reset_index(drop=True)


# ===========================================================================
# STEP 4 - Spacewalks
# ===========================================================================
def clean_evas(people: pd.DataFrame) -> pd.DataFrame:
    log("Step 4 - Spacewalks (evas.tsv)", heading=True)
    e = load_tsv("evas.tsv")
    log(f"- Read {len(e)} person-spacewalk rows.")
    e["date"] = parse_date(e.Depress_Time).fillna(parse_date(e.Egress_Time))
    # Dur(DP) = depressurisation to repressurisation (standard definition);
    # fall back to hatch-open and egress-based durations when missing.
    e["eva_hours"] = parse_hhmm_hours(e["Dur(DP)"])
    for alt in ["Dur(HO)", "Dur(EG)"]:
        e["eva_hours"] = e["eva_hours"].fillna(parse_hhmm_hours(e[alt]))
    e = e.rename(columns={"EVA_Name": "eva_name", "ID": "person_id", "Ship": "from_spacecraft"})
    e = e.merge(people[["person_id", "name", "country"]], on="person_id", how="left")
    log(f"- Duration = depress-to-repress time (Dur(DP)), falling back to hatch-open / "
        f"egress durations; missing after fallback: {int(e.eva_hours.isna().sum())}. "
        f"Missing dates: {int(e.date.isna().sum())}. Unmatched people: "
        f"{int(e.name.isna().sum())}.")
    return e[["eva_name", "person_id", "name", "country", "date", "eva_hours",
              "from_spacecraft"]].reset_index(drop=True)


# ===========================================================================
# STEP 5 - Per-person summary attributes
# ===========================================================================
def enrich_people(people, rides, evas):
    log("Step 5 - Per-person derived attributes", heading=True)
    g = rides.groupby("person_id")
    first = rides[rides.first_flight].set_index("person_id")
    people = people.set_index("person_id")
    people["first_flight_date"] = g.launch_date.min()
    people["first_flight_year"] = people.first_flight_date.dt.year
    people["last_flight_year"] = g.launch_date.max().dt.year
    people["age_at_first_flight"] = first.age_at_launch
    people["first_vehicle"] = first.vehicle
    people["first_operator"] = first.operator
    people["first_category"] = first.category
    people["first_traveller_group"] = first.traveller_group
    people["ever_private"] = g.traveller_group.agg(lambda s: (s == "Private").any())
    people["n_evas"] = evas.groupby("person_id").size().reindex(people.index, fill_value=0)
    people["eva_hours"] = evas.groupby("person_id").eva_hours.sum().reindex(people.index, fill_value=0).round(2)
    people["decade_first_flight"] = (people.first_flight_year // 10 * 10).astype("Int64")
    nf = (people.n_flights != g.size().reindex(people.index)).sum()
    log("- Added first/last flight year, age at first flight, first vehicle, operator "
        "and traveller category, ever_private, number and hours of spacewalks, and "
        "decade of first flight.")
    log(f"- Check: n_flights (from astro.tsv) disagrees with counted rides for {nf} "
        "people (NFL counts flights above 80 km; rides are the same flights).")
    return people.reset_index()


# ===========================================================================
def main():
    OUT.mkdir(exist_ok=True)
    log("# Pre-processing - Humans in space")
    log(f"Generated by preprocessing/clean_data.py. Source: McDowell human spaceflight "
        f"database (files stamped {SNAPSHOT.date()}). Raw files in datasets/ are never "
        "modified. Scope: humans who reached 80 km or higher (McDowell's definition of "
        "space); suborbital flights are kept and flagged.")
    missions = clean_missions()
    people = clean_people()
    rides = clean_rides(missions, people)
    evas = clean_evas(people)
    people = enrich_people(people, rides, evas)

    log("Outputs", heading=True)
    for name, df in [("people.csv", people), ("rides.csv", rides),
                     ("missions.csv", missions), ("evas.csv", evas)]:
        df.to_csv(OUT / name, index=False, date_format="%Y-%m-%d")
        log(f"- clean_data/{name}: {len(df):,} rows x {df.shape[1]} columns")


if __name__ == "__main__":
    main()
