"""The Kannapolis Crossword (Brad, Dec. 15, 2026): a series of puzzles made from Kannapolis itself, the first Car Town
(the car-named streets off Ridge Avenue). Answers, clues, sources and any map's street lines are hand-kept in
data/manual/crossword.json, one entry per puzzle; this lays out each grid, newest puzzle first.

The layout is searched, not drawn by hand: words are placed one at a time where they cross a word already down,
never touching another word side by side, over many orders (a fixed seed, so the same words always give the same
puzzle). The best keeps every word, then balances crossings against a small, square grid. Numbers run left to
right, top to bottom, as in a newspaper crossword.
"""
from __future__ import annotations

import json
import random

from common import MANUAL, log, write_json

TRIES = 4000


def fits(grid: dict, word: str, r: int, c: int, down: bool) -> int:
    """How many letters this placement shares with words already down; -1 if it can't go there."""
    dr, dc = (1, 0) if down else (0, 1)
    if (r - dr, c - dc) in grid or (r + dr * len(word), c + dc * len(word)) in grid:
        return -1  # would run into another word end to end
    cross = 0
    for i, ch in enumerate(word):
        p = (r + dr * i, c + dc * i)
        if p in grid:
            if grid[p][0] != ch:
                return -1
            if grid[p][1] == down:
                return -1  # same direction: overlapping words
            cross += 1
            continue
        for side in ((dc, dr), (-dc, -dr)):  # a new letter must not sit beside another word's letter
            if (p[0] + side[0], p[1] + side[1]) in grid:
                return -1
    return cross


def layout(words: list[str], rng: random.Random):
    order = sorted(words, key=len, reverse=True)
    rest = order[1:]
    rng.shuffle(rest)
    order = [order[0]] + rest
    grid: dict = {}  # (r, c) -> (letter, down)
    placed = []

    def put(word, r, c, down):
        dr, dc = (1, 0) if down else (0, 1)
        for i, ch in enumerate(word):
            p = (r + dr * i, c + dc * i)
            grid[p] = (ch, down) if p not in grid else (ch, None)  # None: a crossing
        placed.append((word, r, c, down))

    put(order[0], 0, 0, False)
    pending = order[1:]
    for _ in range(3):  # a word with nothing to cross yet gets another chance once more are down
        left = []
        for w in pending:
            spots = []
            for (r, c), (ch, _d) in list(grid.items()):
                for i, wc in enumerate(w):
                    if wc != ch:
                        continue
                    for down in (True, False):
                        sr, sc = (r - i, c) if down else (r, c - i)
                        n = fits(grid, w, sr, sc, down)
                        if n > 0:
                            spots.append((n, rng.random(), sr, sc, down))
            if spots:
                n, _, sr, sc, down = max(spots)
                put(w, sr, sc, down)
            else:
                left.append(w)
        pending = left
        if not pending:
            break
    return placed, grid, pending


def score(placed, grid, missing):
    rs = [r for r, _ in grid]
    cs = [c for _, c in grid]
    h, w = max(rs) - min(rs) + 1, max(cs) - min(cs) + 1
    crossings = sum(1 for v in grid.values() if v[1] is None)
    return (-len(missing), crossings * 8 - h * w - 4 * abs(h - w), crossings)  # compact and square beats one more crossing


def build(words: list[str]):
    rng = random.Random(1225)
    best = None
    for _ in range(TRIES):
        placed, grid, missing = layout(words, rng)
        s = score(placed, grid, missing)
        if best is None or s > best[0]:
            best = (s, placed, grid, missing)
    s, placed, grid, missing = best
    r0, c0 = min(r for r, _ in grid), min(c for _, c in grid)
    rows, cols = max(r for r, _ in grid) - r0 + 1, max(c for _, c in grid) - c0 + 1
    starts = sorted({(r - r0, c - c0) for _, r, c, _ in placed})
    number = {p: i + 1 for i, p in enumerate(starts)}
    entries = []
    for word, r, c, down in placed:
        entries.append({"answer": word, "row": r - r0, "col": c - c0, "down": down, "number": number[(r - r0, c - c0)]})
    return rows, cols, entries, missing, s


def main():
    src = json.loads((MANUAL / "crossword.json").read_text())
    puzzles = []
    for pz in src["puzzles"]:
        by = {w["answer"]: w for w in pz["words"]}
        rows, cols, entries, missing, s = build(list(by))
        if missing:
            raise SystemExit(f"crossword {pz['slug']}: couldn't fit {', '.join(missing)}")
        for e in entries:
            w = by[e["answer"]]
            e.update(clue=w["clue"], street=w.get("street"), source=w["source"])
            if w.get("also"):  # more streets lit by the same answer (Lady Town: Iris Ave and Iris Cir are IRIS)
                e["also"] = w["also"]
        entries.sort(key=lambda e: (e["down"], e["number"]))
        out = {**{k: v for k, v in pz.items() if not k.startswith("_") and k != "words"}, "rows": rows, "cols": cols, "entries": entries}
        if pz.get("states"):  # a map of the states whose answers light them up (State Town; Brad, Dec. 16, 2026)
            out["us_states"] = json.loads((MANUAL / "us_states.json").read_text())["states"]
        puzzles.append(out)
        log(f"crossword {pz['slug']}: {len(entries)} words, {rows}x{cols}, {s[2]} crossings")
    puzzles.sort(key=lambda p: p["published"], reverse=True)  # newest first
    out = {k: v for k, v in src.items() if not k.startswith("_") and k != "puzzles"}
    write_json("crossword.json", {**out, "puzzles": puzzles})


if __name__ == "__main__":
    main()
