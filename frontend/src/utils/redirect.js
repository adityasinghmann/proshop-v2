// Only allow same-site relative redirects (blocks //evil.com and absolute URLs).
export const safeRedirect = (value, fallback = '/') =>
  typeof value === 'string' &&
  value.startsWith('/') &&
  !value.startsWith('//') &&
  !value.includes('\\')
    ? value
    : fallback;

export const passwordProblems = (pw) => {
  const problems = [];
  if (pw.length < 8) problems.push('at least 8 characters');
  if (pw.length > 72) problems.push('at most 72 characters');
  if (!/[A-Za-z]/.test(pw)) problems.push('a letter');
  if (!/\d/.test(pw)) problems.push('a number');
  return problems;
};
