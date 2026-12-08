# Quantum Secret Sharing: N-party secret sharing on GHZ states

Team 6 capstone for Quantum Computing (lecturer: Ms. HENG Sovanmonynuth).

The vault encrypts a PDF with AES-256-GCM under a 256-bit key, then shares that key between N holders: all N
through HBB on an N+1-qubit GHZ state, or any k of N with Shamir over quantum links and ML-KEM-768. Qiskit Aer
simulates the quantum channels. An intercept-and-resend attack raises the check-round error rate from about 0% to
about 25%, and the distribution aborts.

**Scenario:** Alice, Bob and Charlie keep a confidential PDF in a vault. It opens only when all three agree (or any
k of N, if that rule is chosen).

**Live:** https://qss.chanraksa.com. Every push to `main` builds and deploys the images (`.github/workflows/images.yml`).

## AI Acknowledgment

### Where AI was used

Paths are from the repository root. Each file listed carries an `AI-assisted` comment at the line it refers to.
Models are named as the students logged them; "ChatGPT" without a version means the version was not recorded.

| Path | Assistant | What it did | Size | Verified with | Understood |
|---|---|---|---|---|---|
| `backend/app/quantum/bases.py` | ChatGPT | Debugged the X/Y rotations and the parity rule | Small | pytest, notebook checks | Yes |
| `backend/app/quantum/hbb.py`, `sifting.py` | ChatGPT | Debugging | Small | pytest, notebook checks | Yes |
| `backend/app/quantum/eve.py`, `mermin.py` | Claude Sonnet 5.5 | Debugging | Small | pytest, notebook checks | Yes |
| `backend/app/quantum/noise.py` | ChatGPT | Qiskit Aer syntax for gate noise p and readout error r | Small | Notebook runs | Yes |
| `backend/app/services/vault_service.py` | Claude, Claude Sonnet 5.5 | Debugged the any-k link key and the ML-KEM steps | Small | pytest | Yes |
| `backend/notebooks/` (03, 04, 05, 06) | ChatGPT, ChatGPT-5, Claude Sonnet 5.5, Copilot (GPT Luna) | Plot and text styling, setup of the noise and randomness experiments, regression-test boilerplate, debugging asserts, explanations | Medium | Notebook reruns, regression checks | Yes |
| `backend/tests/conftest.py`, `test_vault.py`, `test_suppression.py` | ChatGPT-5, ChatGPT | Drafted shared fixtures and the first Module 6 tests; Qiskit syntax for the Y-basis tests | Medium | pytest, Ruff | Yes |
| `frontend/src/components/vault/3-distribute/` (`VaultSetup`, `GhzCircuit`, `PersonBits`, `RoundMap`), `frontend/src/domain/participants.ts` | ChatGPT | Noise sliders, error-suppression switch, noise markers, card and grid styling, default noise values | Medium | Typecheck, browser run | Yes |
| `frontend/src/components/vault/3-distribute/VaultSetup/` | Copilot (GPT Luna) | Styling and colours of the Eve option | Small | Browser run | Yes |
| `GhzCircuit.tsx`, `VaultApp.tsx`, `frontend/src/theme/deep-lab.css`, `ui/base/Icon/Icon.tsx` | Claude | Styling, layout and animation refinements, the dark theme, icons as CSS masks | Medium | Typecheck, browser run | Yes |
| `frontend/src/domain/protocol.ts` | Claude Sonnet 5.5 | Debugging | Small | Typecheck, browser run | Yes |
| Frontend structure, comments and tests | Claude Code (Opus 5.5) | Grouped components by step, moved icons to `public/icons`, trimmed comments, removed tests not tied to results | Medium | Typecheck, pytest, browser run | Yes |
| `README.md`, notebook text | ChatGPT, Claude | Grammar and light restructuring | Small | Reread by the authors | Yes |

### Remarks

- The GHZ, HBB, sifting, Eve, Mermin, crypto and vault logic was written by the students; AI on those files was
  limited to debugging.
- On the frontend the students built the step flow and the circuit; AI helped with styling, theming, animation and
  generic components.

### Prompts used

- "Correct the grammar of this section and tighten its structure without changing the meaning"
- "Assist in debugging this issue, or suggest a syntax fix or give snippet"
- "Explain why this Qiskit circuit gives a different parity than expected for the X and Y bases"
- "Why does this test fail after sifting? Explain the error and suggest a fix"
- "Show the Qiskit Aer syntax for adding depolarising noise to a gate and a readout error"
- "Help debug this ML-KEM encapsulation step, the shared secrets do not match"
- "Write pytest fixtures for a FastAPI test client with an in-memory store"
- "Style this matplotlib plot so the two series are easy to compare"
- "Explain what each of these randomness tests checks and how to read the p-value"
- "Style this card and slider in CSS to match the dark theme"
- "Make this component's layout responsive and reduce the animation"

