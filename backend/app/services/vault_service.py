"""The vault, end to end. This is Module 5's create_vault / request_access, split into the
web app's steps and wired to the quantum layer:

    create        QRNG → K (256 bits) → AES-256-GCM(PDF, aad = filename)
    distribute    all-N:  GHZ/HBB over N+1 qubits locks K into N shares (mask M = K ⊕ R)
                  any-k:  Shamir(K) → per holder: a 2-qubit HBB link key Q (both ends keep it)
                  both:   check rounds → e and Mermin S → accept / abort (raw numbers decide)
    keygen        fresh ML-KEM-768 key pairs for the vault and every holder
    seal          any-k only: ML-KEM-768 to each holder's ek, L = HKDF(ss ‖ Q) → sealed share, opened
    reconstruct   each present holder seals their share to the vault (ML-KEM) → XOR or Lagrange → candidate
    unlock        AES-GCM decrypt with the candidate: right key → the PDF, wrong key → InvalidTag

Each step's answer is kept in session.results, so `snapshot` can give a reloaded page every step back.
"""

from itertools import zip_longest

from cryptography.exceptions import InvalidTag
from pydantic import BaseModel

from app.core.config import get_settings
from app.core.errors import VaultStateError
from app.crypto import aes, shamir, xor_split
from app.crypto.pqc import generate_keypair, open_share, seal_share
from app.crypto.xor_split import xor_bytes
from app.domain.models import SimHolder, VaultSession
from app.quantum.bases import expected_parity
from app.quantum.eve import InterceptResend
from app.quantum.hbb import HbbResult, run_protocol
from app.quantum.mermin import mermin_bounds, verdict
from app.quantum.noise import build_noise_model
from app.quantum.qrng import new_rng
from app.repositories.session_store import SessionStore
from app.schemas.vault import (
    CreateOut,
    DistributeOut,
    DistributeRequest,
    EnvelopeOut,
    KemKeyOut,
    KeygenOut,
    LinkOut,
    MerminOut,
    ReconstructOut,
    ReconstructRequest,
    RoundOut,
    SealOut,
    SessionOut,
    ShareOut,
)

STEPS = ("create", "distribute", "keygen", "seal", "reconstruct")
"""The steps whose answers a session keeps, in order. Re-running one undoes the ones after it."""


def _record(session: VaultSession, step: str, out: BaseModel) -> None:
    session.results[step] = out.model_dump(mode="json")
    for later in STEPS[STEPS.index(step) + 1 :]:
        session.results.pop(later, None)


HEAD = 16
"""Bytes of each key or ciphertext the UI shows."""


def _ek_out(owner: str, ek) -> KemKeyOut:
    raw = ek.public_bytes_raw()
    return KemKeyOut(owner=owner, ek_bytes=len(raw), ek_head_hex=raw[:HEAD].hex())


def _envelope_out(holder_id: str, envelope, opened: bool) -> EnvelopeOut:
    return EnvelopeOut(
        holder_id=holder_id,
        ct_bytes=len(envelope.ct),
        sealed_bytes=len(envelope.sealed.nonce) + len(envelope.sealed.ciphertext),
        opened=opened,
    )


# ── step 2: create ────────────────────────────────────────────────────────────────────────
def create(store: SessionStore, filename: str, data: bytes) -> CreateOut:
    rng = new_rng()
    key = rng.randbytes(32)
    # 128 bits: whoever has the id can act on the vault, so it must not be guessable
    session_id = rng.randbytes(16).hex()
    sealed = aes.encrypt(key, data, filename.encode())
    session = VaultSession(session_id, filename, sealed, key)
    session.log("created")

    ciphertext, tag = sealed.ciphertext[:-16], sealed.ciphertext[-16:]
    out = CreateOut(
        session_id=session.id,
        sealed_size=len(sealed.nonce) + len(sealed.ciphertext),
        nonce_hex=sealed.nonce.hex(),
        cipher_head_hex=ciphertext[:24].hex(),
        tag_hex=tag.hex(),
        key_hex=key.hex(),
    )
    _record(session, "create", out)
    store.add(session)
    return out


