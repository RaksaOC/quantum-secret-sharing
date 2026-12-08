/** GF(2⁸) with the AES polynomial 0x11B, as in backend/app/crypto/shamir.py. */
export function gfMul(a: number, b: number): number {
  let p = 0;
  while (b) {
    if (b & 1) p ^= a;
    a <<= 1;
    if (a & 0x100) a ^= 0x11b;
    b >>= 1;
  }
  return p;
}

export function gfInv(a: number): number {
  if (a === 0) throw new RangeError("0 has no inverse in GF(2^8)");
  let result = 1;
  let base = a;
  for (let e = 254; e; e >>= 1) {
    if (e & 1) result = gfMul(result, base);
    base = gfMul(base, base);
  }
  return result;
}

export function gfEval(coeffs: number[], x: number): number {
  return coeffs.reduceRight((y, c) => gfMul(y, x) ^ c, 0);
}

export function gfInterpolate(points: { x: number; y: number }[]): number[] {
  const coeffs = new Array<number>(points.length).fill(0);
  points.forEach((pj, j) => {
    let basis = [1];
    let den = 1;
    points.forEach((pm, m) => {
      if (m === j) return;
      const next = new Array<number>(basis.length + 1).fill(0);
      basis.forEach((c, i) => {
        next[i + 1] ^= c;
        next[i] ^= gfMul(c, pm.x);
      });
      basis = next;
      den = gfMul(den, pj.x ^ pm.x);
    });
    const scale = gfMul(pj.y, gfInv(den));
    basis.forEach((c, i) => (coeffs[i] ^= gfMul(c, scale)));
  });
  return coeffs;
}
