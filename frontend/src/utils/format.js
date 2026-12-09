const money = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
});

export const formatPrice = (value) => money.format(Number(value) || 0);

export const formatDate = (value, opts = { dateStyle: 'medium' }) =>
  value ? new Intl.DateTimeFormat('en-US', opts).format(new Date(value)) : '—';

export const shortId = (id = '') => `#${String(id).slice(-8).toUpperCase()}`;

/** Human-readable message from an RTK Query / fetch error. */
export const errorMessage = (err, fallback = 'Something went wrong') => {
  if (!err) return fallback;
  if (typeof err === 'string') return err;
  const data = err.data;
  if (data?.errors?.length)
    return `${data.message}: ${data.errors.map((e) => e.message).join(', ')}`;
  if (data?.message) return data.message;
  if (err.status === 'FETCH_ERROR') return 'Network error: is the API running?';
  return err.error || err.message || fallback;
};
