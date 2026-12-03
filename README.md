# Quantum Secret Sharing: N-party secret sharing on GHZ states

Team 6 capstone for Quantum Computing (lecturer: Ms. HENG Sovanmonynuth).

The vault encrypts a PDF with AES-256-GCM under a 256-bit key. It can distribute that key
using HBB over an N+1-qubit GHZ state, or use Shamir sharing to let any k of N holders
reconstruct it. Qiskit Aer simulates the quantum channels. An intercept-and-resend attack
raises the check-round error rate from around 0% to around 25% and aborts distribution.

**Scenario:** three founders, Alice, Bob and Charlie, keep a confidential PDF in a vault. Its key is
split between them, and the PDF opens only when all three agree (or any k of N, if that rule is chosen).

**Live:** https://qss.chanraksa.com. Every push to `main` builds the images and deploys them
(`.github/workflows/images.yml`).

## Run it

### With Docker (everything in one command)

```bash
make data-key                    # once: put the output in backend/.env as QSS_DATA_KEY=…
export QSS_DB_PASSWORD=…         # the password Compose gives its Postgres
docker compose up --build        # or: make up
```

- Web app: http://localhost:3200
- API docs: http://localhost:8000/docs

Stop with `docker compose down` (or `make down`). The frontend waits for the backend's
health check before starting, and the backend waits for Postgres and migrates it on start.
Sessions are kept in the `qss-db` volume. Backend settings can go in `backend/.env` (see `.env.example`).

### Locally (for development, with hot reload)

