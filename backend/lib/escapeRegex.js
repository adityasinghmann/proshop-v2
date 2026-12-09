// Escapes user input for safe use inside a RegExp (prevents regex injection
// and catastrophic-backtracking patterns like `(a+)+$`).
export const escapeRegex = (s) =>
  String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
