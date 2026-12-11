export function payableTotal(subtotal: number, shipping = 0) {
  return Math.round((subtotal + shipping) * 100) / 100;
}
