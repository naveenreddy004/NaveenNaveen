const PDFDocument = require('pdfkit');
const fs = require('fs');
const path = require('path');
const QRCode = require('qrcode');

const fmt = (d) => new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'long', year: 'numeric' });

async function generateCertificatePDF(user, reg) {
  return new Promise(async (resolve, reject) => {
    try {
      const outputPath = path.join('certificates', `${reg.certId}.pdf`);
      const verifyUrl = `${process.env.BASE_URL || 'http://localhost:3000'}/verify?id=${reg.certId}`;

      const qrBuffer = await QRCode.toBuffer(verifyUrl, {
        width: 130, margin: 1,
        color: { dark: '#1a5c46', light: '#ffffff' }
      });

      const doc = new PDFDocument({ layout: 'landscape', size: 'A4', margins: { top: 0, bottom: 0, left: 0, right: 0 } });
      const stream = fs.createWriteStream(outputPath);
      doc.pipe(stream);

      const W = doc.page.width, H = doc.page.height;

      // Background
      doc.rect(0, 0, W, H).fill('#ffffff');
      doc.rect(0, 0, 18, H).fill('#0b2e22');
      doc.polygon([18, 0], [220, 0], [18, 140]).fill('#1a5c46');
      doc.polygon([W, H], [W - 200, H], [W, H - 120]).fill('#1a5c46');

      // Grid watermark
      doc.save();
      for (let x = 40; x < W; x += 50) doc.moveTo(x, 0).lineTo(x, H).strokeColor('#e8f3ef').lineWidth(0.4).stroke();
      for (let y = 0; y < H; y += 50) doc.moveTo(18, y).lineTo(W, y).strokeColor('#e8f3ef').lineWidth(0.4).stroke();
      doc.restore();

      // Borders
      doc.rect(30, 20, W - 48, H - 40).lineWidth(1.5).strokeColor('#1a5c46').stroke();
      doc.rect(35, 25, W - 58, H - 50).lineWidth(0.4).strokeColor('#38d996').stroke();

      // Header
      doc.font('Helvetica-Bold').fontSize(9).fillColor('#38d996').fillOpacity(1)
        .text('CERTIFICATE OF COMPLETION', 0, 50, { align: 'center', characterSpacing: 4 });
      doc.font('Helvetica-Bold').fontSize(32).fillColor('#0b2e22')
        .text('avRoN Technologies', 0, 66, { align: 'center' });

      const dw = 180;
      doc.moveTo(W/2 - dw/2, 108).lineTo(W/2 + dw/2, 108).lineWidth(1).strokeColor('#38d996').stroke();

      // Body
      doc.font('Helvetica').fontSize(12).fillColor('#666666').text('This is to certify that', 0, 124, { align: 'center' });
      doc.font('Helvetica-Bold').fontSize(34).fillColor('#0b2e22').text(user.fullName, 0, 144, { align: 'center' });

      const nw = doc.widthOfString(user.fullName, { font: 'Helvetica-Bold', fontSize: 34 });
      const nx = (W - nw) / 2;
      doc.moveTo(nx, 187).lineTo(nx + nw, 187).lineWidth(1.5).strokeColor('#1a5c46').stroke();

      doc.font('Helvetica').fontSize(12).fillColor('#555555').text('has successfully completed an internship in', 0, 200, { align: 'center' });
      doc.font('Helvetica-Bold').fontSize(15).fillColor('#1a5c46').text(reg.domain, 0, 220, { align: 'center' });
      doc.font('Helvetica').fontSize(12).fillColor('#555555').text(`from  ${fmt(reg.startDate)}  to  ${fmt(reg.endDate)}`, 0, 244, { align: 'center' });
      doc.font('Helvetica-Bold').fontSize(13).fillColor('#0b2e22').text('under the guidance of avRoN Technologies', 0, 264, { align: 'center' });

      if (user.college) {
        doc.font('Helvetica').fontSize(10).fillColor('#888888')
          .text(`${user.college}${user.course ? '  ·  ' + user.course : ''}`, 0, 284, { align: 'center' });
      }

      // Cert ID
      doc.rect(W/2 - 120, 305, 240, 26).fill('#f0faf6');
      doc.font('Helvetica').fontSize(10).fillColor('#666').text('Certificate ID:', W/2 - 115, 312, { continued: true });
      doc.font('Helvetica-Bold').fontSize(10).fillColor('#1a5c46').text('  ' + reg.certId);

      // Validity
      if (reg.expiresAt) {
        doc.font('Helvetica').fontSize(9).fillColor('#666')
          .text(`Valid until ${fmt(reg.expiresAt)}`, 0, 337, { align: 'center' });
      }

      // Footer line
      doc.moveTo(60, H - 130).lineTo(W - 60, H - 130).lineWidth(0.5).strokeColor('#cccccc').stroke();

      // Signature
      doc.moveTo(70, H - 80).lineTo(220, H - 80).lineWidth(1).strokeColor('#333').stroke();
      doc.font('Helvetica-Bold').fontSize(10).fillColor('#222').text('Authorized Signatory', 70, H - 75);
      doc.font('Helvetica').fontSize(9).fillColor('#666').text('avRoN Technologies', 70, H - 63);

      // Issue date
      doc.font('Helvetica').fontSize(9).fillColor('#999').text(`Issued: ${fmt(new Date())}`, 0, H - 45, { align: 'center' });

      // QR Code
      doc.image(qrBuffer, W - 155, H - 155, { width: 95, height: 95 });
      doc.font('Helvetica').fontSize(7).fillColor('#888').text('Scan to Verify', W - 157, H - 57, { width: 100, align: 'center' });

      doc.end();
      stream.on('finish', () => resolve(outputPath));
      stream.on('error', reject);
    } catch (e) { reject(e); }
  });
}

