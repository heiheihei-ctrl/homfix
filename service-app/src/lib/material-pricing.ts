export function materialSubtotalCents(unitPrice: number | undefined, quantity: number) {
  if (unitPrice === undefined || !Number.isFinite(unitPrice) || unitPrice < 0) return undefined;
  return Math.round(unitPrice * 100) * quantity;
}
