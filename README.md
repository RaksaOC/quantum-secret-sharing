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

The students acknowledge the use of ChatGPT and Claude (Sonnet 5.5 and Opus 5.5) to correct grammar and lightly
restructure the documentation, explain concepts and code, and help debug and refine the user interface. The
prompts used are "Correct the grammar of this section and tighten its structure without changing the meaning" and
"Assist in debugging this issue, or suggest a syntax fix or give snippet" The output from these prompts was used to polish the README and notebook text, and to
guide changes that the students then reviewed and applied to the interface.

For the code, AI assisted only with debugging, explaining code, styling, theming, UI refinements and animations, generic components (mostly on the frontend). The students wrote most of the core code (backend), and
reviewed, tested and verified all AI-assisted parts.

While the students acknowledge the usage of AI, the students maintain that they, Sao Visal, Chey Rotana, Man
Arafat, Rith Seyhak, Ory Chanraksa and Keo Hengneitong, are the sole creators of this work and take full
responsibility for the content therein, as outlined in CADT policies.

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


