"""Shamir secret sharing over GF(2^8), byte by byte (extension b, hybrid K-of-N).

Each share is then delivered over a GHZ/QKD-protected link, so the hand-out stays
spy-detectable. A fully quantum threshold scheme (Cleve–Gottesman–Lo) needs qutrits and
is listed as further work.
"""

import random


def gf_mul(a: int, b: int) -> int:
    """Multiply two bytes in GF(2^8), the AES field (polynomial 0x11B)."""
    p = 0
    while b:
        if b & 1:
            p ^= a
        a <<= 1
        if a & 0x100:
            a ^= 0x11B
        b >>= 1
    return p


def gf_inv(a: int) -> int:
    """1 / a in GF(2^8), using a^254 = a^-1."""
    if a == 0:
        raise ZeroDivisionError("0 has no inverse in GF(2^8)")
    result, base, e = 1, a, 254
    while e:
        if e & 1:
            result = gf_mul(result, base)
        base = gf_mul(base, base)
        e >>= 1
    return result


def split(secret: bytes, k: int, n: int, rng: random.Random) -> list[tuple[int, bytes]]:
    """Return n shares (x, y_bytes) for x = 1..n; any k of them recover the secret.
    rng is the project's random source (QuantumRandom, or random.Random as a stand-in)."""
    if not 2 <= k <= n <= 255:  # x = 1..255: the non-zero bytes of GF(2^8)
        raise ValueError(f"need 2 <= k <= n <= 255, got k={k}, n={n}")
    ys: dict[int, bytearray] = {x: bytearray() for x in range(1, n + 1)}
    for byte in secret:
        coeffs = [byte] + [rng.randrange(256) for _ in range(k - 1)]  # a0 = the secret byte
        for x, column in ys.items():
            y = 0
            for c in reversed(coeffs):  # Horner: a0 + a1*x + a2*x^2 + ...
                y = gf_mul(y, x) ^ c
            column.append(y)
    return [(x, bytes(v)) for x, v in ys.items()]


def recover(shares: list[tuple[int, bytes]]) -> bytes:
    """Lagrange interpolation at x = 0 over GF(2^8)."""
    if not shares:
        raise ValueError("no shares given")
    xs = [x for x, _ in shares]
    if len(set(xs)) != len(xs):
        raise ValueError("duplicate share index")
    length = len(shares[0][1])
    if any(len(y) != length for _, y in shares):
        raise ValueError("all shares must have the same length")
    out = bytearray()
    for pos in range(length):
        total = 0
        for j, (xj, yj) in enumerate(shares):
            num, den = 1, 1
            for m, xm in enumerate(xs):
                if m != j:
                    num = gf_mul(num, xm)
                    den = gf_mul(den, xm ^ xj)
            total ^= gf_mul(yj[pos], gf_mul(num, gf_inv(den)))
        out.append(total)
    return bytes(out)
