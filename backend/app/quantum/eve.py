"""Eve: intercept-and-resend on the channel that carries the participants' qubits."""

import random

from qiskit import ClassicalRegister, QuantumCircuit


class InterceptResend:
    """Measures each target qubit in a random X/Y basis and resends what she saw (qubit 1 = holder 1)."""

    def __init__(self, targets: tuple[int, ...] = (1,)) -> None:
        self.targets = tuple(targets)

    def choose(self, rng: random.Random) -> tuple[str, ...]:
        return tuple("XY"[rng.getrandbits(1)] for _ in self.targets)   # one random bit per basis

    def apply(self, qc: QuantumCircuit, choice: tuple[str, ...]) -> QuantumCircuit:
        reg = ClassicalRegister(len(self.targets), "eve")
        qc.add_register(reg)
        for k, (q, basis) in enumerate(zip(self.targets, choice, strict=True)):
            if basis == "Y":
                qc.sdg(q)
            qc.h(q)
            qc.measure(q, reg[k])
            qc.h(q)
            if basis == "Y":
                qc.s(q)
        return qc
