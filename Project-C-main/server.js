require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');
const path = require('path');
const fs = require('fs');
const logger = require('./utils/logger');

const BRAND = 'avRoN Technologies';
const app = express();
const PORT = process.env.PORT || 3000;

// ── Ensure directories exist ──────────────────────────────────────────────────
['public/uploads', 'certificates', 'public/qr', 'logs'].forEach(d => {
  if (!fs.existsSync(d)) fs.mkdirSync(d, { recursive: true });
});

// ── Security middleware ───────────────────────────────────────────────────────
app.use(helmet({ contentSecurityPolicy: false, crossOriginResourcePolicy: false }));

// CORS — locked down via ALLOWED_ORIGINS env (comma-separated). "*" means open.
const allowed = (process.env.ALLOWED_ORIGINS || '*')
  .split(',').map(s => s.trim()).filter(Boolean);
app.use(cors({
  origin: (origin, cb) => {
    if (!origin || allowed.includes('*') || allowed.includes(origin)) return cb(null, true);
    return cb(new Error('CORS: origin ' + origin + ' is not allowed'));
  },
  credentials: true,
}));

// HTTP request logging → winston file logs
app.use(morgan('combined', { stream: logger.stream }));

// Razorpay webhook needs raw body — mount before JSON parser
app.use('/api/payment/razorpay/webhook', express.raw({ type: 'application/json' }));

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// ── Rate limiting ─────────────────────────────────────────────────────────────
const registerLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 10, message: { success: false, message: 'Too many requests. Try again later.' } });
const loginLimiter    = rateLimit({ windowMs: 15 * 60 * 1000, max: 20 });
// 3 OTP requests per hour per IP+email combination
const otpLimiter      = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 3,
  keyGenerator: (req) => `${req.ip}::${(req.body && req.body.email || '').toLowerCase()}`,
  message: { success: false, message: 'Too many OTP requests. Try again in 1 hour.' }
});

// ── Static files ──────────────────────────────────────────────────────────────
app.use(express.static('public'));
app.use('/certificates', express.static('certificates'));

// ── Routes ────────────────────────────────────────────────────────────────────
const authRoutes    = require('./routes/auth');
const studentRoutes = require('./routes/student');
const adminRoutes   = require('./routes/admin');
const paymentRoutes = require('./routes/payment');

app.use('/api/auth/register', registerLimiter);
app.use('/api/auth/login',    loginLimiter);
app.use('/api/auth/send-otp', otpLimiter);
app.use('/api/auth',    authRoutes);
app.use('/api/student', studentRoutes);
app.use('/api/admin',   adminRoutes);
app.use('/api/payment', paymentRoutes);

// Initialize email queue worker (no-op without REDIS_URL)
require('./utils/emailQueue');

// ── Health check (used by Render / Railway / uptime monitors) ─────────────────
app.get('/api/health', (req, res) => {
  const dbState = ['disconnected', 'connected', 'connecting', 'disconnecting'][mongoose.connection.readyState] || 'unknown';
  res.json({
    status: dbState === 'connected' ? 'ok' : 'degraded',
    service: BRAND,
    uptime_seconds: Math.round(process.uptime()),
    mongo: dbState,
    timestamp: new Date().toISOString(),
  });
});

// ── UPI QR Code endpoint ──────────────────────────────────────────────────────
app.get('/api/upi-qr', async (req, res) => {
  try {
    const QRCode = require('qrcode');
    const amount = process.env.UPI_AMOUNT || '199';
    const upiId  = process.env.UPI_ID || 'avron@upi';
    const name   = encodeURIComponent(process.env.UPI_NAME || BRAND);
    const upiString = `upi://pay?pa=${upiId}&pn=${name}&am=${amount}&cu=INR&tn=avRoN+Internship`;
    const qr = await QRCode.toDataURL(upiString, { width: 320, margin: 2, color: { dark: '#0b2e22', light: '#ffffff' } });
    res.json({ success: true, qr, upiId, amount, name: process.env.UPI_NAME || BRAND });
  } catch (err) {
    logger.error('UPI QR error', err);
    res.status(500).json({ success: false, message: 'Error generating QR.' });
  }
});

// ── Pages ─────────────────────────────────────────────────────────────────────
app.get('/',          (req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));
app.get('/portal',    (req, res) => res.sendFile(path.join(__dirname, 'public', 'portal.html')));
app.get('/dashboard', (req, res) => res.sendFile(path.join(__dirname, 'public', 'dashboard.html')));
app.get('/admin',     (req, res) => res.sendFile(path.join(__dirname, 'public', 'admin.html')));
app.get('/verify',    (req, res) => res.sendFile(path.join(__dirname, 'public', 'verify.html')));

// ── Global error handler ──────────────────────────────────────────────────────
app.use((err, req, res, next) => {
  logger.error(`${req.method} ${req.originalUrl} → ${err.message}`, err);
  if (res.headersSent) return;
  res.status(500).json({ success: false, message: 'Server error.' });
});

// ── MongoDB Connect ───────────────────────────────────────────────────────────
async function connectDB() {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    logger.info(`✅ MongoDB connected`);
  } catch (err) {
    logger.error('❌ MongoDB connection failed', err);
    process.exit(1);
  }
}

// ── Start server ──────────────────────────────────────────────────────────────
connectDB().then(() => {
  app.listen(PORT, () => {
    logger.info(`🚀 ${BRAND} running on port ${PORT}`);
    console.log(`\n🚀 ${BRAND} running at http://localhost:${PORT}`);
    console.log(`🔑 Portal:    http://localhost:${PORT}/portal`);
    console.log(`📊 Admin:     http://localhost:${PORT}/admin`);
    console.log(`🔍 Verify:    http://localhost:${PORT}/verify`);
    console.log(`💚 Health:    http://localhost:${PORT}/api/health`);
    console.log(`📬 Email:     ${process.env.EMAIL_USER || 'not set'}`);
    console.log(`💳 Razorpay:  ${process.env.RAZORPAY_KEY_ID ? 'enabled' : 'not configured'}`);
    console.log(`📬 Redis:     ${process.env.REDIS_URL ? 'connected (Bull queue active)' : 'not set (direct send)'}`);
    console.log(`🛡️  CORS:      ${allowed.join(', ')}\n`);
  });
});

// ── Graceful shutdown ─────────────────────────────────────────────────────────
process.on('SIGINT', async () => {
  logger.info('SIGINT received, closing MongoDB and shutting down.');
  await mongoose.connection.close();
  process.exit(0);
});
process.on('unhandledRejection', (reason) => { logger.error('Unhandled rejection', reason); });
process.on('uncaughtException',  (err)    => { logger.error('Uncaught exception', err); });
