const nodemailer = require('nodemailer');

function transporter() {
  return nodemailer.createTransport({
    service: 'gmail',
    auth: { user: process.env.EMAIL_USER, pass: process.env.EMAIL_PASS }
  });
}

const fmt = (d) => d ? new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'long', year: 'numeric' }) : '—';
const BASE_URL = () => process.env.BASE_URL || 'http://localhost:3000';

const head = () => `<!DOCTYPE html><html><head><meta charset="UTF-8"><style>
*{margin:0;padding:0;box-sizing:border-box;}
body{background:#f0f4f3;font-family:'Segoe UI',Arial,sans-serif;}
.w{max-width:580px;margin:28px auto;background:#fff;border-radius:12px;overflow:hidden;box-shadow:0 4px 24px rgba(0,0,0,.10);}
.h{background:#0b2e22;padding:28px;text-align:center;}
.h-logo{font-size:24px;font-weight:800;color:#fff;letter-spacing:.04em;}
.h-logo span{color:#38d996;}
.h-tag{font-size:11px;color:rgba(255,255,255,.45);margin-top:3px;letter-spacing:.1em;}
.b{padding:32px;}
.b h2{font-size:20px;font-weight:700;color:#111;margin-bottom:10px;}
.b p{font-size:14px;color:#444;line-height:1.75;margin-bottom:12px;}
.info{background:#f5faf8;border-left:4px solid #1a5c46;border-radius:0 8px 8px 0;padding:14px 18px;margin:18px 0;}
.row{display:flex;justify-content:space-between;padding:5px 0;border-bottom:1px solid #e5eeea;font-size:13px;}
.row:last-child{border:none;}
.lbl{color:#666;}.val{font-weight:700;color:#111;}
.chip{background:#0b2e22;color:#fff;text-align:center;padding:11px;border-radius:8px;font-size:16px;letter-spacing:3px;font-weight:700;margin:16px 0;}
.btn{display:inline-block;background:#1a5c46;color:#fff;padding:12px 28px;border-radius:8px;text-decoration:none;font-size:14px;font-weight:700;}
.otp{background:#0b1f18;border-radius:10px;text-align:center;padding:22px;margin:16px 0;}
.otp-n{font-size:40px;font-weight:800;color:#38d996;letter-spacing:8px;}
.otp-e{font-size:11px;color:rgba(255,255,255,.38);margin-top:5px;}
.receipt{background:#f5faf8;border:1px solid #c3e6d8;border-radius:10px;padding:18px;margin:16px 0;}
.receipt h3{font-size:14px;font-weight:700;color:#0b2e22;margin-bottom:12px;padding-bottom:8px;border-bottom:1px solid #c3e6d8;}
.badge{display:inline-block;background:#d1fae5;color:#065f46;border-radius:20px;font-size:11px;font-weight:700;padding:3px 12px;margin-bottom:6px;}
.utr-box{background:#0b2e22;border-radius:7px;padding:10px 14px;display:flex;justify-content:space-between;align-items:center;margin-top:10px;}
.utr-l{font-size:10px;color:rgba(255,255,255,.4);}
.utr-v{font-size:14px;font-weight:800;color:#38d996;letter-spacing:1px;font-family:monospace;}
.f{background:#f0f4f3;padding:18px;text-align:center;font-size:11px;color:#999;}
.alert{background:#fffbeb;border:1px solid #fde68a;border-radius:8px;padding:12px 16px;font-size:13px;color:#78350f;margin:14px 0;}
</style></head><body><div class="w">
<div class="h"><div class="h-logo">Certify<span>Pro</span></div><div class="h-tag">Internship Certificate Platform</div></div>
<div class="b">`;

const foot = `</div><div class="f">© ${new Date().getFullYear()} CertifyPro · All rights reserved</div></div></body></html>`;

// 1. Registration confirmation
async function sendConfirmationEmail(user, reg) {
  const html = head() + `
    <h2>Dear ${user.fullName},</h2>
    <p>Thank you for registering with <strong>CertifyPro</strong>! Your internship application has been received.</p>
    <div class="info">
      <div class="row"><span class="lbl">Domain</span><span class="val">${reg.domain}</span></div>
      <div class="row"><span class="lbl">Duration</span><span class="val">${reg.duration || '—'}</span></div>
      <div class="row"><span class="lbl">Start Date</span><span class="val">${fmt(reg.startDate)}</span></div>
      <div class="row"><span class="lbl">End Date</span><span class="val">${fmt(reg.endDate)}</span></div>
      <div class="row"><span class="lbl">Package</span><span class="val">${reg.package}</span></div>
      <div class="row"><span class="lbl">Amount</span><span class="val">₹${reg.amount}</span></div>
    </div>
    <div class="chip">${reg.certId}</div>
    <div class="alert">⏳ <strong>Next Step:</strong> Login to your student portal and complete the UPI payment to activate your internship.</div>
    <p style="text-align:center;margin-top:16px;"><a href="${BASE_URL()}/portal" class="btn">Login to Portal →</a></p>
    <p>Best regards,<br><strong>The CertifyPro Team</strong></p>
  ` + foot;

  await transporter().sendMail({
    from: `"CertifyPro" <${process.env.EMAIL_USER}>`,
    to: user.email,
    subject: `✅ Registration Confirmed – ${reg.domain} | CertifyPro`,
    html
  });
  console.log(`✉️ Confirmation sent to ${user.email}`);
}

