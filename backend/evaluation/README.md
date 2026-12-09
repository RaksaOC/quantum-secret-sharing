# Evaluation runs outside the notebooks

The report's Section 4.13.1 quotes two kinds of results:

- **Notebook results**: notebooks 01, 04, 05 and 06. Notebook 06 writes its CSVs and figures to
  `notebooks/out/module6-full/`.
- **The runs in this folder**: they were **first run outside git**, as throwaway scripts in a
  temporary folder on 4–5 December 2026. They were moved here on 9 December 2026 so the numbers can
  be checked and run again.

| File | What it makes | Report |
|---|---|---|
| `baseline_cc_vs_cq.py` | The same job done three ways (A: classical split in the clear, B: classical split + ML-KEM, C: our HBB vault), 20 seeds each | "Classical baseline" paragraph: B 0.20 ms vs C 7.3 ms, about 36 times slower (95% bootstrap interval 34 to 37), and the N = 5, 8, 10 and 2-of-3 times |
| `baseline_chart.py` | `results/baseline/cc_vs_cq.png` from `summary.csv` | The CC vs CQ figure |
| `app_runs.py` | Runs through the app's API: the seed 2026 recorded run, heavy noise over seeds 2026–2045, the suppression sweep | Table 6, "Security" (27.0%, 17.6% to 36.2%) and "Suppression" |

## Results

- `results/baseline/`: `summary.csv`, `trials.csv` and `cc_vs_cq.png`, exactly as produced on
  5 December 2026 at 00:21. Copied unchanged.
- `results/app_runs_2026-12-04.txt`: the original output of the app runs. The scripts themselves
  were lost with the temporary folder. `app_runs.py` rebuilds them from the commands kept in the
  session log.
- `results/app_runs_2026-12-09.txt`: `app_runs.py` run again on 9 December 2026. Every number
  matches 4 December.
  - Commit `285d6fe` (8 December 2026) had changed how each K-of-N link key is made, which moved
    Table 6's "Eve on Bob's 2-of-3 link" row to 26 of 127 (20.5%).
  - On 9 December the 4 December design was restored (Q drawn from the QRNG and carried over the
    link), and the row is back to the report's **37 of 115 (32.2%)**.

## Running them again

From `backend/`:

```bash
# A, B, C baseline (about a minute); timings depend on the machine
uv run python evaluation/baseline_cc_vs_cq.py evaluation/results/baseline
uv run python evaluation/baseline_chart.py evaluation/results/baseline

# app runs: start the API first (make up, or the line below), then
DATABASE_URL= uv run uvicorn app.main:app --port 8000 &
uv run python evaluation/app_runs.py ../frontend/public/samples/board-minutes-2026-11.pdf
```

Running the baseline again overwrites the 5 December files in `results/baseline/`. Write to
another folder if you want to keep them.
