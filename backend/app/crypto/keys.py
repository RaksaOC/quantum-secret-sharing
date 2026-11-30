import hashlib


def bits_to_bytes(bits: list[int]) -> bytes:
    """Pack 0/1 bits into bytes, most significant bit first."""
    if len(bits) % 8:
        raise ValueError(f"{len(bits)} bits is not a whole number of bytes")
    return bytes(int("".join(map(str, bits[i:i + 8])), 2) for i in range(0, len(bits), 8))


def fingerprint(key: bytes) -> str:
    """Short public identifier for a key: first 8 hex chars of SHA-256. Safe to show in the UI."""
    return hashlib.sha256(key).hexdigest()[:8]
