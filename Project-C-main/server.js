require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const path = require('path');
const fs = require('fs');

const app = express();
const PORT = process.env.PORT || 3000;

// ── Ensure directories exist ──────────────────────────────────────────────────
['public/uploads', 'certificates', 'public/qr'].forEach(d => {
  if (!fs.existsSync(d)) fs.mkdirSync(d, { recursive: true });
});

// ── Security middleware ───────────────────────────────────────────────────────
app.use(helmet({ contentSecurityPolicy: false }));
app.use(cors());

// Razorpay webhook needs raw body — mount before JSON parser
app.use('/api/payment/razorpay/webhook', express.raw({ type: 'application/json' }));

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// ── Rate limiting ─────────────────────────────────────────────────────────────
const registerLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 10, message: { success: false, message: 'Too many requests. Try again later.' } });
const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 20 });
const otpLimiter = rateLimit({ windowMs: 5 * 60 * 1000, max: 5, message: { success: false, message: 'Too many OTP requests. Wait 5 minutes.' } });

// ── Static files ──────────────────────────────────────────────────────────────
app.use(express.static('public'));
app.use('/certificates', express.static('certificates'));

// ── Routes ────────────────────────────────────────────────────────────────────
const authRoutes = require('./routes/auth');
const studentRoutes = require('./routes/student');
const adminRoutes = require('./routes/admin');
const paymentRoutes = require('./routes/payment');

app.use('/api/auth/register', registerLimiter);
app.use('/api/auth/login', loginLimiter);
app.use('/api/auth/send-otp', otpLimiter);
app.use('/api/auth', authRoutes);
app.use('/api/student', studentRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/payment', paymentRoutes);

// Initialize email queue worker
require('./utils/emailQueue');

// ── UPI QR Code endpoint ──────────────────────────────────────────────────────
app.get('/api/upi-qr', async (req, res) => {
  try {
    const QRCode = require('qrcode');
    const amount = process.env.UPI_AMOUNT || '199';
    const upiId = process.env.UPI_ID || 'certifypro@upi';
    const name = encodeURIComponent(process.env.UPI_NAME || 'CertifyPro');
    const upiString = `upi://pay?pa=${upiId}&pn=${name}&am=${amount}&cu=INR&tn=CertifyPro+Internship`;
    const qr = await QRCode.toDataURL(upiString, { width: 300, margin: 2, color: { dark: '#1a5c46', light: '#ffffff' } });
    res.json({ success: true, qr, upiId, amount, name: process.env.UPI_NAME || 'CertifyPro' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Error generating QR.' });
  }
});

// ── Pages ─────────────────────────────────────────────────────────────────────
app.get('/', (req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));
app.get('/portal', (req, res) => res.sendFile(path.join(__dirname, 'public', 'portal.html')));
app.get('/dashboard', (req, res) => res.sendFile(path.join(__dirname, 'public', 'dashboard.html')));
app.get('/admin', (req, res) => res.sendFile(path.join(__dirname, 'public', 'admin.html')));
app.get('/verify', (req, res) => res.sendFile(path.join(__dirname, 'public', 'verify.html')));

// ── MongoDB Connect ───────────────────────────────────────────────────────────
async function connectDB() {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ MongoDB Connected Successfully');
  } catch (err) {
    console.error('❌ MongoDB connection failed:', err.message);
    console.log('\n📋 Make sure you have:');
    console.log('   1. Created a free cluster at mongodb.com/atlas');
    console.log('   2. Added MONGODB_URI to your .env file');
    console.log('   3. Whitelisted your IP in Atlas Network Access\n');
    process.exit(1);
  }
}

// ── Start server ──────────────────────────────────────────────────────────────
connectDB().then(() => {
  app.listen(PORT, () => {
    console.log(`\n🚀 CertifyPro v3 running at http://localhost:${PORT}`);
    console.log(`🔑 Portal:   http://localhost:${PORT}/portal`);
    console.log(`📊 Admin:    http://localhost:${PORT}/admin`);
    console.log(`🔍 Verify:   http://localhost:${PORT}/verify`);
    console.log(`💡 UPI ID:  ${process.env.UPI_ID || 'Set UPI_ID in .env'}`);
    console.log(`📧 Email:   ${process.env.EMAIL_USER || 'Set EMAIL_USER in .env'}`);
    console.log(`💳 Razorpay: ${process.env.RAZORPAY_KEY_ID ? 'Enabled' : 'Not configured'}`);
    console.log(`💳 Cashfree: ${process.env.CASHFREE_APP_ID ? 'Enabled' : 'Not configured'}`);
    console.log(`📬 Redis:    ${process.env.REDIS_URL || 'redis://127.0.0.1:6379 (default)'}\n`);
  });
});

// ── Mongoose disconnect on exit ───────────────────────────────────────────────
process.on('SIGINT', async () => {
  await mongoose.connection.close();
  console.log('\nMongoDB disconnected. Server shutting down.');
  process.exit(0);
});
