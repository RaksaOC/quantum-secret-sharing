"use client";

import { GhzMath } from "@/components/ui/GhzMath";
import { MathML, frac, mi, mn, mo, msub } from "@/components/ui/MathML";
import type { Rule } from "@/domain/vault";
import { REFERENCES } from "@/content/references";
import styles from "./HoldingsPanel.module.css";

/* MathML pieces the shared helpers don't cover. Fixed strings only. */
const sup = (b: string, e: string) => `<msup>${b}${e}</msup>`;
const row = (...xs: string[]) => `<mrow>${xs.join("")}</mrow>`;
const sub = (s: string, i: string | number) => msub(mi(s), typeof i === "number" ? mn(i) : mi(i));
const xor = mo("⊕");
const eq = mo("=");
const fn = (name: string, ...args: string[]) => mi(name) + mo("(") + args.join(mo(",")) + mo(")");

type Line = { m: string; label: string; what: string };

/** The symbols the vault uses, in the mode being shown. */
function symbols(all: boolean): Line[] {
  const shared: Line[] = [
    { m: mi("K"), label: "K", what: "256-bit AES key, from the QRNG" },
    { m: mi("K") + "<mo>′</mo>", label: "K prime", what: "the key rebuilt from the shares; equals K only with enough of them" },
  ];
  const quantum: Line[] = all
    ? [
        { m: mi("d"), label: "d", what: "the vault's qubit results" },
        { m: mi("p"), label: "p", what: "the round's rule bit, (#Y / 2) mod 2; R = d ⊕ p" },
        { m: sub("r", "i"), label: "r i", what: "holder i's qubit results, key rounds only" },
        { m: mi("R"), label: "R", what: "XOR of everyone's key bits; the vault works it out from d" },
        { m: mi("M"), label: "M", what: "public mask that ties R to K" },
        { m: sub("S", "i"), label: "S i", what: "holder i's share" },
      ]
    : [
        { m: sub("y", "i"), label: "y i", what: "holder i's Shamir share" },
        { m: sub("q", "i"), label: "q i", what: "holder i's link key, 256 bits: the vault draws it from the QRNG" },
        { m: mi("d"), label: "d", what: "the vault's results on a link" },
        { m: mi("p"), label: "p", what: "the round's rule bit, (#Y / 2) mod 2" },
        { m: sub("r", "i"), label: "r i", what: "holder i's results on their link, key rounds only" },
        { m: sub("R", "i"), label: "R i", what: "d ⊕ p on link i: equals rᵢ when nobody interfered" },
        { m: sub("M", "i"), label: "M i", what: "public mask that carries qᵢ over link i" },
      ];
  const checks: Line[] = [
    { m: mi("e"), label: "e", what: "error rate on the test rounds" },
    ...(all ? [{ m: mi("S"), label: "S", what: "Mermin value: how quantum the correlations are" }] : []),
  ];
  const kem: Line[] = [
    { m: row(mi("ek"), mo(","), mi("dk")), label: "ek, dk", what: "ML-KEM public / private key (V = the vault's)" },
  ];
  return [...shared, ...quantum, ...checks, ...kem];
}

