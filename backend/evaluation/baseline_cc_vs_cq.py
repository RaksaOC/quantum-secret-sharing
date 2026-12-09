"""CC vs CQ: the same job (protect a 32-byte key for n holders and deliver it) done three ways.

A  CC  classical split (XOR for all-n, Shamir for 2-of-3), shares sent in the clear
B  CC  the same split, each share sealed to its holder with ML-KEM-768 + AES-GCM   (fair baseline)
C  CQ  ours: HBB on GHZ states makes the shares (all-n) or per-holder link keys (2-of-3), then ML-KEM as in B

Key generation is done once up front for B and C alike and is not timed. One warm-up per config is dropped.
Run from backend/:  uv run python evaluation/baseline_cc_vs_cq.py evaluation/results/baseline

First run outside git on 5 December 2026 (00:21), in a temporary folder. Copied here on 9 December
2026 with its results (results/baseline/), adding only the sys.path line so it runs from this
folder. The report's classical-baseline paragraph (Section 4.13.1) quotes results/baseline/summary.csv.
A rerun on 9 December gave 38x (95% interval 36 to 39) for three holders: timings vary by run and machine.
"""

import csv
import random
import statistics as st
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))  # backend/, for the app package

from app.crypto import shamir, xor_split
from app.crypto.pqc import generate_keypair, open_share, seal_share
from app.quantum.eve import InterceptResend
from app.quantum.hbb import run_protocol
from app.quantum.mermin import verdict

OUT = Path(sys.argv[1])
OUT.mkdir(parents=True, exist_ok=True)
SEEDS = range(20)
VID = "bench"


def ms(f):
    t = time.perf_counter()
    r = f()
    return r, (time.perf_counter() - t) * 1000


def deliver(parts, keys, q=None):
    """Seal each (x, share) to its holder and open it again; return the opened shares."""
    out = []
    for i, (x, y) in enumerate(parts):
        link = q[i] if q else b""
        env = seal_share(x, y, keys[i].public_key(), VID, link)
        out.append((x, open_share(env, keys[i], VID, link)))
    return out


def run(method, rule, n, seed, keys, eve=False):
    rng = random.Random(seed)
    key = rng.randbytes(32)
    info = {"qubits_per_holder": 0, "accepted": None}
    if rule == "all":
        if method == "C":
            attack = InterceptResend((1,)) if eve else None
            res = run_protocol(n, key=key, attack=attack, rng=rng, check_fraction=0.25)
            info.update(qubits_per_holder=len(res.rounds), accepted=verdict(res)["accept"])
            if not info["accepted"]:
                return False, info
            parts = list(enumerate(res.shares, 1))
        else:
            parts = list(enumerate(xor_split.split(key, n, rng), 1))
        got = parts if method == "A" else deliver(parts, keys)
        return xor_split.combine([y for _, y in got]) == key, info
    # 2-of-3
    parts = shamir.split(key, 2, n, rng)
    q = None
    if method == "C":
        q, ok, rounds = [], True, 0
        for x, _ in parts:
            link = rng.randbytes(32)
            res = run_protocol(1, key=link, attack=InterceptResend((1,)) if (eve and x == 1) else None,
                               rng=rng, check_fraction=0.25)
            v = verdict(res)
            ok &= v["accept"] and res.check_rounds > 0
            rounds += len(res.rounds)
            q.append(link)
        info.update(qubits_per_holder=rounds // n, accepted=ok)
        if not ok:
            return False, info
    got = parts if method == "A" else deliver(parts, keys, q)
    return shamir.recover(got[:2]) == key, info


rows = []
configs = [("all", n) for n in (3, 5, 8, 10)] + [("2of3", 3)]
for rule, n in configs:
    keys = [generate_keypair(random.Random(1000 + i)) for i in range(n)]
    for method in "ABC":
        run(method, rule, n, 999, keys)  # warm-up, dropped
        for seed in SEEDS:
            (ok, info), t = ms(lambda: run(method, rule, n, seed, keys))
            rows.append({"rule": rule, "holders": n, "method": method, "seed": seed, "ms": t, "ok": ok, **info})
    print(rule, n, "done", flush=True)

# Eve on holder 1: C must abort; A and B cannot notice a copied share
eve_rows = []
for rule, n in [("all", 3), ("2of3", 3)]:
    keys = [generate_keypair(random.Random(1000 + i)) for i in range(n)]
    for seed in SEEDS:
        _, info = run("C", rule, n, seed, keys, eve=True)
        eve_rows.append({"rule": rule, "seed": seed, "caught": not info["accepted"]})

with open(OUT / "trials.csv", "w", newline="") as f:
    w = csv.DictWriter(f, fieldnames=rows[0].keys())
    w.writeheader()
    w.writerows(rows)


def boot_ratio(c, b, reps=4000, r=random.Random(7)):
    vals = sorted(st.median(r.choices(c, k=len(c))) / st.median(r.choices(b, k=len(b))) for _ in range(reps))
    return vals[int(0.025 * reps)], vals[int(0.975 * reps)]


summary = []
for rule, n in configs:
    get = lambda m: [x["ms"] for x in rows if x["rule"] == rule and x["holders"] == n and x["method"] == m]
    rec = {"rule": rule, "holders": n}
    for m in "ABC":
        v = get(m)
        q = st.quantiles(v, n=4)
        rec[f"{m}_median_ms"] = round(st.median(v), 3)
        rec[f"{m}_iqr_ms"] = f"{q[0]:.3f}-{q[2]:.3f}"
        rec[f"{m}_ok"] = sum(x["ok"] for x in rows if x["rule"] == rule and x["holders"] == n and x["method"] == m)
    lo, hi = boot_ratio(get("C"), get("B"))
    rec["C_over_B"] = round(st.median(get("C")) / st.median(get("B")), 1)
    rec["C_over_B_95ci"] = f"{lo:.1f}-{hi:.1f}"
    rec["C_qubits_per_holder"] = st.median(x["qubits_per_holder"] for x in rows
                                           if x["rule"] == rule and x["holders"] == n and x["method"] == "C")
    summary.append(rec)

with open(OUT / "summary.csv", "w", newline="") as f:
    w = csv.DictWriter(f, fieldnames=summary[0].keys())
    w.writeheader()
    w.writerows(summary)
for r in summary:
    print(r)
for rule in ("all", "2of3"):
    print("Eve caught", rule, sum(e["caught"] for e in eve_rows if e["rule"] == rule), "/ 20")
