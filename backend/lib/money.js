// All money math happens in integer cents. The API still exposes dollars
// (Number with 2 decimals) for backwards compatibility with the client.

export const toCents = (value) => {
  const n = typeof value === 'string' ? Number.parseFloat(value) : value;
  if (!Number.isFinite(n)) throw new TypeError(`Invalid money value: ${value}`);
  return Math.round(n * 100);
};

export const fromCents = (cents) => Math.round(cents) / 100;

export const formatAmount = (cents) => (Math.round(cents) / 100).toFixed(2);
