"""
prepare_data.py - turns the cleaned CSVs into the data the charts directly use.
Called by main.py.
"""
import pandas as pd

def load(clean):
    """Return {"rides": [...], "walks": [...]} from the clean_data folder."""
    rides = pd.read_csv(clean / "rides.csv", keep_default_na=False, parse_dates=["launch_date"])
    evas = pd.read_csv(clean / "evas.csv", parse_dates=["date"])
    rides["ride_days"] = pd.to_numeric(rides["ride_days"])
    rides["age_at_launch"] = pd.to_numeric(rides["age_at_launch"], errors="coerce")

    # --- Derived attribute 1: three traveller groups (from six categories) ------
    GROUP = {"M": 0, "C": 0,                 # state professional
             "PG": 1, "PB": 1, "PS": 1,      # private, but flying for work
             "PT": 2}                        # space tourist
    rides["group"] = rides["category_code"].map(GROUP)

    # --- Derived attribute 2: destination (flight type + station) ---------------
    def destination(r):
        if r.flight_type == "Suborbital":
            return "Suborbital hop"
        if r.flight_type.startswith("Deep space"):
            return "Moon"
        return "Orbit, no station" if r.station == "None" else r.station
    rides["destination"] = rides.apply(destination, axis=1)

    # --- Derived attribute 3: link each spacewalk to the ride it happened on ----
    # (the same person's most recent launch on or before the spacewalk date)
    rides = rides.sort_values(["launch_date", "mission_id", "person_id"]).reset_index(drop=True)
    rides["ride"] = rides.index
    linked = pd.merge_asof(evas.sort_values("date"),
                           rides[["person_id", "launch_date", "ride"]].sort_values("launch_date"),
                           left_on="date", right_on="launch_date", by="person_id")
    assert linked.ride.notna().all(), "a spacewalk has no matching ride"

    # --- Compact JSON: only the columns the page uses ---------------------------
    rows = [dict(p=r.person_id, name=r["name"], sex=r.gender, country=r.country,
                 op=r.operator, veh=r.vehicle, ship=r.spacecraft,
                 date=r.launch_date.strftime("%Y-%m-%d"), days=round(r.ride_days, 4),
                 now=bool(r.in_space_now), cat=r.category, g=int(r.group), role=r.role,
                 age=None if pd.isna(r.age_at_launch) else r.age_at_launch,
                 dest=r.destination)
            for _, r in rides.iterrows()]
    walks = [dict(i=int(w.ride), y=int(w.date.year), h=round(w.eva_hours, 2))
             for w in linked.itertuples()]
    return {"rides": rows, "walks": walks}
