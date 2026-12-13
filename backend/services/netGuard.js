'use strict';
/**
 * Network guard.
 *  - localOnly: only loopback clients, unless the server was started with
 *    --lan (ORIN_ALLOW_LAN=1), in which case private-network clients are
 *    allowed too (192.168.x.x, 10.x.x.x, 172.16-31.x.x, fc00::/7, link-local).
 *  - sameOrigin: blocks cross-site requests. A random web page must never be
 *    able to call http://localhost:3000/api/... or open ws://localhost:3000/ws
 *    from a visitor's browser and run commands on their machine.
 */
function stripV6(ip) { return (ip || '').replace(/^::ffff:/, ''); }

function isLoopback(ip) {
  ip = stripV6(ip);
  return ip === '127.0.0.1' || ip === '::1' || ip.startsWith('127.');
}

function isPrivate(ip) {
  ip = stripV6(ip);
  if (/^10\./.test(ip)) return true;
  if (/^192\.168\./.test(ip)) return true;
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(ip)) return true;
  if (/^169\.254\./.test(ip)) return true;
  if (/^(fc|fd)/i.test(ip) || /^fe80:/i.test(ip)) return true;
  return false;
}

function allowedClient(ip) {
  if (isLoopback(ip)) return true;
  return process.env.ORIN_ALLOW_LAN === '1' && isPrivate(ip);
}

function localOnly(req, res, next) {
  if (allowedClient(req.socket.remoteAddress || '')) return next();
  return res.status(403).json({ error: 'Forbidden: local access only (start with --lan to allow your private network)' });
}

function originOk(origin, host) {
  if (!origin) return true;               // same-origin GETs & non-browser clients send no Origin
  try { return new URL(origin).host === host; } catch { return false; }
}

function sameOrigin(req, res, next) {
  if (originOk(req.headers.origin, req.headers.host)) return next();
  return res.status(403).json({ error: 'Cross-origin request blocked' });
}

module.exports = { localOnly, sameOrigin, originOk, allowedClient, isLoopback, isPrivate };