// 2. OTP email
async function sendOTPEmail(user, otp) {
  const html = head() + `
    <h2>Hello ${user.fullName},</h2>
    <p>Use the OTP below to login to your CertifyPro student portal. Valid for <strong>10 minutes</strong>.</p>
    <div class="otp">
      <div class="otp-n">${otp}</div>
      <div class="otp-e">Expires in 10 minutes · Do not share this code</div>
    </div>
    <p style="font-size:12px;color:#999;">If you didn't request this OTP, ignore this email.</p>
  ` + foot;

  await transporter().sendMail({
    from: `"CertifyPro" <${process.env.EMAIL_USER}>`,
    to: user.email,
    subject: `🔐 Your OTP: ${otp} – CertifyPro Login`,
    html
  });
  console.log(`🔢 OTP sent to ${user.email}`);
}

// 3. Portal invite (2 min after registration)
async function sendPortalInviteEmail(user, reg) {
  const html = head() + `
    <h2>Great news, ${user.fullName}!</h2>
    <p>Your <strong>${reg.domain}</strong> internship application at CertifyPro is ready. Login to your portal to complete payment and activate your internship.</p>
    <p style="text-align:center;margin:20px 0;"><a href="${BASE_URL()}/portal" class="btn">🚀 Login to Your Portal</a></p>
    <div class="info">
      <div class="row"><span class="lbl">Login Email</span><span class="val">${user.email}</span></div>
      <div class="row"><span class="lbl">Next Step</span><span class="val">Complete UPI Payment ₹${reg.amount}</span></div>
    </div>
    <p style="font-size:12px;color:#888;">Portal: <a href="${BASE_URL()}/portal">${BASE_URL()}/portal</a></p>
  ` + foot;

  await transporter().sendMail({
    from: `"CertifyPro" <${process.env.EMAIL_USER}>`,
    to: user.email,
    subject: `🎓 Your Portal is Ready – Login Now | CertifyPro`,
    html
  });
  console.log(`🔗 Portal invite sent to ${user.email}`);
}

// 4. Payment received confirmation (to student)
async function sendPaymentReceivedEmail(user, reg) {
  const html = head() + `
    <h2>Payment Submission Received!</h2>
    <p>Dear <strong>${user.fullName}</strong>, we have received your payment details and are verifying the transaction.</p>
    <div class="receipt">
      <h3>Payment Receipt</h3>
      <span class="badge">⏳ Verification Pending</span>
      <div class="row"><span class="lbl">Student Name</span><span class="val">${user.fullName}</span></div>
      <div class="row"><span class="lbl">Domain</span><span class="val">${reg.domain}</span></div>
      <div class="row"><span class="lbl">Package</span><span class="val">${reg.package}</span></div>
      <div class="row"><span class="lbl">Amount Paid</span><span class="val">₹${reg.payment.amount}</span></div>
      <div class="row"><span class="lbl">UPI ID</span><span class="val">${process.env.UPI_ID || 'certifypro@upi'}</span></div>
      <div class="row"><span class="lbl">Submitted On</span><span class="val">${fmt(reg.payment.submittedAt)}</span></div>
      <div class="utr-box">
        <div class="utr-l">UTR Number (Transaction Reference)</div>
        <div class="utr-v">${reg.payment.utrNumber}</div>
      </div>
    </div>
    <div class="alert">✅ Once our team verifies your payment, your internship will be activated and you'll receive a confirmation email.</div>
    <div class="chip">${reg.certId}</div>
    <p>Best regards,<br><strong>The CertifyPro Team</strong></p>
  ` + foot;

  await transporter().sendMail({
    from: `"CertifyPro" <${process.env.EMAIL_USER}>`,
    to: user.email,
    subject: `💳 Payment Received – UTR ${reg.payment.utrNumber} | CertifyPro`,
    html
  });
  console.log(`💳 Payment receipt sent to ${user.email}`);
}

