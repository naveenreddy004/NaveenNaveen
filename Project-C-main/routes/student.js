const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const Registration = require('../models/Registration');
const User = require('../models/User');
const { authStudent } = require('../middleware/auth');
const { queueEmail } = require('../utils/emailQueue');
const { generateReceiptPDF } = require('../utils/pdfGenerator');

// Multer for payment screenshot
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, 'public/uploads/'),
  filename: (req, file, cb) => cb(null, 'pay_' + Date.now() + path.extname(file.originalname))
});
const uploadPay = multer({ storage, limits: { fileSize: 5 * 1024 * 1024 } });

// ── GET MY DASHBOARD ──────────────────────────────────────────────────────────
router.get('/dashboard', authStudent, async (req, res) => {
  try {
    const reg = await Registration.findOne({ user: req.user._id }).sort({ createdAt: -1 });
    if (!reg) return res.json({ success: true, registration: null, user: req.user });

    const totalTasks = reg.tasks.length;
    const doneTasks = reg.tasks.filter(t => t.completed).length;
    const progress = Math.round((doneTasks / totalTasks) * 100);

    res.json({
      success: true,
      user: req.user,
      registration: reg,
      progress,
      upiDetails: {
        upiId: process.env.UPI_ID || 'certifypro@upi',
        name: process.env.UPI_NAME || 'CertifyPro',
        amount: reg.amount,
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Error fetching dashboard.' });
  }
});

// ── SUBMIT PAYMENT ─────────────────────────────────────────────────────────────
router.post('/submit-payment', authStudent, uploadPay.single('paymentScreenshot'), async (req, res) => {
  try {
    const { utrNumber, notes } = req.body;
    if (!utrNumber || utrNumber.trim().length < 6) {
      return res.status(400).json({ success: false, message: 'Please enter a valid UTR number.' });
    }

    const reg = await Registration.findOne({ user: req.user._id, status: { $nin: ['certificate_sent', 'rejected'] } });
    if (!reg) return res.status(404).json({ success: false, message: 'No active registration found.' });

    if (reg.status === 'payment_submitted' || reg.status === 'payment_verified' || reg.status === 'active') {
      return res.status(400).json({ success: false, message: 'Payment already submitted or verified.' });
    }

    // Save payment details
    reg.payment.method = 'upi_manual';
    reg.payment.utrNumber = utrNumber.trim().toUpperCase();
    reg.payment.screenshotPath = req.file ? req.file.filename : null;
    reg.payment.submittedAt = new Date();
    reg.payment.amount = reg.amount;
    reg.payment.upiId = process.env.UPI_ID;
    reg.payment.notes = notes || null;
    reg.status = 'payment_submitted';

    // Mark payment task done
    const payTask = reg.tasks.find(t => t.title === 'Make Payment');
    if (payTask) { payTask.completed = true; payTask.completedAt = new Date(); }
    reg.tasksCompletedCount = reg.tasks.filter(t => t.completed).length;

    await reg.save();

    // Respond to the user IMMEDIATELY. PDF generation + emails happen in the
    // background — they used to add 5-30s of latency on the request path.
    res.json({
      success: true,
      message: 'Payment submitted! Admin will verify and activate your internship.',
      receiptPath: `/certificates/receipt_${reg.certId}.pdf`
    });

    // Background work (errors logged, never thrown back to client)
    setImmediate(async () => {
      try { await generateReceiptPDF(req.user, reg); }
      catch (e) { console.error('Receipt PDF error:', e.message); }
      queueEmail('paymentReceived', { user: req.user, reg });
      queueEmail('adminPaymentAlert', { user: req.user, reg });
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Failed to submit payment.' });
  }
});

// ── COMPLETE TASK ──────────────────────────────────────────────────────────────
router.post('/complete-task', authStudent, async (req, res) => {
  try {
    const { taskIndex } = req.body;
    const reg = await Registration.findOne({ user: req.user._id });
    if (!reg) return res.status(404).json({ success: false, message: 'Registration not found.' });
    if (reg.status !== 'active') return res.status(400).json({ success: false, message: 'Internship not yet active.' });

    if (taskIndex >= 0 && taskIndex < reg.tasks.length) {
      reg.tasks[taskIndex].completed = true;
      reg.tasks[taskIndex].completedAt = new Date();
    }
    reg.tasksCompletedCount = reg.tasks.filter(t => t.completed).length;

    // If all required tasks done, mark completed
    const allRequired = reg.tasks.filter(t => t.required).every(t => t.completed);
    if (allRequired) reg.status = 'completed';

    await reg.save();
    res.json({ success: true, status: reg.status, tasksCompletedCount: reg.tasksCompletedCount });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Error.' });
  }
});

// ── MARK INTERNSHIP COMPLETE ──────────────────────────────────────────────────
router.post('/mark-complete', authStudent, async (req, res) => {
  try {
    const reg = await Registration.findOne({ user: req.user._id });
    if (!reg) return res.status(404).json({ success: false, message: 'Registration not found.' });
    if (reg.status !== 'active') return res.status(400).json({ success: false, message: 'Cannot mark complete at this stage.' });

    reg.status = 'completed';
    reg.tasks.forEach(t => { if (!t.completed) { t.completed = true; t.completedAt = new Date(); } });
    reg.tasksCompletedCount = reg.tasks.length;
    await reg.save();
    res.json({ success: true, message: 'Internship marked as complete! Certificate pending admin approval.' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Error.' });
  }
});

// ── GET PAYMENT RECEIPT ───────────────────────────────────────────────────────
router.get('/receipt', authStudent, async (req, res) => {
  try {
    const reg = await Registration.findOne({ user: req.user._id });
    if (!reg || !reg.payment.utrNumber) return res.status(404).json({ success: false, message: 'No payment found.' });
    const receiptPath = path.join(__dirname, '..', 'certificates', `receipt_${reg.certId}.pdf`);
    res.download(receiptPath, `Receipt_${reg.certId}.pdf`);
  } catch (err) {
    res.status(500).json({ success: false, message: 'Receipt not found.' });
  }
});

// ── VERIFY CERTIFICATE (public) ───────────────────────────────────────────────
router.get('/verify/:certId', async (req, res) => {
  try {
    const reg = await Registration.findOne({ certId: req.params.certId }).populate('user', 'fullName college course');
    if (!reg) return res.json({ valid: false, message: 'Certificate not found.' });
    res.json({
      valid: true,
      name: reg.user.fullName,
      domain: reg.domain,
      college: reg.user.college,
      course: reg.user.course,
      startDate: reg.startDate,
      endDate: reg.endDate,
      certId: reg.certId,
      status: reg.status,
      issuedAt: reg.sentAt
    });
  } catch (err) {
    res.status(500).json({ valid: false, message: 'Error verifying.' });
  }
});

module.exports = router;