# ── step 3: distribute ────────────────────────────────────────────────────────────────────
def _rounds_out(res: HbbResult, parties: list[int]) -> list[RoundOut]:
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
                error=broken if check else None,
            )
        )
    return rounds


def distribute(store: SessionStore, session_id: str, req: DistributeRequest) -> DistributeOut:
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
    unknown = set(req.eve) - holder_numbers.keys()
    if unknown:
        raise VaultStateError("Eve must target selected holders")
    tapped = sorted({holder_numbers[holder_id] for holder_id in req.eve})

    rng = new_rng(req.seed)
    p, r = (req.p, req.r) if req.noise == "high" else (0.0, 0.0)
    settings = get_settings()
    threshold = settings.abort_threshold
    options = {
        "rng": rng,
        "noise_model": build_noise_model(p, r),
        "check_fraction": settings.check_fraction,
        "suppress": req.suppress and req.noise == "high",
    }
    mask = None
    links = None
    pending = {}
    mermin = None
    holders = []

    if req.rule == "all":
        n_qubits = n + 1
        attack = InterceptResend(tuple(tapped)) if tapped else None
        res = run_protocol(n, key=key, attack=attack, **options)
        metrics = verdict(res, threshold)
        passed = metrics["accept"] and res.check_rounds > 0
        # A low error rate passes the test, yet each broken key round leaves a wrong bit in the
        # holders' answers; without key error correction the shares would not give back K.
        undelivered = passed and xor_split.combine(res.shares) != key
        accepted = passed and not undelivered
        error_rate = metrics["e"]
        quantum, classical = mermin_bounds(n_qubits)
        mermin = MerminOut(S=metrics["S"], quantum=quantum, classical=classical)
        rounds = _rounds_out(res, list(range(n_qubits)))
        if accepted:
            mask = res.mask
            for x, (holder, share) in enumerate(zip(req.holders, res.shares, strict=True), 1):
                holders.append(SimHolder(holder.id, holder.name, x, share=share))
    else:
        links = []
        link_rates = []
        link_rounds = []
        for person, (x, share) in zip(req.holders, shamir.split(key, k, n, rng), strict=True):
            holder = SimHolder(person.id, person.name, x)
            q = rng.randbytes(32)
            attack = InterceptResend((1,)) if x in tapped else None
            res = run_protocol(1, key=q, attack=attack, **options)
            link_accepted = verdict(res, threshold)["accept"] and res.check_rounds > 0
            # The share is sealed later (step 5), once the holder has an ML-KEM key pair.
            if link_accepted:
                holder.q = res.shares[0]
                pending[x] = (share, q)
            links.append(
                LinkOut(q_hex=q.hex(), accepted=link_accepted, delivered=link_accepted and holder.q == q)
            )
            link_rates.append(res.error_rate)
            link_rounds.append(_rounds_out(res, [0, x]))
            holders.append(holder)

        accepted = all(link.accepted and link.delivered for link in links)
        undelivered = any(link.accepted and not link.delivered for link in links)
        error_rate = max(link_rates)
        rounds = [
            round_ for group in zip_longest(*link_rounds) for round_ in group if round_ is not None
        ]
        for index, round_ in enumerate(rounds):
            round_.index = index

    reason = "ok" if accepted else ("spy" if tapped else "noise")
    shares = None
    if accepted:
        made = (
            {h.x: h.share for h in holders}
            if req.rule == "all"
            else {x: y for x, (y, _) in pending.items()}
        )
        shares = [ShareOut(holder_id=h.id, x=h.x, hex=made[h.x].hex()) for h in holders]
    out = DistributeOut(
        rounds=rounds,
        aborted=not accepted,
        reason=reason,
        undelivered=undelivered,
        mermin=mermin,
        links=links,
        shares=shares,
    )
    with store.edit(session_id) as session:
        session.mode = req.rule if accepted else None
        session.k = k if accepted else None
        session.holders = holders if accepted else []
        session.mask = mask
        session.pending = pending if accepted else {}
        session.vault_dk = None
        session.candidate = None
        if accepted:
            session.log("distributed", mode=req.rule, k=k, n=n, e=error_rate)
        else:
            session.log("aborted", reason=reason, e=error_rate)
        _record(session, "distribute", out)
    return out