Needs Node 22+, Python 3.12+, and [uv](https://docs.astral.sh/uv/).

```bash
make install
make db    # needs a local Postgres: creates and migrates the qss and qss_test databases
make dev   # backend :8000 + frontend :3200
```

Sessions are kept in Postgres when `backend/.env` sets `QSS_DATABASE_URL` and `QSS_DATA_KEY` (see
`.env.example`; `make data-key` prints a key). Without them the backend keeps sessions in memory, and they
are gone when it restarts.

The vault uses the FastAPI backend by default, in Docker too. `NEXT_PUBLIC_DATA_SOURCE=mock make frontend`
runs it in the browser with no backend, and the page then shows a "Mock mode" banner.

Run `make test` for the backend (`make test-db` to include the Postgres tests) and `make typecheck` for the frontend.

## Layout

```
frontend/                     Next.js and Motion
  src/app/                    routes and shared styles
  src/components/             onboarding, vault steps, and UI components
  src/hooks/                  vault workflow and health state
  src/domain/                 vault types, protocol summaries, and formatting
  src/services/               contracts and API/mock selection
  src/data/{api,mock,shared}/  FastAPI adapter, mock adapter, and sample files
  next.config.ts              forwards /api/* to FastAPI

backend/                      FastAPI, Qiskit Aer, and cryptography
  app/api/routes/             HTTP endpoints and file responses
  app/schemas/                request and response models
  app/services/               vault orchestration and other use cases
  app/quantum/                QRNG, GHZ, HBB, Eve, Mermin checks, and noise
  app/crypto/                 AES-GCM, XOR, Shamir, and ML-KEM-768 envelopes
  app/domain/                 vault sessions and simulated holders
  app/repositories/           the session store: in memory, or Postgres (secrets encrypted at rest)
  migrations/                 Alembic migrations for the Postgres tables
  notebooks/                  modules 01–06 and evaluation
  tests/                      backend regression tests

docker-compose.yml            frontend, backend and Postgres containers
```

## Vault API

| Request | Input and result |
|---|---|
| `POST /api/vault/create` | Upload `file` as multipart form data. Returns the vault ID and encryption details. |
| `POST /api/vault/{id}/distribute` | Send `holders`, `rule`, and optionally `k`, `eve`, `noise` (`none` or `high`), or `seed`. Returns the round transcript, verdict, and shares on acceptance. |
| `POST /api/vault/{id}/keygen` | Makes fresh ML-KEM-768 key pairs for the vault and each holder, each from a 64-byte QRNG seed. Returns the public keys. |
| `POST /api/vault/{id}/seal` | Any-k only: seals each Shamir share with L = HKDF(ss ‖ q) and has its holder open it. Returns one envelope per holder. |
| `POST /api/vault/{id}/reconstruct` | Send the holder IDs in `present`. Returns whether the reconstructed key passed AES-GCM authentication and met the access rule. |
| `POST /api/vault/{id}/unlock` | Returns the decrypted PDF inline after successful reconstruction. Returns HTTP 409 if the vault is still locked. |

| `GET /api/vault/{id}` | The session so far: what each step answered last time, for a page that reloads mid-way. |
| `DELETE /api/vault/{id}` | Start over: deletes the vault, its holders and its log. |

`GET /api/vault/{id}/audit` returns the vault's event history. A vault ID is 128 random bits, and anyone who has
it can act on the vault: there are no accounts yet.

## Status

| Piece | State |
|---|---|
| Onboarding, health check, and API/mock switch | Implemented |
| Vault creation, reconstruction, unlock, and audit | Implemented |
| All-holder HBB and targeted Eve | Implemented |
| Any-k Shamir over HBB and ML-KEM links | Implemented |
| Noise sweeps, readout mitigation, randomness tests, scaling, and method comparison | Evaluation only, in Notebooks 04 and 06; not part of the app |
| Error correction and privacy amplification | Not built: future work |
| Dishonest holder | Not built: future work |

### Known limits

There is no error correction or key confirmation on the quantum channel, so noise can damage the
shares even when the check rounds pass.

This is why the app offers only the clean, noisy (`high`) and Eve channels. With mild noise
(0.5% gate and readout error, a level since removed from the app):

- **All holders:** e is about 4.6%, below the 11% limit, so shares are issued, but they XOR to a
  wrong key. The AES-GCM tag refuses it at reconstruction: in 10 seeded runs, 10 were accepted and
  0 opened.
- **Any k:** the two ends of a damaged link hold different keys, so the vault aborts without issuing
  shares (10 of 10 runs).

Noise and an eavesdropper look the same to the check rounds; both lead to an abort. Only
intercept-and-resend is modelled. Everything runs on a simulator. The demo API returns K for display. Participants are
simulated on the server, so their private keys and shares are stored there, encrypted under `QSS_DATA_KEY`;
in a real deployment they would stay on each participant's device.

## Validation

| Browser scenario (real backend) | Result |
|---|---|
| All three holders, clean channel | Opened the original PDF, with 0% check-round error |
| Any two of three holders, clean channel | Opened the original PDF, with 0% check-round error |
| Eve on Bob's link | Aborted with no shares at 24.2% check-round error |
| High-noise channel | Aborted with no shares at 28.2% check-round error |

The saved Notebook 06 run (full mode) passed all 88 regression checks, with none pending. In the full security
sweep, all 20 clean runs were accepted and all 20 intercept-and-resend runs aborted.
The mean error rate with Eve was 25.3%.
To reproduce the evaluation, follow the [Notebook 06 run instructions](backend/notebooks/README.md#run-module-6).

## Owners (from the plan)

- Quantum core: Sao Visal, Chey Rotana (`app/quantum/ghz, bases, hbb, sifting, simulator`)
- Security & noise: Man Arafat, Rith Seyhak (`app/quantum/eve, noise`)
- Application: Ory Chanraksa, Keo Hengneitong (`frontend/`, `app/crypto`, `app/services`)

## References

- Hillery, Bužek & Berthiaume (1999), *Quantum secret sharing*, Phys. Rev. A 59, 1829.
- Xiao, Long, Deng & Pan (2004), *Efficient multiparty quantum-secret-sharing schemes*, Phys. Rev. A 69, 052307.
- Cleve, Gottesman & Lo (1999), *How to share a quantum secret*, PRL 83, 648.
- Basak et al. (2023), Qiskit implementation of GHZ-based secret sharing.
