// Validates and replaces req.body / req.query / req.params with the parsed
// (coerced, stripped) result of the given zod schemas.
export const validate =
  ({ body, query, params } = {}) =>
  (req, _res, next) => {
    try {
      if (params) req.params = params.parse(req.params);
      if (query) {
        const parsed = query.parse(req.query);
        Object.defineProperty(req, 'query', { value: parsed, writable: true });
      }
      if (body) req.body = body.parse(req.body ?? {});
      next();
    } catch (err) {
      next(err);
    }
  };
