/**
 * avRoN Technologies — Email service
 *
 * Only 3 student-facing emails exist by design:
 *   1. confirmation  — sent after successful registration. Contains the portal
 *                      link AND clear instructions on how to login.
 *   2. otp           — sent when the student requests an OTP.
 *   3. certificate   — sent once the certificate is issued.
 *
 * Older payment / admin-alert emails were intentionally removed so each student
 * receives at most 3 messages from us.
 */
const nodemailer = require('nodemailer');

function transporter() {
  return nodemailer.createTransport({
    service: 'gmail',
    auth: { user: process.env.EMAIL_USER, pass: process.env.EMAIL_PASS },
  });
}

const fmt = (d) => d ? new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'long', year: 'numeric' }) : '—';
const BASE_URL = () => process.env.BASE_URL || 'http://localhost:3000';
const BRAND = 'avRoN Technologies';

const head = () => `<!DOCTYPE html><html><head><meta charset="UTF-8"><style>
*{margin:0;padding:0;box-sizing:border-box;}
body{background:#0b1410;font-family:'Segoe UI',Arial,sans-serif;}
.w{max-width:600px;margin:32px auto;background:#fff;border-radius:18px;overflow:hidden;box-shadow:0 24px 64px rgba(0,0,0,.35);}
.h{background:linear-gradient(135deg,#0b2e22 0%,#143a2c 100%);padding:34px 30px;text-align:center;position:relative;}
.h::after{content:'';position:absolute;inset:0;background-image:linear-gradient(rgba(56,217,150,.05) 1px,transparent 1px),linear-gradient(90deg,rgba(56,217,150,.05) 1px,transparent 1px);background-size:32px 32px;pointer-events:none;}
.h-logo{font-size:26px;font-weight:800;color:#fff;letter-spacing:-.5px;position:relative;}
.h-logo span{color:#38d996;}
.h-tag{font-size:11px;color:rgba(255,255,255,.5);margin-top:6px;letter-spacing:.16em;text-transform:uppercase;position:relative;}
.b{padding:36px 30px;color:#0b1f18;}
.b h2{font-size:22px;font-weight:700;color:#0b2e22;margin-bottom:12px;letter-spacing:-.3px;}
.b p{font-size:14.5px;color:#475467;line-height:1.75;margin-bottom:14px;}
.info{background:#f5faf8;border-left:4px solid #1a5c46;border-radius:0 10px 10px 0;padding:16px 20px;margin:20px 0;}
.row{display:flex;justify-content:space-between;padding:6px 0;border-bottom:1px solid #e5eeea;font-size:13.5px;}
.row:last-child{border:none;}
.lbl{color:#667085;}.val{font-weight:700;color:#0b2e22;}
.chip{background:#0b2e22;color:#38d996;text-align:center;padding:13px;border-radius:10px;font-size:17px;letter-spacing:4px;font-weight:800;margin:18px 0;font-family:'SF Mono',Consolas,monospace;}
.btn{display:inline-block;background:linear-gradient(135deg,#1a5c46,#0b2e22);color:#fff !important;padding:14px 32px;border-radius:10px;text-decoration:none;font-size:14.5px;font-weight:700;box-shadow:0 8px 22px rgba(26,92,70,.25);}
.otp{background:linear-gradient(135deg,#0b2e22,#143a2c);border-radius:14px;text-align:center;padding:28px 22px;margin:18px 0;border:1px solid rgba(56,217,150,.2);}
.otp-n{font-size:44px;font-weight:800;color:#38d996;letter-spacing:10px;font-family:'SF Mono',Consolas,monospace;}
.otp-e{font-size:11px;color:rgba(255,255,255,.4);margin-top:8px;letter-spacing:.1em;text-transform:uppercase;}
.steps{margin:18px 0;}
.step{display:flex;gap:14px;padding:14px;background:#f5faf8;border-radius:10px;margin-bottom:10px;border:1px solid #c3e6d8;}
.step-num{flex:0 0 28px;height:28px;border-radius:50%;background:#1a5c46;color:#fff;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:13px;}
.step-txt{font-size:13.5px;color:#0b1f18;line-height:1.6;}
.step-txt b{color:#0b2e22;}
.f{background:#0b1410;padding:22px;text-align:center;font-size:11.5px;color:#667085;letter-spacing:.05em;}
.f a{color:#38d996;text-decoration:none;}
</style></head><body><div class="w">
<div class="h"><div class="h-logo">av<span>Ro</span>N</div><div class="h-tag">${BRAND}</div></div>
<div class="b">`;

const foot = `</div><div class="f">© ${new Date().getFullYear()} ${BRAND} · All rights reserved · <a href="${BASE_URL()}">${BASE_URL().replace(/^https?:\/\//, '')}</a></div></div></body></html>`;

