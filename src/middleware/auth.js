const { verifyAccessToken } = require("../utils/jwt");

function getTokenFromReq(req, { cookieName }) {
  const authHeader = req.headers.authorization || "";
  if (authHeader.startsWith("Bearer ")) return authHeader.slice("Bearer ".length).trim();
  if (cookieName && req.cookies?.[cookieName]) return req.cookies[cookieName];
  return null;
}

function requireAuth(req, res, next) {
  try {
    const token = getTokenFromReq(req, { cookieName: process.env.COOKIE_NAME || "access_token" });
    if (!token) return res.status(401).json({ message: "Unauthorized" });

    const decoded = verifyAccessToken(token, { secret: process.env.JWT_SECRET });
    req.user = { id: decoded.sub };
    return next();
  } catch {
    return res.status(401).json({ message: "Unauthorized" });
  }
}

module.exports = { requireAuth, getTokenFromReq };

