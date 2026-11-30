"""Classical and post-quantum crypto (Module 5). The quantum part ends with key material; this does the rest.

    keys.py       bits <-> bytes, fingerprints
    aes.py        AES-256-GCM (a wrong key fails the tag check)
    xor_split.py  N-of-N XOR shares, also the classical baseline
    shamir.py     K-of-N Shamir over GF(2^8)
    pqc.py        ML-KEM-768 + HKDF hybrid share delivery
"""
