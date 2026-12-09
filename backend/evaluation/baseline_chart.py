"""Draws results/baseline/cc_vs_cq.png (the report's CC vs CQ figure) from results/baseline/summary.csv.

Run from backend/:  uv run python evaluation/baseline_chart.py evaluation/results/baseline
First run outside git on 5 December 2026; copied here on 9 December 2026. The original used the
Poppins font from a local folder; without it, matplotlib's default font is used.
"""
import csv
import sys
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib import font_manager as fm
from matplotlib.ticker import FixedFormatter, FixedLocator

B = Path(sys.argv[1])
fonts = list((B / "fonts").glob("*.ttf"))
for f in fonts:
    fm.fontManager.addfont(str(f))
plt.rcParams.update({"font.size": 20, **({"font.family": "Poppins"} if fonts else {})})
rows = [r for r in csv.DictReader(open(B / "summary.csv")) if r["rule"] == "all"]
n = [int(r["holders"]) for r in rows]
G, O, GR, INK = "#016557", "#ED533C", "#9aa5a2", "#0b0f0e"
fig, ax = plt.subplots(figsize=(10.5, 7.2), dpi=200)
series = [("C", "CQ · ours: HBB + ML-KEM", G, 4.5), ("B", "CC · XOR + ML-KEM", O, 3.5), ("A", "CC · shares in the clear", GR, 3)]
for m, label, c, lw in series:
    y = [float(r[f"{m}_median_ms"]) for r in rows]
    ax.plot(n, y, color=c, lw=lw, marker="o", ms=12, zorder=3)
    ax.annotate(label, (n[-1], y[-1]), xytext=(14, 0), textcoords="offset points", va="center", color=c, fontsize=19, fontweight="semibold")
    for x, v in zip(n, y):
        if m != "A":
            ax.annotate(f"{v:.1f} ms" if v >= 1 else f"{v:.2f} ms", (x, v), xytext=((16, -30) if x == n[0] else (0, 16)), textcoords="offset points",
                        ha="left" if x == n[0] else "center", fontsize=15, color=c)
ax.set_yscale("log")
ax.set_ylim(0.008, 2000)
ax.set_xticks(n)
ax.yaxis.set_major_locator(FixedLocator([0.01, 0.1, 1, 10, 100, 1000]))
ax.yaxis.set_major_formatter(FixedFormatter(["0.01", "0.1", "1", "10", "100", "1,000"]))
ax.yaxis.set_minor_locator(FixedLocator([]))
ax.set_xlabel("Holders N  (all-holders mode)", color=INK)
ax.set_ylabel("Median time per vault (ms, log scale)", color=INK)
for s in ("top", "right"):
    ax.spines[s].set_visible(False)
ax.grid(axis="y", color="#e3e7e6", lw=1)
ax.tick_params(colors=INK)
fig.subplots_adjust(right=0.62, left=0.12, bottom=0.13, top=0.97)
fig.savefig(B / "cc_vs_cq.png", facecolor="white")
