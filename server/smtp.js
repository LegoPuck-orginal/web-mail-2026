const nodemailer = require('nodemailer');
const MailComposer = require('nodemailer/lib/mail-composer');
const { decrypt } = require('./crypto');

function createTransporter(account) {
  const password = decrypt(account.password_encrypted);
  return nodemailer.createTransport({
    host: account.smtp_host,
    port: account.smtp_port,
    secure: !!account.smtp_tls,
    auth: { user: account.username, pass: password },
    tls: { rejectUnauthorized: false }
  });
}

function buildMessage(account, mailOptions) {
  return {
    from: { name: account.name || account.email, address: account.email },
    to: mailOptions.to,
    cc: mailOptions.cc || undefined,
    bcc: mailOptions.bcc || undefined,
    subject: mailOptions.subject || '',
    text: mailOptions.text || undefined,
    html: mailOptions.html || undefined,
    inReplyTo: mailOptions.inReplyTo || undefined,
    references: mailOptions.references || undefined,
    attachments: (mailOptions.attachments || []).map(att => ({
      filename: att.filename || att.originalname,
      content: att.buffer || att.content,
      contentType: att.contentType || att.mimetype
    }))
  };
}

function buildRawMime(message) {
  return new Promise((resolve, reject) => {
    new MailComposer(message).compile().build((err, buffer) => {
      if (err) reject(err);
      else resolve(buffer);
    });
  });
}

async function sendMail(account, mailOptions) {
  const transporter = createTransporter(account);
  const message = buildMessage(account, mailOptions);

  try {
    const result = await transporter.sendMail(message);
    let raw = null;
    try { raw = await buildRawMime(message); } catch (e) { /* ignore append failure */ }
    transporter.close();
    return {
      messageId: result.messageId,
      accepted: result.accepted,
      rejected: result.rejected,
      raw
    };
  } catch (err) {
    try { transporter.close(); } catch (e) { /* ignore */ }
    throw err;
  }
}

async function testConnection(config) {
  const transporter = nodemailer.createTransport({
    host: config.smtp_host,
    port: config.smtp_port,
    secure: !!config.smtp_tls,
    auth: { user: config.username, pass: config.password },
    tls: { rejectUnauthorized: false }
  });

  try {
    await transporter.verify();
    transporter.close();
    return { success: true };
  } catch (err) {
    try { transporter.close(); } catch (e) { /* ignore */ }
    return { success: false, error: err.message };
  }
}

async function buildRawDraft(account, mailOptions) {
  const message = buildMessage(account, mailOptions);
  return await buildRawMime(message);
}

module.exports = { sendMail, testConnection, createTransporter, buildRawDraft };