// Generate payment receipt PDF
async function generateReceiptPDF(user, reg) {
  return new Promise((resolve, reject) => {
    try {
      const outputPath = path.join('certificates', `receipt_${reg.certId}.pdf`);
      const doc = new PDFDocument({ size: 'A5', margins: { top: 40, bottom: 40, left: 40, right: 40 } });
      const stream = fs.createWriteStream(outputPath);
      doc.pipe(stream);

      const W = doc.page.width;

      doc.rect(0, 0, W, 80).fill('#0b2e22');
      doc.font('Helvetica-Bold').fontSize(22).fillColor('#fff').text('avRoN Technologies', 40, 20);
      doc.font('Helvetica').fontSize(10).fillColor('#38d996').text('Payment Receipt', 40, 46);
      doc.font('Helvetica').fontSize(9).fillColor('rgba(255,255,255,0.5)').text('OFFICIAL RECEIPT', W - 130, 30);

      doc.moveDown(2);
      doc.font('Helvetica-Bold').fontSize(13).fillColor('#0b2e22').text('Receipt Details', 40, 100);
      doc.moveTo(40, 118).lineTo(W - 40, 118).lineWidth(1).strokeColor('#c3e6d8').stroke();

      const rows = [
        ['Student Name', user.fullName],
        ['Email', user.email],
        ['College', user.college || '—'],
        ['Domain', reg.domain],
        ['Package', reg.package],
        ['Amount Paid', `₹${reg.payment.amount}`],
        ['UPI ID (Recipient)', process.env.UPI_ID || 'certifypro@upi'],
        ['UTR Number', reg.payment.utrNumber],
        ['Payment Date', fmt(reg.payment.submittedAt)],
        ['Certificate ID', reg.certId],
        ['Status', reg.payment.verifiedAt ? 'Verified ✓' : 'Pending Verification'],
      ];

      let y = 128;
      rows.forEach(([label, value], i) => {
        if (i % 2 === 0) doc.rect(40, y, W - 80, 22).fill('#f5faf8');
        doc.font('Helvetica').fontSize(9).fillColor('#666').text(label, 48, y + 6);
        doc.font('Helvetica-Bold').fontSize(9).fillColor('#0b2e22').text(String(value), 200, y + 6, { width: W - 240 });
        y += 22;
      });

      doc.moveTo(40, y + 10).lineTo(W - 40, y + 10).lineWidth(0.5).strokeColor('#c3e6d8').stroke();
      doc.font('Helvetica').fontSize(8).fillColor('#999').text('This is a computer-generated receipt. For any queries contact support@avron.in', 40, y + 18, { align: 'center', width: W - 80 });

      doc.end();
      stream.on('finish', () => resolve(outputPath));
      stream.on('error', reject);
    } catch (e) { reject(e); }
  });
}

module.exports = { generateCertificatePDF, generateReceiptPDF };
