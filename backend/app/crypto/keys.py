def bits_to_bytes(bits: list[int]) -> bytes:
    """Pack a list of 0/1 into bytes, most significant bit first."""
    if len(bits) % 8:
        raise ValueError(f"need a multiple of 8 bits, got {len(bits)}")
    if any(b not in (0, 1) for b in bits):
        raise ValueError("bits must be 0 or 1")
    out = bytearray()
    for i in range(0, len(bits), 8):
        value = 0
        for b in bits[i : i + 8]:
            value = (value << 1) | b
        out.append(value)
    return bytes(out)
