"""The report's app-level runs, made through the running backend's API (POST /api/vault/{id}/distribute):

  1. the recorded run, seed 2026, three holders (Table 6)
  2. the app's heavy-noise channel (p = 6%, r = 3%) over seeds 2026-2045 (Section 4.13.1, Security)
  3. the suppression sweep, off and on, over seeds 2026-2045 (Section 4.13.1, Suppression)

First run outside git on 4 December 2026 as three throwaway scripts in a temporary folder; those
scripts were lost, so this file rebuilds them from the commands kept in the session log, unchanged
in what they send and count. Their original printed output is in results/app_runs_2026-12-04.txt.

Run from backend/, with the API up on localhost:8000 (make up, or uvicorn):
  uv run python evaluation/app_runs.py ../frontend/public/samples/board-minutes-2026-11.pdf
"""
import json
import statistics as st
import subprocess
import sys
import urllib.request

B = sys.argv[2] if len(sys.argv) > 2 else "http://localhost:8000/api/vault"
pdf = sys.argv[1]
out = subprocess.run(["curl", "-s", "-F", f"file=@{pdf};type=application/pdf", f"{B}/create"],
                     capture_output=True, text=True, check=True).stdout
sid = json.loads(out)["data"]["session_id"]
H = [{"id": "alice", "name": "Alice"}, {"id": "bob", "name": "Bob"}, {"id": "charlie", "name": "Charlie"}]
SEEDS = range(2026, 2046)


def dist(**kw):
    body = {"holders": H, "seed": 2026}
    body.update(kw)
    req = urllib.request.Request(f"{B}/{sid}/distribute", data=json.dumps(body).encode(),
                                 headers={"Content-Type": "application/json"})
    return json.load(urllib.request.urlopen(req))["data"]


def checks(rounds):
    rs = [r for r in rounds if r.get("check")]
    return len(rs), sum(1 for r in rs if r["error"])


def summ(name, d):
    if d.get("links"):  # 2-of-3: one 2-qubit link per holder; a round's parties are [vault, holder]
        links = []
        for i in range(1, len(d["links"]) + 1):
            n, f = checks([r for r in d["rounds"] if r.get("kept") and r.get("parties") == [0, i]])
            links.append(f"link{i} {f} of {n}" + (f" = {f / n:.1%}" if n else ""))
        print(f"{name}: {', '.join(links)}  aborted={d['aborted']} reason={d['reason']}")
        return
    n, f = checks(d["rounds"])
    print(f"{name}: {f} of {n} = {f / n:.1%}  S={d['mermin']['S']:.2f}  aborted={d['aborted']} "
          f"reason={d['reason']} undelivered={d['undelivered']}")


print("== 1. Recorded run, seed 2026 (Table 6)")
summ("Clean", dist())
summ("Eve on Bob", dist(eve=["bob"]))
summ("Heavy noise", dist(noise="high", p=0.06, r=0.03))
summ("Heavy noise + suppression", dist(noise="high", p=0.06, r=0.03, suppress=True))
summ("Eve on Bob 2-of-3", dist(rule="threshold", k=2, eve=["bob"]))

print("\n== 2. Heavy noise (p = 6%, r = 3%) over seeds 2026-2045")
for sup in (False, True):
    es = []
    for s in SEEDS:
        n, f = checks(dist(noise="high", p=0.06, r=0.03, suppress=sup, seed=s)["rounds"])
        es.append(f / n)
    print("suppress", sup, f"mean {st.mean(es):.1%} min {min(es):.1%} max {max(es):.1%}", flush=True)

print("\n== 3. Suppression sweep over seeds 2026-2045 (three holders, 1,024 rounds)")
for p, r in [(0.01, 0), (0.02, 0), (0.03, 0), (0.04, 0), (0.06, 0.03)]:
    for sup in (False, True):
        es, Ss, passed, deliv = [], [], 0, 0
        for s in SEEDS:
            d = dist(noise="high", p=p, r=r, suppress=sup, seed=s)
            n, f = checks(d["rounds"])
            es.append(f / n)
            Ss.append(d["mermin"]["S"])
            passed += (not d["aborted"]) or d["undelivered"]
            deliv += (not d["aborted"]) and not d["undelivered"]
        print(f"p={p:.0%} r={r:.0%} sup={sup!s:5} e={st.mean(es):.1%} S={st.mean(Ss):.2f} "
              f"pass={passed}/20 delivered={deliv}/20", flush=True)
