# Quantum Secret Sharing: N-party secret sharing on GHZ states

Team 6 capstone for Quantum Computing (lecturer: Ms. HENG Sovanmonynuth).

The vault encrypts a PDF with AES-256-GCM under a 256-bit key. It can distribute that key
using HBB over an N+1-qubit GHZ state, or use Shamir sharing to let any k of N holders
reconstruct it. Qiskit Aer simulates the quantum channels. An intercept-and-resend attack
raises the check-round error rate from around 0% to around 25% and aborts distribution.

**Scenario:** an encrypted payroll database backup. Its key is split between the Security Director,
the IT Administrator and the Compliance Officer, and is restored only when all of them agree.

## Run it

### With Docker (everything in one command)

```bash
docker compose up --build        # or: make up
```

- Web app: http://localhost:3200
- API docs: http://localhost:8000/docs

Stop with `docker compose down` (or `make down`). The frontend waits for the backend's
health check before starting. Backend settings can go in `backend/.env` (see `.env.example`).

### Locally (for development, with hot reload)

Needs Node 22+, Python 3.12+, and [uv](https://docs.astral.sh/uv/).

```bash
make install
NEXT_PUBLIC_DATA_SOURCE=api make dev   # backend :8000 + frontend :3200
```

Run `make test` for the backend and `make typecheck` for the frontend. Set
`NEXT_PUBLIC_DATA_SOURCE=mock` to run the in-browser demo.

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
  app/repositories/           in-memory session store
  notebooks/                  modules 01–06 and evaluation
  tests/                      backend regression tests

docker-compose.yml            local frontend and backend containers
```

## Vault API

| Request | Input and result |
|---|---|
| `POST /api/vault/create` | Upload `file` as multipart form data. Returns the vault ID and encryption details. |
| `POST /api/vault/{id}/distribute` | Send `holders`, `rule`, and optionally `k`, `eve`, `noise`, or `seed`. Returns the round transcript, verdict, and shares on acceptance. |
| `POST /api/vault/{id}/reconstruct` | Send the holder IDs in `present`. Returns whether the reconstructed key passed AES-GCM authentication and met the access rule. |
| `POST /api/vault/{id}/unlock` | Returns the decrypted PDF inline after successful reconstruction. Returns HTTP 409 if the vault is still locked. |

`GET /api/vault/{id}/audit` returns the vault's event history.

## Status

| Piece | State |
|---|---|
| Onboarding, health check, and API/mock switch | Implemented |
| Vault creation, reconstruction, unlock, and audit | Implemented |
| All-holder HBB, targeted Eve, and readout mitigation report | Implemented |
| Any-k Shamir over HBB and ML-KEM links | Implemented |
| Standalone teaching, distribution, QRNG, threshold, and experiment routes | Scaffolded |
| Classical versus quantum comparison endpoint | Implemented |

Any-k links have no error correction. Noise can change the measured link key even when
the check rounds pass. The share envelope then fails authentication, and the vault
aborts distribution without issuing shares. The demo API returns K for display, and vault
sessions live in memory until the backend restarts.

## Validation

| Browser scenario with `NEXT_PUBLIC_DATA_SOURCE=api` | Result |
|---|---|
| All three holders, clean channel | Opened the original PDF, with 0% check-round error |
| Any two of three holders, clean channel | Opened the original PDF, with 0% check-round error |
| Eve on Bob's link | Aborted with no shares at 24.2% check-round error |
| High-noise channel | Aborted with no shares at 28.2% check-round error |

Notebook 06 passed all 88 regression checks, with none pending. In the full security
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
