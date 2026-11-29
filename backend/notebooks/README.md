# Notebooks: six modules, one per team member

| Module | Notebook | Owner | Builds |
|---|---|---|---|
| 1 | `01_quantum_foundations.ipynb` | Person 1 | GHZ, teaching mode, the QRNG, conventions, shared helpers |
| 2 | `02_hbb_protocol.ipynb` | Person 2 | bases, parity rule, rounds, sifting, key and shares, `run_protocol` |
| 3 | `03_security_verification.ipynb` | Person 3 | intercept-and-resend, Mermin S, the accept/abort rule |
| 4 | `04_noise_reliability.ipynb` | Person 4 | noise models, mitigation (readout, ZNE), the bit-flip code |
| 5 | `05_classical_pqc.ipynb` | Person 5 | AES-256-GCM, XOR, Shamir, ML-KEM-768, protected shares, the vault |
| 6 | `06_qrng_evaluation.ipynb` | Person 6 | randomness tests, correctness, security, noise, performance, comparisons, H1–H12 |

## How the modules connect

```
1 Foundations ──► 2 HBB protocol ──► 3 Security & verification ─┐
                                 └─► 4 Noise & reliability ─────┤
5 Classical crypto & PQC ───────────────────────────────────────┤
1 QRNG ──► (the random source for 2, 3, 5)      6 Evaluation ◄──┘
```

## Each notebook

1. **Brief** at the top: what you own, the concepts and formulas, and the interface table (what you provide, what you use).
2. **Build**: `# export` cells with `# TODO` lines. Fill them in, delete the `raise NotImplementedError` line, run the ✓ check below it.
3. **Experiments**: the runs that make your tables and plots.
4. **Deliverables and results** at the bottom: a checklist, and tables to fill in with your numbers, observations and limitations.

## Sharing code without a toolbox

Every notebook starts with the same setup cell. It defines:
- `use("02_hbb_protocol", …)`: runs only the **`# export` cells** of those notebooks, so you get their functions without their experiments.
  Keep your `# export` cells to definitions only.
- `new_rng(seed)`: the project's one random source. It returns Module 1's `QuantumRandom` once that works, and Python's
  `random.Random` as a stand-in before then, so nobody is blocked.

Work in parallel: each module's early sections need little or nothing from the others (Module 3 tests Mermin on hand-made
rounds; Module 5 runs without any quantum module until the vault). The full runs light up as the modules they use are finished.

## Run

```bash
cd backend
uv run jupyter lab        # open notebooks/
```

## Run Module 6

Run from `backend/notebooks` in the Git checkout. Module 6 reads the pinned
Module 1–3 notebook exports from Git objects, so the current branch's other
notebooks can stay as they are. A shallow checkout may need to fetch the
upstream branches first.

```powershell
cd backend/notebooks
$env:OMP_NUM_THREADS = "1"
$env:QSS_EVAL_MODE = "quick"
uv run --with scipy --with nbconvert python -m nbconvert --to notebook --execute --ExecutePreprocessor.timeout=900 --output-dir=out/module6-quick --output=06_qrng_evaluation.executed.ipynb 06_qrng_evaluation.ipynb
$env:QSS_EVAL_MODE = "full"
uv run --with scipy --with nbconvert python -m nbconvert --to notebook --execute --ExecutePreprocessor.timeout=900 --output-dir=out/module6-full --output=06_qrng_evaluation.executed.ipynb 06_qrng_evaluation.ipynb
```

If the project packages, SciPy, and nbconvert are already installed in the
active environment, start the commands at `python -m nbconvert`. Each execution
starts a fresh kernel and reruns the regression checks. Full mode runs the
benchmarks, 20 security seeds, 20 randomness samples per source, and five noise
seeds. The executed notebook, trial CSVs, summaries, plots, and hypothesis table
are written under `out/module6-full`. Start with `hypotheses.csv`,
`provenance.csv`, and `environment.csv`.

By default, Modules 4 and 5 come from the reviewed scaffold commit. You can set
`QSS_MODULE4_REF` or `QSS_MODULE5_REF` to a locally available implemented commit or
ref to rerun with newer exports. The notebook records the resolved commits and
the exact missing functions for pending measurements. `os.urandom` samples,
cryptographic library randomness, and wall-clock timings vary between runs.
