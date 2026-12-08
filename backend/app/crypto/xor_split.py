import random


def xor_bytes(*parts: bytes) -> bytes:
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
    if n < 1:
        raise ValueError("need at least one share")
    others = [rng.randbytes(len(secret)) for _ in range(n - 1)]
    return others + [xor_bytes(secret, *others)]


def combine(shares: list[bytes]) -> bytes:
    return xor_bytes(*shares)
