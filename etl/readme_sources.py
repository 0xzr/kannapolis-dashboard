"""Write SOURCES.md, the full table of sources the dashboard cites, from the registry (data/manual/sources.csv).

The README links to it instead of carrying the table (Brad, Dec. 17, 2026: the table was most of the README).
Runs with the site build; it only touches SOURCES.md when the table actually changed."""
from __future__ import annotations

import csv

from common import MANUAL, ROOT, log

HEAD = """# Sources

Every source Kannapolis Talk cites, generated from [`data/manual/sources.csv`](data/manual/sources.csv) on every
build (`etl/readme_sources.py`; don't edit this file by hand). Every machine-parsed number in `data/manual/*.csv`
has a `source` citation and a `source_url` that opens the official document at the cited page, and the build fails
if one is missing. The registry's `widgets` column ties each source to the widgets it feeds, and every widget window
ends with a **Sources** line built from it. See the [README](README.md#sourcing) for the sourcing rules.
"""


def table() -> str:
    with open(MANUAL / "sources.csv", newline="") as f:
        rows = list(csv.DictReader(f))
    esc = lambda s: s.replace("|", "\\|").strip()  # noqa: E731
    lines = ["| Source | Publisher | Format | Used for |", "|---|---|---|---|"]
    lines += [f"| [{esc(r['title'])}]({r['url'].strip()}) | {esc(r['publisher'])} | {esc(r['format'])} | {esc(r['used_for'])} |" for r in rows]
    return f"{len(rows)} sources.\n\n" + "\n".join(lines) + "\n"


def main() -> None:
    path = ROOT / "SOURCES.md"
    new = HEAD + "\n" + table()
    if not path.exists() or path.read_text() != new:
        path.write_text(new)
        log("sources: updated SOURCES.md")


if __name__ == "__main__":
    main()
