"""Eve: intercept-and-resend on the line to some holders (Module 3).

She measures each intercepted qubit in her own random X/Y basis and sends on what she saw.
When her basis differs from the holder's, the GHZ link is broken for that round, which shows
up as about 25% of check rounds breaking the parity rule.
"""

import random

from qiskit import ClassicalRegister, QuantumCircuit


class InterceptResend:
    """Pass to run_protocol(…, attack=InterceptResend(targets=(i,))) to put Eve on holder i's line."""

    def __init__(self, targets: tuple[int, ...] = (1,)):
        raise NotImplementedError("quantum.eve.__init__")

    def choose(self, rng: random.Random) -> tuple[str, ...]:
        """Her own coin per target, per round."""
        raise NotImplementedError("quantum.eve.choose")

    def apply(self, qc: QuantumCircuit, choice: tuple[str, ...]) -> QuantumCircuit:
        """Mid-circuit: rotate into her basis, measure into her register, rotate back (resend)."""
        raise NotImplementedError("quantum.eve.apply")
