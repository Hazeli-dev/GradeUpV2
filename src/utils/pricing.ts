// Persentase hemat harga coret, dibulatkan ke bawah agar
// tidak melebih-lebihkan diskon. Null bila tidak ada harga
// coret yang valid (kosong, atau tidak lebih besar dari harga jual).
export function discountPercent(
  price: number,
  compareAtPrice: number | null | undefined
): number | null {
  const compare = Number(compareAtPrice);
  const current = Number(price);
  if (!Number.isFinite(compare) || !Number.isFinite(current)) return null;
  if (compare <= current || current < 0) return null;
  const percent = Math.floor(((compare - current) / compare) * 100);
  return percent >= 1 ? percent : null;
}