// ────────────────────────────────────────────────────────────────────────────
// 1. Registration confirmation  +  Portal access in ONE email
// ────────────────────────────────────────────────────────────────────────────
async function sendConfirmationEmail(user, reg) {
  const portalUrl = `${BASE_URL()}/portal`;
  const html = head() + `
    <h2>Welcome to ${BRAND}, ${user.fullName} 🎉</h2>
    <p>Your <strong>${reg.domain}</strong> internship application has been received. Your student portal is <strong>ready to use right now</strong>.</p>

    <div class="info">
      <div class="row"><span class="lbl">Certificate ID</span><span class="val">${reg.certId}</span></div>
      <div class="row"><span class="lbl">Domain</span><span class="val">${reg.domain}</span></div>
      <div class="row"><span class="lbl">Duration</span><span class="val">${reg.duration || '—'}</span></div>
      <div class="row"><span class="lbl">Period</span><span class="val">${fmt(reg.startDate)} → ${fmt(reg.endDate)}</span></div>
      <div class="row"><span class="lbl">Package</span><span class="val">${reg.package}</span></div>
      <div class="row"><span class="lbl">Amount</span><span class="val">₹${reg.amount}</span></div>
    </div>

    <p style="text-align:center;margin:24px 0;">
      <a href="${portalUrl}" class="btn">🔑  Open Student Portal</a>
    </p>

    <h3 style="font-size:15px;font-weight:700;color:#0b2e22;margin:10px 0 8px;">How to login (takes 30 seconds):</h3>
    <div class="steps">
      <div class="step"><div class="step-num">1</div><div class="step-txt">Click the <b>Open Student Portal</b> button above (or visit <a href="${portalUrl}" style="color:#1a5c46;">${portalUrl}</a>).</div></div>
      <div class="step"><div class="step-num">2</div><div class="step-txt">Choose the <b>OTP Login</b> tab and enter <b>${user.email}</b>.</div></div>
      <div class="step"><div class="step-num">3</div><div class="step-txt">We'll email you a 6-digit code. Enter it, set a password, and you're in.</div></div>
      <div class="step"><div class="step-num">4</div><div class="step-txt">Inside the dashboard, complete the UPI payment (₹${reg.amount}) and your internship is auto-activated.</div></div>
    </div>

    <p style="font-size:12.5px;color:#667085;margin-top:18px;">Save your Certificate ID — you'll need it to verify your certificate later.</p>
    <p style="font-size:13px;color:#475467;margin-top:8px;">Cheers,<br><strong>Team ${BRAND}</strong></p>
  ` + foot;

  await transporter().sendMail({
    from: `"${BRAND}" <${process.env.EMAIL_USER}>`,
    to: user.email,
    subject: `Welcome to ${BRAND} — Your portal is ready (${reg.certId})`,
    html,
  });
  console.log(`✉️ Welcome email sent to ${user.email}`);
}

// ────────────────────────────────────────────────────────────────────────────
// 2. OTP email
// ────────────────────────────────────────────────────────────────────────────
async function sendOTPEmail(user, otp) {
  const html = head() + `
    <h2>Hello ${user.fullName},</h2>
    <p>Use the code below to login to your <strong>${BRAND}</strong> portal. Valid for <strong>10 minutes</strong>.</p>
    <div class="otp">
      <div class="otp-n">${otp}</div>
      <div class="otp-e">Expires in 10 minutes</div>
    </div>
    <p style="font-size:12.5px;color:#667085;">If you didn't request this, just ignore this email — your account is safe.</p>
  ` + foot;

  await transporter().sendMail({
    from: `"${BRAND}" <${process.env.EMAIL_USER}>`,
    to: user.email,
    subject: `Your ${BRAND} login code: ${otp}`,
    html,
  });
  console.log(`✉️ OTP sent to ${user.email}`);
}

// ────────────────────────────────────────────────────────────────────────────
// 3. Certificate email (with PDF attached)
// ────────────────────────────────────────────────────────────────────────────
async function sendCertificateEmail(user, reg, pdfPath) {
  const verifyUrl = `${BASE_URL()}/verify?id=${reg.certId}`;
  const validity = reg.expiresAt ? `Valid until ${fmt(reg.expiresAt)}` : 'Valid for the lifetime of the holder';
  const html = head() + `
    <h2>Congratulations, ${user.fullName}! 🎓</h2>
    <p>You have successfully completed your <strong>${reg.domain}</strong> internship at <strong>${BRAND}</strong>. Your QR-verifiable certificate is attached to this email.</p>

    <div class="info">
      <div class="row"><span class="lbl">Name</span><span class="val">${user.fullName}</span></div>
      <div class="row"><span class="lbl">Domain</span><span class="val">${reg.domain}</span></div>
      <div class="row"><span class="lbl">Period</span><span class="val">${fmt(reg.startDate)} – ${fmt(reg.endDate)}</span></div>
      <div class="row"><span class="lbl">Validity</span><span class="val">${validity}</span></div>
    </div>
    <div class="chip">${reg.certId}</div>

    <p style="text-align:center;margin:18px 0;"><a href="${verifyUrl}" class="btn">🔍 Verify Certificate Online</a></p>
    <p style="font-size:12.5px;color:#667085;">📎 PDF attached. Add it to your LinkedIn profile and submit it to your college.</p>
    <p style="font-size:13px;color:#475467;margin-top:14px;">All the best,<br><strong>Team ${BRAND}</strong></p>
  ` + foot;

  await transporter().sendMail({
    from: `"${BRAND}" <${process.env.EMAIL_USER}>`,
    to: user.email,
    subject: `🎓 Your ${reg.domain} Certificate – ${BRAND}`,
    html,
    attachments: [{ filename: `${BRAND.replace(/\s/g,'_')}_Certificate_${reg.certId}.pdf`, path: pdfPath }],
  });
  console.log(`📜 Certificate sent to ${user.email}`);
}

// Backwards-compat stubs — older code paths called these names. Each is now a
// no-op so we don't accidentally spam students with extra emails.
const noop = async () => {};
module.exports = {
  sendConfirmationEmail,
  sendOTPEmail,
  sendCertificateEmail,
  sendPortalInviteEmail: noop,
  sendPaymentReceivedEmail: noop,
  sendPaymentVerifiedEmail: noop,
  sendAdminPaymentAlert: noop,
};
