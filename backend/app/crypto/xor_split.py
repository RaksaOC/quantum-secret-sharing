"""N-of-N XOR sharing: all N shares XOR back to the secret; any N − 1 look random."""

import random


def xor_bytes(*parts: bytes) -> bytes:
    """XOR equal-length byte strings together."""
    if len({len(p) for p in parts}) != 1:
        raise ValueError("all parts must have the same length")
    out = bytearray(len(parts[0]))
    for p in parts:
        for i, b in enumerate(p):
            out[i] ^= b
    return bytes(out)


def split(secret: bytes, n: int, rng: random.Random) -> list[bytes]:
    """Classical split: n − 1 random shares, the last = secret ⊕ all the others."""
    raise NotImplementedError("crypto.xor_split.split")


def combine(shares: list[bytes]) -> bytes:
    """K = k1 ⊕ k2 ⊕ … ⊕ kN. With any share missing the result is just noise."""
    raise NotImplementedError("crypto.xor_split.combine")