/** The formulas the steps rest on. */
function formulas(all: boolean, n: number): { m: string; label: string; what: string; ghz?: boolean }[] {
  const lines: { m: string; label: string; what: string; ghz?: boolean }[] = [
    { m: fn("AES-GCM", mi("K"), mtx("PDF")) + mo("→") + row(mi("C"), mo(","), mi("nonce"), mo(","), mi("tag")), label: "AES-GCM of K and the PDF gives C, nonce, tag", what: "lock" },
    {
      m:
        `<msup>${mi("AES-GCM")}${row(mo("−"), mn(1))}</msup>` +
        mo("(") +
        [row(mi("K"), "<mo>′</mo>"), mi("C"), mi("nonce"), mi("tag")].join(mo(",")) +
        mo(")") +
        mo("→") +
        mtx("PDF"),
      label: "AES-GCM inverse of K prime, C, nonce and tag gives the PDF",
      what: "unlock: the tag is checked first; a wrong K′ gives ⊥, refused",
    },
  ];
  if (all)
    lines.push(
      { m: "", label: "GHZ state", what: `${n + 1} qubits, all 0 or all 1`, ghz: true },
      { m: row(mtx("keep if "), mi("#Y"), mtx(" is even")), label: "keep a round if the number of Y bases is even", what: "odd: dropped" },
      {
        m: row(sub("d", "j"), xor, sub("r", "1,j"), xor, mo("⋯"), xor, sub("r", "n,j"), eq, mo("("), mi("#Y"), mo("/"), mn(2), mo(")"), mtx(" mod "), mn(2)),
        label: "XOR of everyone's bit in a kept round equals number of Y over 2, mod 2",
        what: "the GHZ rule a spy breaks",
      },
    );
  lines.push({
    m: row(mi("e"), eq, frac(mtx("broken tests"), mtx("tests")), mo("≤"), mn("11%")),
    label: "e equals broken tests over tests, at most 11 percent",
    what: "above 11%: abort, nothing shared",
  });
  if (all)
    lines.push(
      {
        m: row(mi("S"), eq, `<munder>${mo("∑")}${mi("c")}</munder>`, sup(row(mo("("), mo("−"), mn(1), mo(")")), row(sub("m", "c"), mo("/"), mn(2))), sub("E", "c")),
        label: "S equals the sum over c of minus 1 to the m c over 2 times E c",
        what: "Mermin value: c is a basis set with an even number m of Ys, E_c its average ±1 result",
      },
      {
        m: row(sup(mn(2), row(mo("⌊"), mi("N"), mo("/"), mn(2), mo("⌋"))), mo("<"), mi("S"), mo("≤"), sup(mn(2), row(mi("N"), mo("−"), mn(1)))),
        label: "2 to the floor of N over 2, less than S, at most 2 to the N minus 1",
        what: "N qubits: classical limit < S ≤ quantum limit",
      },
      { m: row(mi("M"), eq, mi("K"), xor, mi("R")), label: "M equals K xor R", what: "published" },
      { m: row(sub("S", 1), eq, mi("M"), xor, sub("r", 1), mo(","), mspace(), sub("S", "i"), eq, sub("r", "i")), label: "S1 equals M xor r1, S i equals r i", what: "each share" },
      { m: row(mi("K"), eq, sub("S", 1), xor, mo("⋯"), xor, sub("S", "n")), label: "K equals S1 xor up to S n", what: "all n needed" },
    );
  else
    lines.push(
      { m: row(sub("M", "i"), eq, sub("q", "i"), xor, sub("R", "i")), label: "M i equals q i xor R i", what: "q sent over link i, published" },
      { m: row(sub("q", "i"), eq, sub("M", "i"), xor, sub("r", "i")), label: "q i equals M i xor r i", what: "holder i takes q" },
      {
        m: row(fn("f", mi("x")), eq, mi("K"), mo("+"), sub("a", 1), mi("x"), mo("+"), mo("⋯"), mo("+"), msub(mi("a"), row(mi("k"), mo("−"), mn(1))), sup(mi("x"), row(mi("k"), mo("−"), mn(1)))),
        label: "f of x equals K plus a1 x up to a k minus 1 x to the k minus 1",
        what: "random curve with f(0) = K",
      },
      { m: row(sub("y", "i"), eq, fn("f", mi("i"))), label: "y i equals f of i", what: "each share is one point" },
      { m: row(mi("K"), eq, fn("f", mn(0))), label: "K equals f of 0", what: "any k points rebuild it (Lagrange)" },
    );
  lines.push(
    { m: row(mo("("), mi("ek"), mo(","), mi("dk"), mo(")"), eq, fn("KeyGen", mi("seed"))), label: "ek, dk equals KeyGen of seed", what: "ML-KEM-768; 64-byte seed from the QRNG" },
    { m: row(mo("("), mi("ss"), mo(","), mi("ct"), mo(")"), eq, fn("Encaps", mi("ek"))), label: "ss, ct equals Encaps of ek", what: "sender" },
    { m: row(mi("ss"), eq, fn("Decaps", mi("dk"), mi("ct"))), label: "ss equals Decaps of dk and ct", what: "receiver, same ss" },
    {
      m: all ? row(mi("L"), eq, fn("HKDF", mi("ss"))) : row(mi("L"), eq, fn("HKDF", row(mi("ss"), mo("‖"), mi("q")))),
      label: all ? "L equals HKDF of ss" : "L equals HKDF of ss joined with q",
      what: all ? "seals Sᵢ on the way back" : "seals yᵢ on the way out; needs both secrets",
    },
  );
  return lines;
}

/** Text inside a formula; spaces are made non-breaking so MathML keeps them. */
const mtx = (s: string) => `<mtext>${s.replace(/ /g, "\u00a0")}</mtext>`;
const mspace = () => `<mspace width="0.6em"/>`;

/** The journey, in one line per step. */
const PROCESS = (all: boolean) => [
  "Upload the PDF.",
  "QRNG makes K; AES-256-GCM locks the PDF.",
  all ? "GHZ rounds: everyone measures X or Y; test rounds check e and S." : "One 2-qubit link per holder; test rounds check e.",
  all ? "Vault publishes M = K ⊕ R; each rᵢ becomes Sᵢ." : "QRNG draws each qᵢ; Mᵢ = qᵢ ⊕ Rᵢ hands it over the link. Shamir splits K into y₁…yₙ.",
  all ? "ML-KEM key pairs; holders get ek_V for the way back." : "ML-KEM key pairs; each yᵢ is sealed out with L = HKDF(ss ‖ q).",
  all ? "Each Sᵢ comes back sealed to ek_V; XOR gives K′." : "Any k shares come back sealed to ek_V; Lagrange gives K′.",
  "AES-GCM opens the PDF only if K′ = K.",
];

export function CheatSheet({ rule, n }: { rule: Rule; n: number }) {
  const all = rule === "all";
  return (
    <div className={styles.cheat}>
      <details>
        <summary>Symbols</summary>
        <dl className={styles.syms}>
          {symbols(all).map((l) => (
            <div key={l.label}>
              <dt>
                <MathML label={l.label} markup={l.m} />
              </dt>
              <dd>{l.what}</dd>
            </div>
          ))}
        </dl>
      </details>
      <details>
        <summary>Formulas</summary>
        <ul className={styles.forms}>
          {formulas(all, n).map((l) => (
            <li key={l.label}>
              {l.ghz ? <GhzMath n={n + 1} className={styles.formula} /> : <MathML className={styles.formula} label={l.label} markup={l.m} />}
              <span>{l.what}</span>
            </li>
          ))}
        </ul>
      </details>
      <details>
        <summary>Process</summary>
        <ol className={styles.process}>
          {PROCESS(all).map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ol>
      </details>
      <details>
        <summary>References</summary>
        <ol className={styles.refs}>
          {REFERENCES.map((r) => (
            <li key={r.cite}>
              {r.url ? (
                <a href={r.url} target="_blank" rel="noreferrer">
                  {r.cite}
                </a>
              ) : (
                r.cite
              )}
              <span>
                {r.use}
                {r.abstractOnly && <em className={styles.refTag}>abstract only</em>}
              </span>
            </li>
          ))}
        </ol>
      </details>
    </div>
  );
}
