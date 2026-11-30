"""Shamir K-of-N over GF(2⁸), byte by byte (any-K mode).

Each secret byte is the constant term a₀ of a random polynomial of degree k − 1; share x
is (x, f(x)). Any k points fix the polynomial (Lagrange at x = 0); k − 1 points fit every
possible secret equally well, so they reveal nothing.
"""

import random


def gf_mul(a: int, b: int) -> int:
    """Multiply two bytes in GF(2⁸), the AES field (polynomial 0x11B)."""
    raise NotImplementedError("crypto.shamir.gf_mul")


def gf_inv(a: int) -> int:
    """1 / a in GF(2⁸), using a²⁵⁴ = a⁻¹."""
    raise NotImplementedError("crypto.shamir.gf_inv")


def split(secret: bytes, k: int, n: int, rng: random.Random) -> list[tuple[int, bytes]]:
    """n shares (x, y_bytes) for x = 1 … n; any k of them recover the secret."""
    raise NotImplementedError("crypto.shamir.split")


def recover(shares: list[tuple[int, bytes]]) -> bytes:
    """Lagrange interpolation at x = 0 over GF(2⁸)."""
    raise NotImplementedError("crypto.shamir.recover")
