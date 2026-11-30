"""The vault, end to end. This is Module 5's create_vault / request_access, split into the
web app's steps and wired to the quantum layer:

    create        QRNG → K (256 bits) → AES-256-GCM(PDF, aad = filename)
    distribute    all-N:  GHZ/HBB over N+1 qubits locks K into N shares (mask M = K ⊕ R)
                  any-k:  Shamir(K) → per holder: 2-qubit HBB link key Q + ML-KEM-768 → HKDF → sealed share
                  both:   check rounds → e and Mermin S → accept / abort (raw numbers decide)
    reconstruct   each present holder seals their share to the vault (ML-KEM) → XOR or Lagrange → candidate
    unlock        AES-GCM decrypt with the candidate: right key → the PDF, wrong key → InvalidTag
"""

import time
from functools import lru_cache
from itertools import zip_longest
from threading import Lock

from cryptography.exceptions import InvalidTag

from app.core.config import get_settings
from app.core.errors import SessionNotFound, VaultStateError
from app.crypto import aes, shamir
from app.crypto.keys import fingerprint
from app.crypto.pqc import generate_keypair, open_share, seal_share
from app.crypto.xor_split import xor_bytes
from app.domain.models import SimHolder, VaultSession
from app.quantum.bases import expected_parity
from app.quantum.eve import InterceptResend
from app.quantum.hbb import HbbResult, run_protocol
from app.quantum.mermin import mermin_bounds, verdict
from app.quantum.mitigation import mitigate_mermin, mitigate_readout
from app.quantum.noise import NOISE_LEVELS, build_noise_model
from app.quantum.qrng import new_rng
from app.repositories.session_store import SessionStore
from app.schemas.vault import (
    CreateResponse,
    DistributeRequest,
    DistributeResponse,
    LinkOut,
    MerminOut,
    Mitigated,
    QrngInfo,
    ReconstructRequest,
    ReconstructResponse,
    RoundOut,
    ShareOut,
)

_create_lock = Lock()


@lru_cache
def _server_dk():
    """The vault server's own ML-KEM-768 key pair, for shares sent back at access time."""
    return generate_keypair()


# ── step 2: create ────────────────────────────────────────────────────────────────────────
def create(store: SessionStore, filename: str, data: bytes) -> CreateResponse:
    start = time.perf_counter()
    rng = new_rng()
    key = rng.randbytes(32)
    session_id = rng.randbytes(4).hex()
    qrng_ms = (time.perf_counter() - start) * 1000
    sealed = aes.encrypt(key, data, filename.encode())
    session = VaultSession(session_id, filename, sealed, key, fingerprint(key))
    session.log("created")
    with _create_lock:
        while True:
            try:
                store.get(session.id)
            except SessionNotFound:
                store.save(session)
                break
            start = time.perf_counter()
            session.id = rng.randbytes(4).hex()
            qrng_ms += (time.perf_counter() - start) * 1000

    ciphertext, tag = sealed.ciphertext[:-16], sealed.ciphertext[-16:]
    return CreateResponse(
        session_id=session.id,
        filename=filename,
        size=len(data),
        sealed_size=len(sealed.nonce) + len(sealed.ciphertext),
        nonce_hex=sealed.nonce.hex(),
        cipher_head_hex=ciphertext[:24].hex(),
        tag_hex=tag.hex(),
        key_hex=key.hex(),
        key_fingerprint=session.key_fingerprint,
        qrng=QrngInfo(jobs=rng.jobs, bits_used=rng.bits_used, ms=qrng_ms),
    )


# ── step 3: distribute ────────────────────────────────────────────────────────────────────
def _rounds_out(res: HbbResult, parties: list[int], eve_at: int) -> list[RoundOut]:
    """The protocol's rounds in the shape the round explorer shows."""
    checks = {round_.index for round_ in res.check}
    rounds = []
    for round_ in res.rounds:
        parity = expected_parity(round_.bases)
        check = round_.index in checks
        broken = parity is not None and sum(round_.results) % 2 != parity
        rounds.append(
            RoundOut(
                index=round_.index,
                parties=parties,
                bases=round_.bases,
                bits=round_.results,
                kept=parity is not None,
                check=check,
                parity=parity,
                broken=broken,
                flipped=eve_at if broken and eve_at else None,
                error=broken if check else None,
            )
        )
    return rounds