# ── step 5: ML-KEM ────────────────────────────────────────────────────────────────────────
def keygen(store: SessionStore, session_id: str) -> KeygenOut:
    """5.1: everyone makes a fresh ML-KEM-768 key pair from a QRNG seed. Private keys stay with their owners."""
    with store.edit(session_id) as session:
        if not session.holders:
            raise VaultStateError("Distribute the shares before making key pairs")
        rng = new_rng()  # each key pair's 64-byte seed comes from the QRNG
        session.vault_dk = generate_keypair(rng)
        for holder in session.holders:
            holder.dk = generate_keypair(rng)
            if session.mode == "threshold":
                holder.share = None  # new keys: the share has to be sealed again
        session.candidate = None
        session.log("keygen", pairs=len(session.holders) + 1)
        out = KeygenOut(
            vault=_ek_out("vault", session.vault_dk.public_key()),
            holders=[_ek_out(h.id, h.ek) for h in session.holders],
        )
        _record(session, "keygen", out)
        return out


def seal(store: SessionStore, session_id: str) -> SealOut:
    """5.3, any-k mode: the vault encapsulates to each holder's ek and seals their Shamir share
    with L = HKDF(ss ‖ q); the holder decapsulates with dk and opens it with their own end of q."""
    with store.edit(session_id) as session:
        if session.mode != "threshold":
            raise VaultStateError("Only any-k mode sends shares out; all-N shares never travel")
        if session.vault_dk is None or any(h.dk is None for h in session.holders):
            raise VaultStateError("Make the ML-KEM key pairs first")
        deliveries = []
        for holder in session.holders:
            y, q = session.pending[holder.x]
            envelope = seal_share(holder.x, y, holder.ek, session.id, q)
            holder.share = open_share(envelope, holder.dk, session.id, holder.q)
            deliveries.append(_envelope_out(holder.id, envelope, holder.share is not None))
        session.log("sealed", shares=len(deliveries))
        out = SealOut(deliveries=deliveries)
        _record(session, "seal", out)
        return out


# ── step 6: reconstruct ───────────────────────────────────────────────────────────────────
def reconstruct(
    store: SessionStore, session_id: str, req: ReconstructRequest
) -> ReconstructOut:
    with store.edit(session_id) as session:
        dk = session.vault_dk
        if dk is None:
            raise VaultStateError("Make the ML-KEM key pairs before reconstructing")
        ek = dk.public_key()
        present = set(req.present)
        parts = []
        refused_share = False
        envelopes = []
        for holder in session.holders:
            if holder.id not in present or holder.share is None:
                continue
            envelope = seal_share(holder.x, holder.share, ek, session.id)
            share = open_share(envelope, dk, session.id)
            envelopes.append(_envelope_out(holder.id, envelope, share is not None))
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
        came = [h.name or h.id for h in session.holders if h.id in present]
        session.log("reconstructed" if ok else "refused", have=have, need=need, came=came)
        out = ReconstructOut(
            ok=ok,
            have=have,
            need=need,
            combined_hex=candidate.hex(),
            envelopes=envelopes,
        )
        _record(session, "reconstruct", out)
        return out


# ── step 7: unlock ────────────────────────────────────────────────────────────────────────
def unlock(store: SessionStore, session_id: str) -> tuple[str, bytes]:
    with store.edit(session_id) as session:
        if session.candidate is None or session.sealed is None:
            raise VaultStateError("Reconstruct the key successfully before unlocking")
        try:
            data = aes.decrypt(session.candidate, session.sealed, session.filename.encode())
        except InvalidTag as exc:
            raise VaultStateError("Vault authentication failed") from exc
        session.log("opened")
        return session.filename, data


def audit(store: SessionStore, session_id: str) -> list[dict]:
    return [event.copy() for event in store.get(session_id).audit]


# ── the session: reload and start over ────────────────────────────────────────────────────
def snapshot(store: SessionStore, session_id: str) -> SessionOut:
    """What every step answered last time, so a reloaded page can show them all again."""
    session = store.get(session_id)
    return SessionOut(session_id=session.id, filename=session.filename, **session.results)


def delete(store: SessionStore, session_id: str) -> None:
    """Start over: the vault, its holders and its log are gone. No error if it already was."""
    store.delete(session_id)
