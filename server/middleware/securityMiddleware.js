/**
 * Zero-dependency Security Middleware for Baba Roti ERP
 * - Hardened HTTP Security Headers
 * - NoSQL Injection Sanitization (strips $ and . operators)
 * - In-memory IP Rate Limiting (Auth/OTP, Public forms, General API)
 */

function securityHeaders(req, res, next) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('X-XSS-Protection', '1; mode=block');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=()');
  if (process.env.NODE_ENV === 'production' || req.secure) {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  next();
}

function sanitizeValue(val) {
  if (Array.isArray(val)) {
    return val.map(sanitizeValue);
  }
  if (val && typeof val === 'object' && !(val instanceof Date)) {
    const clean = {};
    for (const [k, v] of Object.entries(val)) {
      // Strip MongoDB operator keys ($gt, $ne, $where, etc.) and dotted paths
      if (k.startsWith('$') || k.includes('.')) continue;
      clean[k] = sanitizeValue(v);
    }
    return clean;
  }
  return val;
}

function mongoSanitize(req, res, next) {
  if (req.body && typeof req.body === 'object') req.body = sanitizeValue(req.body);
  if (req.query && typeof req.query === 'object') req.query = sanitizeValue(req.query);
  if (req.params && typeof req.params === 'object') req.params = sanitizeValue(req.params);
  next();
}

function createRateLimiter({ windowMs = 15 * 60 * 1000, max = 100, message = 'Too many requests. Please try again later.' } = {}) {
  const hits = new Map();

  // Periodic cleanup to prevent memory growth
  const cleanupInterval = setInterval(() => {
    const now = Date.now();
    for (const [key, entry] of hits.entries()) {
      if (entry.resetAt <= now) hits.delete(key);
    }
  }, Math.min(windowMs, 5 * 60 * 1000));
  if (cleanupInterval.unref) cleanupInterval.unref();

  return (req, res, next) => {
    const ip = req.ip || req.connection?.remoteAddress || 'unknown';
    const now = Date.now();
    let entry = hits.get(ip);
    if (!entry || entry.resetAt <= now) {
      entry = { count: 0, resetAt: now + windowMs };
      hits.set(ip, entry);
    }
    entry.count += 1;
    if (entry.count > max) {
      const retrySec = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
      res.setHeader('Retry-After', String(retrySec));
      return res.status(429).json({ message });
    }
    next();
  };
}

const authRateLimiter = createRateLimiter({
  windowMs: 5 * 60 * 1000,
  max: 150,
  message: 'Too many login/OTP attempts. Please wait a few minutes and try again.',
});

const publicFormRateLimiter = createRateLimiter({
  windowMs: 5 * 60 * 1000,
  max: 150,
  message: 'Too many requests from this device. Please wait a few minutes.',
});

const apiRateLimiter = createRateLimiter({
  windowMs: 5 * 60 * 1000,
  max: 5000,
  message: 'Rate limit exceeded. Please slow down.',
});

module.exports = {
  securityHeaders,
  mongoSanitize,
  createRateLimiter,
  authRateLimiter,
  publicFormRateLimiter,
  apiRateLimiter,
};
