/** Yeni koşunun tohumu: yük sapmasını ve kartların sırasını belirler. Rastgelelik yalnız burada; indirgeyici tohumu eylemden alır. */
const MAX = 999_999;

export function newSeed(previous: number): number {
  const seed = 1 + Math.floor(Math.random() * MAX);
  return seed === previous ? (seed % MAX) + 1 : seed;
}
