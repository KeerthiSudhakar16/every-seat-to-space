# Every seat to space

An interactive, one-page dashboard of human spaceflight from 1961 to 2026: who flew, who flew them, and where they went. One seat is one person on one flight above 80 km. Python prepares the data and D3 (JavaScript) draws the charts.

## Open the dashboard

**Quickest way:** double-click `every_seat_to_space.html`. It opens in any modern browser and works offline, because the data and the D3 library are already inside it.

**Build it again** you need Python 3.9 or later and pandas:

```
pip install pandas
python3 main.py
```

Run this from the project folder. It rebuilds `every_seat_to_space.html` and opens it in your browser. Add `--no-open` to rebuild without opening it.

## Use the dashboard

- Hover over a bar, cell or circle to see its numbers.
- Click one to filter every chart, or use the menus at the top. On the main chart, you can also drag across several years.
- Click a circle, or the underlined number of people in the headline, to list the passengers. Click a name to see that person's career.
- Click **Reset all** to start again.

## Project directory

| Folder or file             | Contents                                                                                        |
| -------------------------- | ----------------------------------------------------------------------------------------------- |
| `datasets/`                | The four original data files. These are never changed.                                          |
| `preprocessing/`           | `clean_data.py`, which cleans the original files.                                               |
| `clean_data/`              | The four cleaned CSV files that the dashboard uses.                                             |
| `visualization/`           | The code for the page: one JavaScript file per chart, plus the shared code, layout and colours. |
| `main.py`                  | Joins the data and the code into one page.                                                      |
| `every_seat_to_space.html` | The finished dashboard.                                                                         |

## Data source

Jonathan McDowell's human spaceflight database, <https://planet4589.org/space/astro/> . The files were downloaded and cover flights up to 29 November 2026.