### How the output was checked

AI-assisted code was checked with pytest (28 tests, 14 against PostgreSQL), Ruff, the TypeScript typecheck, the
notebook regression checks, and browser runs of every scenario in the Validation table below.
The table above gives the check used for each row.

### Statement

The students used ChatGPT (including ChatGPT-5), Claude (Sonnet 5.5, Opus 5.5 and Claude Code), and Copilot
(GPT Luna) to debug and explain code, draft tests and notebook boilerplate, style plots and the interface, and
correct the grammar of the documentation. Every AI-assisted part was reviewed, tested and applied by the students.
The students, Sao Visal, Chey Rotana, Man Arafat, Rith Seyhak, Ory Chanraksa and Keo Hengneitong, remain the
creators of this work and take full responsibility for it, as outlined in CADT policies.

## Run it

**Docker:**

```bash
make data-key                    # once: put the output in backend/.env as QSS_DATA_KEY=…
export QSS_DB_PASSWORD=…
docker compose up --build        # web app :3200, API docs :8000/docs
```

**Locally** (Node 22+, Python 3.12+, [uv](https://docs.astral.sh/uv/)):

```bash
make install
make db    # local Postgres: creates and migrates qss and qss_test
make dev   # backend :8000 + frontend :3200
```

Without `QSS_DATABASE_URL` and `QSS_DATA_KEY` in `backend/.env`, sessions are kept in memory. Run `make test`
(`make test-db` for the Postgres tests) and `make typecheck`.

## Layout

```
frontend/src/components/vault/   one folder per vault step (1-upload … 7-unlock), plus shell/ and shared/
frontend/src/components/ui/      base, controls, math, navigation, overlays
frontend/src/{domain,hooks,services,data}/   types, the vault workflow, and the API adapter
backend/app/quantum/             QRNG, GHZ, HBB, sifting, Eve, Mermin, noise
backend/app/crypto/              AES-GCM, XOR, Shamir, ML-KEM-768
backend/app/services/            the vault, step by step
backend/app/repositories/        sessions in memory or Postgres (secrets encrypted at rest)
backend/notebooks/               modules 01–06 and the evaluation
```

## Vault API

`POST /api/vault/create`, then `/{id}/distribute`, `/{id}/keygen`, `/{id}/seal` (any-k), `/{id}/reconstruct` and
`/{id}/unlock`. `GET /api/vault/{id}` reloads a session, `DELETE` starts over, and `/{id}/audit` lists its events.
Full details are at `:8000/docs`. A vault ID is 128 random bits, and there are no accounts yet.

## Known limits

- There is no error correction on the quantum channel, so noise can damage the shares even when the check rounds
  pass. The app therefore offers only the clean, noisy and Eve channels.
- Noise and an eavesdropper look the same to the check rounds; both abort. Only intercept-and-resend is modelled.
- Everything runs on a simulator. Participants are simulated on the server, so their keys and shares are stored
  there, encrypted under `QSS_DATA_KEY`. The demo API returns K for display.

## Validation

| Scenario (real backend) | Result |
|---|---|
| All three holders, clean channel | Opened the PDF, 0% check-round error |
| Any two of three, clean channel | Opened the PDF, 0% check-round error |
| Eve on Bob's link | Aborted, no shares, 24.2% error |
| High-noise channel | Aborted, no shares, 28.2% error |

Notebook 06 (full mode) passed all 88 regression checks. All 20 clean runs were accepted and all 20 Eve runs
aborted, with a mean error rate of 25.3%. See the [Notebook 06 instructions](backend/notebooks/README.md#run-module-6).

## Owners (from the plan)

- Quantum core: Sao Visal, Chey Rotana (`app/quantum/ghz, bases, hbb, sifting, simulator`)
- Security & noise: Man Arafat, Rith Seyhak (`app/quantum/eve, noise`)
- Application: Ory Chanraksa, Keo Hengneitong (`frontend/`, `app/crypto`, `app/services`)

## References

- Hillery, Bužek & Berthiaume (1999), *Quantum secret sharing*, Phys. Rev. A 59, 1829.
- Xiao, Long, Deng & Pan (2004), *Efficient multiparty quantum-secret-sharing schemes*, Phys. Rev. A 69, 052307.
- Cleve, Gottesman & Lo (1999), *How to share a quantum secret*, PRL 83, 648.
- Basak et al. (2023), Qiskit implementation of GHZ-based secret sharing.