// 5. Payment verified – internship activated (to student)
async function sendPaymentVerifiedEmail(user, reg) {
  const html = head() + `
    <h2>Payment Verified! 🎉</h2>
    <p>Dear <strong>${user.fullName}</strong>, your payment has been verified and your internship is now <strong>active</strong>!</p>
    <div class="receipt">
      <h3>Payment Confirmation</h3>
      <span class="badge" style="background:#d1fae5;color:#065f46;">✅ Payment Verified</span>
      <div class="row"><span class="lbl">UTR Number</span><span class="val" style="font-family:monospace;">${reg.payment.utrNumber}</span></div>
      <div class="row"><span class="lbl">Amount</span><span class="val">₹${reg.payment.amount}</span></div>
      <div class="row"><span class="lbl">Verified On</span><span class="val">${fmt(reg.payment.verifiedAt)}</span></div>
    </div>
    <div class="info">
      <div class="row"><span class="lbl">Domain</span><span class="val">${reg.domain}</span></div>
      <div class="row"><span class="lbl">Duration</span><span class="val">${reg.duration}</span></div>
      <div class="row"><span class="lbl">Start</span><span class="val">${fmt(reg.startDate)}</span></div>
      <div class="row"><span class="lbl">End</span><span class="val">${fmt(reg.endDate)}</span></div>
    </div>
    <p style="text-align:center;margin:18px 0;"><a href="${BASE_URL()}/portal" class="btn">Go to Dashboard →</a></p>
  ` + foot;

  await transporter().sendMail({
    from: `"CertifyPro" <${process.env.EMAIL_USER}>`,
    to: user.email,
    subject: `✅ Payment Verified – Internship Activated | CertifyPro`,
    html
  });
}

// 6. Admin notification – new payment submitted
async function sendAdminPaymentAlert(user, reg) {
  if (!process.env.ADMIN_EMAIL) return;
  const html = head() + `
    <h2>🔔 New Payment Submitted</h2>
    <p>A student has submitted payment details for admin verification.</p>
    <div class="info">
      <div class="row"><span class="lbl">Student</span><span class="val">${user.fullName}</span></div>
      <div class="row"><span class="lbl">Email</span><span class="val">${user.email}</span></div>
      <div class="row"><span class="lbl">Domain</span><span class="val">${reg.domain}</span></div>
      <div class="row"><span class="lbl">Amount</span><span class="val">₹${reg.payment.amount}</span></div>
      <div class="row"><span class="lbl">UTR Number</span><span class="val" style="font-family:monospace;color:#1a5c46;">${reg.payment.utrNumber}</span></div>
      <div class="row"><span class="lbl">Submitted At</span><span class="val">${fmt(reg.payment.submittedAt)}</span></div>
    </div>
    <div class="chip">${reg.certId}</div>
    <p style="text-align:center;margin:18px 0;"><a href="${BASE_URL()}/admin" class="btn">Open Admin Panel →</a></p>
    <p>Please verify this UTR in your UPI app / bank and approve or reject accordingly.</p>
  ` + foot;

  await transporter().sendMail({
    from: `"CertifyPro System" <${process.env.EMAIL_USER}>`,
    to: process.env.ADMIN_EMAIL,
    subject: `🔔 Payment Submitted – UTR ${reg.payment.utrNumber} – ${user.fullName}`,
    html
  });
}

// 7. Certificate email
async function sendCertificateEmail(user, reg, pdfPath) {
  const verifyUrl = `${BASE_URL()}/verify?id=${reg.certId}`;
  const html = head() + `
    <h2>Congratulations, ${user.fullName}! 🎉</h2>
    <p>You have successfully completed your <strong>${reg.domain}</strong> internship at <strong>CertifyPro</strong>. Your QR-verified certificate is attached!</p>
    <div class="info">
      <div class="row"><span class="lbl">Name</span><span class="val">${user.fullName}</span></div>
      <div class="row"><span class="lbl">Domain</span><span class="val">${reg.domain}</span></div>
      <div class="row"><span class="lbl">Period</span><span class="val">${fmt(reg.startDate)} – ${fmt(reg.endDate)}</span></div>
      <div class="row"><span class="lbl">College</span><span class="val">${user.college || '—'}</span></div>
    </div>
    <div class="chip">${reg.certId}</div>
    <p style="text-align:center;margin:18px 0;"><a href="${verifyUrl}" class="btn">🔍 Verify Certificate</a></p>
    <p style="font-size:12px;color:#888;">📎 PDF certificate attached. Share on LinkedIn or submit to your college!</p>
  ` + foot;

  await transporter().sendMail({
    from: `"CertifyPro" <${process.env.EMAIL_USER}>`,
    to: user.email,
    subject: `🎓 Your Certificate – ${reg.domain} | CertifyPro`,
    html,
    attachments: [{ filename: `Certificate_${reg.certId}.pdf`, path: pdfPath }]
  });
  console.log(`📜 Certificate sent to ${user.email}`);
}

module.exports = {
  sendConfirmationEmail, sendOTPEmail, sendPortalInviteEmail,
  sendPaymentReceivedEmail, sendPaymentVerifiedEmail,
  sendAdminPaymentAlert, sendCertificateEmail
};
