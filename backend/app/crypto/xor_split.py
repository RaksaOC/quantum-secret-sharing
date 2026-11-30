"""N-of-N XOR sharing. In this project the shares come out of HBB; this module is used to
combine them on unlock and as the classical baseline on the comparison page."""

import random


def xor_bytes(*parts: bytes) -> bytes:
    """XOR equal-length byte strings together."""
    if not parts:
        raise ValueError("xor_bytes needs at least one part")
    length = len(parts[0])
    if any(len(p) != length for p in parts):
        raise ValueError("all parts must have the same length")
    out = bytearray(length)
    for p in parts:
        for i, b in enumerate(p):
            out[i] ^= b
    return bytes(out)


def split(secret: bytes, n: int, rng: random.Random) -> list[bytes]:
    """Classical split: n-1 random shares, last = secret ^ all others.
    rng is the project's random source (QuantumRandom, or random.Random as a stand-in)."""
    if n < 1:
        raise ValueError("need at least one share")
    others = [rng.randbytes(len(secret)) for _ in range(n - 1)]
    return others + [xor_bytes(secret, *others)]


def combine(shares: list[bytes]) -> bytes:
    """K = k1 ^ k2 ^ ... ^ kN. With any share missing the result is just noise."""
    return xor_bytes(*shares)