def distribute(store: SessionStore, session_id: str, req: DistributeRequest) -> DistributeResponse:
    session = store.get(session_id)
    key = session.key
    if key is None or session.sealed is None:
        raise VaultStateError("Create the encrypted vault before distributing shares")

    n = len(req.holders)
    if not 2 <= req.k <= n:
        raise VaultStateError(f"k must be between 2 and {n}, got {req.k}")
    k = n if req.rule == "all" else req.k
    holder_numbers = {holder.id: x for x, holder in enumerate(req.holders, 1)}
    if len(holder_numbers) != n:
        raise VaultStateError("Holder IDs must be unique")
    eve_at = 0
    if req.eve is not None:
        if req.eve not in holder_numbers:
            raise VaultStateError("Eve must target a selected holder")
        eve_at = holder_numbers[req.eve]

    start = time.perf_counter()
    rng = new_rng(req.seed)
    p, r = NOISE_LEVELS[req.noise]
    settings = get_settings()
    threshold = settings.abort_threshold
    options = {
        "rng": rng,
        "noise_model": build_noise_model(p, r),
        "check_fraction": settings.check_fraction,
    }
    mask = None
    links = None
    mermin = None
    holders = []

    if req.rule == "all":
        n_qubits = n + 1
        attack = InterceptResend((eve_at,)) if eve_at else None
        res = run_protocol(n, key=key, attack=attack, **options)
        metrics = verdict(res, threshold)
        accepted = metrics["accept"] and res.check_rounds > 0
        error_rate = metrics["e"]
        quantum, classical = mermin_bounds(n_qubits)
        mermin = MerminOut(S=metrics["S"], quantum=quantum, classical=classical)
        rounds = _rounds_out(res, list(range(n_qubits)), eve_at)
        if accepted:
            mask = res.mask
            for x, (holder, share) in enumerate(zip(req.holders, res.shares, strict=True), 1):
                holders.append(SimHolder(holder.id, holder.name, x, share=share))
    else:
        n_qubits = 2
        links = []
        link_rounds = []
        for person, (x, share) in zip(req.holders, shamir.split(key, k, n, rng), strict=True):
            holder = SimHolder(person.id, person.name, x)
            q = rng.randbytes(32)
            attack = InterceptResend((1,)) if x == eve_at else None
            res = run_protocol(1, key=q, attack=attack, **options)
            link_accepted = verdict(res, threshold)["accept"] and res.check_rounds > 0
            if link_accepted:
                envelope = seal_share(x, share, holder.ek, session.id, q)
                holder.share = open_share(envelope, holder.dk, session.id, res.shares[0])
            links.append(
                LinkOut(
                    holder_id=holder.id,
                    error_rate=res.error_rate,
                    check_rounds=res.check_rounds,
                    accepted=link_accepted,
                    delivered=holder.share is not None,
                )
            )
            link_rounds.append(_rounds_out(res, [0, x], eve_at if attack else 0))
            holders.append(holder)

        accepted = all(link.accepted and link.delivered for link in links)
        error_rate = max(link.error_rate for link in links)
        rounds = [
            round_ for group in zip_longest(*link_rounds) for round_ in group if round_ is not None
        ]
        for index, round_ in enumerate(rounds):
            round_.index = index

    mitigated = None
    if r > 0:
        mitigated = Mitigated(
            e=max(0.0, mitigate_readout(error_rate, r, n_qubits)),
            S=min(mermin.quantum, mitigate_mermin(mermin.S, r, n_qubits)) if mermin else None,
        )
    reason = "ok" if accepted else ("spy" if eve_at else "noise")
    shares = None
    if accepted:
        shares = [
            ShareOut(holder_id=h.id, x=h.x, hex=h.share.hex())
            for h in holders
            if h.share is not None
        ]
    with session.lock:
        session.mode = req.rule if accepted else None
        session.k = k if accepted else None
        session.holders = holders if accepted else []
        session.mask = mask
        session.candidate = None
        if accepted:
            session.log("distributed", mode=req.rule, k=k, n=n, e=error_rate)
        else:
            session.log("aborted", reason=reason, e=error_rate)
        store.save(session)

    return DistributeResponse(
        n_qubits=n_qubits,
        rounds=rounds,
        kept=sum(round_.kept for round_ in rounds),
        checks=sum(round_.check for round_ in rounds),
        errors=sum(round_.error is True for round_ in rounds),
        error_rate=error_rate,
        threshold=threshold,
        aborted=not accepted,
        reason=reason,
        mermin=mermin,
        mitigated=mitigated,
        links=links,
        shares=shares,
        mask_hex=mask.hex() if mask is not None else None,
        noise={"p": p, "r": r},
        qrng_jobs=rng.jobs,
        ms=(time.perf_counter() - start) * 1000,
    )


# ── step 5: reconstruct ───────────────────────────────────────────────────────────────────
def reconstruct(
    store: SessionStore, session_id: str, req: ReconstructRequest
) -> ReconstructResponse:
    session = store.get(session_id)
    with session.lock:
        dk = _server_dk()
        ek = dk.public_key()
        present = set(req.present)
        parts = []
        envelope_bytes = 0
        refused_share = False
        for holder in session.holders:
            if holder.id not in present or holder.share is None:
                continue
            envelope = seal_share(holder.x, holder.share, ek, session.id)
            envelope_bytes = envelope.size
            share = open_share(envelope, dk, session.id)
            if share is None or len(share) != 32:
                refused_share = True
            else:
                parts.append((envelope.x, share))

        have, need = len(parts), session.k or 0
        candidate = b""
        if parts and not refused_share:
            candidate = (
                xor_bytes(*(share for _, share in parts))
                if session.mode == "all"
                else shamir.recover(parts)
            )
        ok = False
        if candidate and session.sealed is not None:
            try:
                aes.decrypt(candidate, session.sealed, session.filename.encode())
            except InvalidTag:
                pass
            else:
                ok = 0 < need <= have

        session.candidate = candidate if ok else None
        session.log("reconstructed" if ok else "refused", have=have, need=need)
        store.save(session)
        return ReconstructResponse(
            ok=ok,
            have=have,
            need=need,
            combined_hex=candidate.hex(),
            combined_fingerprint=fingerprint(candidate) if candidate else "",
            key_fingerprint=session.key_fingerprint,
            envelope_bytes=envelope_bytes,
        )


# ── step 6: unlock ────────────────────────────────────────────────────────────────────────
def unlock(store: SessionStore, session_id: str) -> tuple[str, bytes]:
    session = store.get(session_id)
    with session.lock:
        if session.candidate is None or session.sealed is None:
            raise VaultStateError("Reconstruct the key successfully before unlocking")
        try:
            data = aes.decrypt(session.candidate, session.sealed, session.filename.encode())
        except InvalidTag as exc:
            raise VaultStateError("Vault authentication failed") from exc
        session.log("opened")
        store.save(session)
        return session.filename, data


def audit(store: SessionStore, session_id: str) -> list[dict]:
    session = store.get(session_id)
    with session.lock:
        return [event.copy() for event in session.audit]
