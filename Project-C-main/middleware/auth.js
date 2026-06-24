const jwt = require('jsonwebtoken');
const User = require('../models/User');

// ── Student auth ──────────────────────────────────────────────────────────────
const authStudent = async (req, res, next) => {
  try {
    const token = req.headers.authorization?.split(' ')[1]
      || req.cookies?.token
      || req.headers['x-auth-token'];

    if (!token) return res.status(401).json({ success: false, message: 'No token. Please login.' });

    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(decoded.id).select('-password -otp');
    if (!user || !user.isActive) return res.status(401).json({ success: false, message: 'User not found or inactive.' });

    req.user = user;
    next();
  } catch (err) {
    if (err.name === 'TokenExpiredError') return res.status(401).json({ success: false, message: 'Session expired. Please login again.' });
    return res.status(401).json({ success: false, message: 'Invalid token.' });
  }
};

// ── Admin auth ────────────────────────────────────────────────────────────────
const authAdmin = (req, res, next) => {
  const key = req.headers['x-admin-key'];
  if (key !== process.env.ADMIN_KEY) {
    return res.status(401).json({ success: false, message: 'Unauthorized' });
  }
  next();
};

// ── Generate JWT ──────────────────────────────────────────────────────────────
const generateToken = (userId) => {
  return jwt.sign({ id: userId }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '7d'
  });
};

module.exports = { authStudent, authAdmin, generateToken };
