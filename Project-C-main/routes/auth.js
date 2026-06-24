const express = require('express');
const router = express.Router();
const User = require('../models/User');
const Registration = require('../models/Registration');
const { generateToken, authStudent } = require('../middleware/auth');
const { queueEmail } = require('../utils/emailQueue');
const multer = require('multer');
const path = require('path');

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, 'public/uploads/'),
  filename: (req, file, cb) => cb(null, Date.now() + path.extname(file.originalname))
});
const upload = multer({ storage, limits: { fileSize: 2 * 1024 * 1024 } });

// ── REGISTER (Website 1 form) ─────────────────────────────────────────────────
router.post('/register', upload.single('profilePhoto'), async (req, res) => {
  try {
    const { fullName, email, gender, mobile, domain, duration, college, course, startDate, endDate, location, package: pkg } = req.body;
    if (!fullName || !email || !domain || !startDate || !endDate) {
      return res.status(400).json({ success: false, message: 'Required fields missing.' });
    }

    // Check if user exists
    let user = await User.findOne({ email: email.toLowerCase() });
    let isNewUser = false;

    if (!user) {
      isNewUser = true;
      user = new User({
        fullName, email: email.toLowerCase(), gender, mobile,
        college, course, location,
        profilePhoto: req.file ? req.file.filename : null,
      });
      await user.save();
    }

    // Check if already has an active registration
    const existing = await Registration.findOne({ user: user._id, status: { $nin: ['rejected'] } });
    if (existing) {
      return res.status(400).json({ success: false, message: 'You already have an active registration. Please login to your portal.' });
    }

    // Generate cert ID
    const certId = 'CP' + Date.now().toString().slice(-8).toUpperCase();
    const reg = new Registration({
      user: user._id, certId, domain, duration,
      startDate: new Date(startDate), endDate: new Date(endDate),
      package: pkg || 'Certificate Program',
      amount: Number(req.body.amount) || 199,
      status: 'payment_pending'
    });
    reg.initTasks();
    await reg.save();

    // Respond IMMEDIATELY — email is dispatched in background (no await).
    // This was the root cause of the "submit spinner spins forever" bug:
    // awaiting Gmail SMTP on the request path made the response take 10-30s.
    queueEmail('confirmation', { user, reg });

    // Portal invite after 2 minutes. setTimeout is best-effort (lost on restart)
    // but it does not block the response. Wrapped in try/catch for safety.
    setTimeout(() => {
      try {
        queueEmail('portalInvite', { user, reg });
        reg.portalInviteSent = true;
        user.portalInviteSent = true;
        reg.save().catch(e => console.error('reg.save (portalInvite):', e.message));
        user.save().catch(e => console.error('user.save (portalInvite):', e.message));
      } catch (e) { console.error('Portal invite error:', e.message); }
    }, 2 * 60 * 1000);

    return res.json({ success: true, message: 'Registration successful! Check your email.', certId, isNewUser });
  } catch (err) {
    console.error(err);
    if (err.code === 11000) return res.status(400).json({ success: false, message: 'Email already registered.' });
    res.status(500).json({ success: false, message: 'Server error.' });
  }
});

// ── SEND OTP (first login / forgot password) ──────────────────────────────────
router.post('/send-otp', async (req, res) => {
  try {
    const { email } = req.body;
    if (!email) return res.status(400).json({ success: false, message: 'Email required.' });

    const user = await User.findOne({ email: email.toLowerCase() });
    if (!user) return res.status(404).json({ success: false, message: 'No account found with this email. Please register first.' });

    const otp = user.generateOTP();
    await user.save();
    queueEmail('otp', { user, otp });   // fire-and-forget, do not block response

    res.json({ success: true, message: 'OTP sent to your email.', hasPassword: !!user.password });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Failed to send OTP.' });
  }
});

// ── VERIFY OTP + SET PASSWORD (first time login) ──────────────────────────────
router.post('/verify-otp', async (req, res) => {
  try {
    const { email, otp, newPassword } = req.body;
    const user = await User.findOne({ email: email.toLowerCase() });
    if (!user) return res.status(404).json({ success: false, message: 'User not found.' });

    const result = user.verifyOTP(otp);
    if (!result.valid) return res.status(400).json({ success: false, message: result.reason });

    const isFirstLogin = !user.password;

    // If first login, require setting a password
    if (isFirstLogin) {
      if (!newPassword || newPassword.length < 6) {
        return res.status(400).json({ success: false, message: 'Please set a password (min 6 characters).', requirePassword: true });
      }
      user.password = newPassword;
    }

    user.otpVerified = true;
    user.lastLogin = new Date();
    await user.save();

    const token = generateToken(user._id);
    const reg = await Registration.findOne({ user: user._id }).sort({ createdAt: -1 });

    res.json({
      success: true,
      token,
      user: { id: user._id, fullName: user.fullName, email: user.email },
      registration: reg ? { certId: reg.certId, domain: reg.domain, status: reg.status } : null,
      isFirstLogin
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Verification failed.' });
  }
});

// ── LOGIN WITH PASSWORD (returning users) ─────────────────────────────────────
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) return res.status(400).json({ success: false, message: 'Email and password required.' });

    const user = await User.findOne({ email: email.toLowerCase() });
    if (!user) return res.status(404).json({ success: false, message: 'No account found. Please register.' });
    if (!user.password) return res.status(400).json({ success: false, message: 'Please use OTP login for the first time.', requireOTP: true });

    const match = await user.comparePassword(password);
    if (!match) return res.status(400).json({ success: false, message: 'Incorrect password.' });

    user.lastLogin = new Date();
    await user.save();

    const token = generateToken(user._id);
    const reg = await Registration.findOne({ user: user._id }).sort({ createdAt: -1 });

    res.json({
      success: true,
      token,
      user: { id: user._id, fullName: user.fullName, email: user.email },
      registration: reg ? { certId: reg.certId, domain: reg.domain, status: reg.status } : null
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Login failed.' });
  }
});

// ── GET ME (check token) ──────────────────────────────────────────────────────
router.get('/me', authStudent, async (req, res) => {
  try {
    const reg = await Registration.findOne({ user: req.user._id }).sort({ createdAt: -1 });
    res.json({ success: true, user: req.user, registration: reg });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Error fetching profile.' });
  }
});

// ── CHANGE PASSWORD ───────────────────────────────────────────────────────────
router.post('/change-password', authStudent, async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;
    const user = await User.findById(req.user._id);
    if (user.password) {
      const match = await user.comparePassword(currentPassword);
      if (!match) return res.status(400).json({ success: false, message: 'Current password is incorrect.' });
    }
    user.password = newPassword;
    await user.save();
    res.json({ success: true, message: 'Password updated successfully.' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to change password.' });
  }
});

module.exports = router;
