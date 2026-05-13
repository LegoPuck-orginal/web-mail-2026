const { ImapFlow } = require('imapflow');
const { simpleParser } = require('mailparser');
const { decrypt } = require('./crypto');

// Connection pool: accountId -> { client, lastUsed }
const connectionPool = new Map();
const CONNECTION_TIMEOUT = 5 * 60 * 1000;

async function getClient(account) {
  const key = String(account.id);
  const existing = connectionPool.get(key);

  if (existing && existing.client && existing.client.usable) {
    existing.lastUsed = Date.now();
    return existing.client;
  }

  if (existing && existing.client) {
    try { await existing.client.logout(); } catch (e) { /* ignore */ }
    connectionPool.delete(key);
  }

  const password = decrypt(account.password_encrypted);

  const client = new ImapFlow({
    host: account.imap_host,
    port: account.imap_port,
    secure: !!account.imap_tls,
    auth: { user: account.username, pass: password },
    logger: false,
    tls: { rejectUnauthorized: false }
  });

  await client.connect();
  connectionPool.set(key, { client, lastUsed: Date.now() });

  client.on('close', () => connectionPool.delete(key));
  client.on('error', () => {
    try { client.logout(); } catch (e) { /* ignore */ }
    connectionPool.delete(key);
  });

  return client;
}

async function listFolders(account) {
  const client = await getClient(account);
  const folders = await client.list();
  return folders.map(f => ({
    path: f.path,
    name: f.name,
    delimiter: f.delimiter,
    flags: f.flags ? Array.from(f.flags) : [],
    specialUse: f.specialUse || null,
    listed: f.listed,
    subscribed: f.subscribed
  }));
}

async function fetchMessages(account, folderPath, options = {}) {
  const client = await getClient(account);
  const { page = 1, pageSize = 50, search } = options;

  const lock = await client.getMailboxLock(folderPath);
  try {
    const mailbox = client.mailbox;
    const total = mailbox.exists || 0;
    if (total === 0) return { messages: [], total: 0, page, pageSize };

    const fetchOptions = {
      envelope: true,
      flags: true,
      bodyStructure: true,
      internalDate: true,
      size: true
    };

    let useUidFetch = false;
    let fetchTarget;
    let resultTotal = total;

    if (search) {
      const uids = await client.search({
        or: [
          { subject: search },
          { from: search },
          { to: search },
          { body: search }
        ]
      }, { uid: true });

      if (!uids || uids.length === 0) {
        return { messages: [], total: 0, page, pageSize };
      }
      uids.sort((a, b) => b - a);
      resultTotal = uids.length;
      const startIdx = (page - 1) * pageSize;
      const pageUids = uids.slice(startIdx, startIdx + pageSize);
      if (pageUids.length === 0) return { messages: [], total: resultTotal, page, pageSize };
      fetchTarget = pageUids.join(',');
      useUidFetch = true;
    } else {
      const end = Math.max(1, total - ((page - 1) * pageSize));
      const start = Math.max(1, end - pageSize + 1);
      fetchTarget = `${start}:${end}`;
    }

    const messages = [];
    for await (const msg of client.fetch(fetchTarget, fetchOptions, { uid: useUidFetch })) {
      messages.push({
        seq: msg.seq,
        uid: msg.uid,
        flags: msg.flags ? Array.from(msg.flags) : [],
        date: msg.internalDate || msg.envelope?.date,
        size: msg.size,
        envelope: msg.envelope ? {
          subject: msg.envelope.subject || '(Kein Betreff)',
          from: msg.envelope.from || [],
          to: msg.envelope.to || [],
          cc: msg.envelope.cc || [],
          date: msg.envelope.date,
          messageId: msg.envelope.messageId,
          inReplyTo: msg.envelope.inReplyTo
        } : null,
        hasAttachments: hasAttachments(msg.bodyStructure)
      });
    }

    messages.sort((a, b) => {
      const da = a.date ? new Date(a.date).getTime() : 0;
      const db = b.date ? new Date(b.date).getTime() : 0;
      return db - da;
    });

    return { messages, total: resultTotal, page, pageSize };
  } finally {
    lock.release();
  }
}

async function fetchMessage(account, folderPath, uid, options = {}) {
  const { includeAttachments = false, markRead = true } = options;
  const client = await getClient(account);

  const lock = await client.getMailboxLock(folderPath);
  try {
    const raw = await client.download(String(uid), undefined, { uid: true });
    if (!raw || !raw.content) throw new Error('Message not found');

    const parsed = await simpleParser(raw.content);

    if (markRead) {
      try {
        await client.messageFlagsAdd(String(uid), ['\\Seen'], { uid: true });
      } catch (e) { /* ignore */ }
    }

    return {
      uid,
      subject: parsed.subject || '(Kein Betreff)',
      from: parsed.from ? parsed.from.value : [],
      to: parsed.to ? parsed.to.value : [],
      cc: parsed.cc ? parsed.cc.value : [],
      bcc: parsed.bcc ? parsed.bcc.value : [],
      date: parsed.date,
      messageId: parsed.messageId,
      inReplyTo: parsed.inReplyTo,
      references: parsed.references,
      replyTo: parsed.replyTo ? parsed.replyTo.value : null,
      html: parsed.html || null,
      text: parsed.text || null,
      textAsHtml: parsed.textAsHtml || null,
      attachments: (parsed.attachments || []).map((att, idx) => ({
        index: idx,
        filename: att.filename || `anhang-${idx + 1}`,
        contentType: att.contentType,
        size: att.size,
        contentId: att.contentId,
        cid: att.cid,
        content: includeAttachments && att.content ? att.content.toString('base64') : null
      }))
    };
  } finally {
    lock.release();
  }
}

async function fetchAttachment(account, folderPath, uid, attachmentIndex) {
  const client = await getClient(account);
  const lock = await client.getMailboxLock(folderPath);
  try {
    const raw = await client.download(String(uid), undefined, { uid: true });
    if (!raw || !raw.content) throw new Error('Message not found');
    const parsed = await simpleParser(raw.content);
    const att = (parsed.attachments || [])[attachmentIndex];
    if (!att) throw new Error('Attachment not found');
    return {
      filename: att.filename || `anhang-${attachmentIndex + 1}`,
      contentType: att.contentType,
      size: att.size,
      content: att.content
    };
  } finally {
    lock.release();
  }
}

async function setFlags(account, folderPath, uid, flags, action = 'add') {
  const client = await getClient(account);
  const lock = await client.getMailboxLock(folderPath);
  try {
    if (action === 'remove') {
      await client.messageFlagsRemove(String(uid), flags, { uid: true });
    } else if (action === 'set') {
      await client.messageFlagsSet(String(uid), flags, { uid: true });
    } else {
      await client.messageFlagsAdd(String(uid), flags, { uid: true });
    }
  } finally {
    lock.release();
  }
}

async function moveMessage(account, folderPath, uid, targetFolder) {
  const client = await getClient(account);
  const lock = await client.getMailboxLock(folderPath);
  try {
    await client.messageMove(String(uid), targetFolder, { uid: true });
  } finally {
    lock.release();
  }
}

async function deleteMessage(account, folderPath, uid) {
  const client = await getClient(account);
  const trashPath = await findSpecialFolder(client, 'Trash') || 'Trash';

  const lock = await client.getMailboxLock(folderPath);
  try {
    if (folderPath === trashPath) {
      await client.messageFlagsAdd(String(uid), ['\\Deleted'], { uid: true });
      try { await client.messageDelete(String(uid), { uid: true }); } catch (e) { /* ignore */ }
    } else {
      try {
        await client.messageMove(String(uid), trashPath, { uid: true });
      } catch (e) {
        await client.messageFlagsAdd(String(uid), ['\\Deleted'], { uid: true });
        try { await client.messageDelete(String(uid), { uid: true }); } catch (e2) { /* ignore */ }
      }
    }
  } finally {
    lock.release();
  }
}

async function appendMessage(account, folderPath, rawMessage) {
  const client = await getClient(account);
  try {
    await client.append(folderPath, rawMessage, ['\\Seen']);
  } catch (e) {
    // Don't fail send if append fails
    console.warn(`Failed to append to ${folderPath}:`, e.message);
  }
}

async function findSpecialFolder(client, specialUse) {
  try {
    const folders = await client.list();
    const match = folders.find(f => f.specialUse && f.specialUse.includes(specialUse));
    return match ? match.path : null;
  } catch (e) {
    return null;
  }
}

async function getSentFolder(account) {
  const client = await getClient(account);
  return await findSpecialFolder(client, 'Sent') || 'Sent';
}

async function getDraftsFolder(account) {
  const client = await getClient(account);
  return await findSpecialFolder(client, 'Drafts') || 'Drafts';
}

async function getJunkFolder(account) {
  const client = await getClient(account);
  return await findSpecialFolder(client, 'Junk') || 'Junk';
}

async function expungeMessage(account, folderPath, uid) {
  const client = await getClient(account);
  const lock = await client.getMailboxLock(folderPath);
  try {
    await client.messageFlagsAdd(String(uid), ['\\Deleted'], { uid: true });
    try { await client.messageDelete(String(uid), { uid: true }); } catch (e) { /* ignore */ }
  } finally {
    lock.release();
  }
}

async function appendDraft(account, rawMessage) {
  const client = await getClient(account);
  const draftsPath = await findSpecialFolder(client, 'Drafts') || 'Drafts';
  try {
    const res = await client.append(draftsPath, rawMessage, ['\\Draft', '\\Seen']);
    return { folder: draftsPath, uid: res?.uid || null };
  } catch (e) {
    throw new Error('Failed to save draft: ' + e.message);
  }
}

async function createFolder(account, folderPath) {
  const client = await getClient(account);
  await client.mailboxCreate(folderPath);
}

async function deleteFolder(account, folderPath) {
  const client = await getClient(account);
  await client.mailboxDelete(folderPath);
}

async function getFolderStatus(account, folderPath) {
  const client = await getClient(account);
  try {
    const status = await client.status(folderPath, { messages: true, unseen: true, recent: true });
    return {
      path: folderPath,
      total: status.messages || 0,
      unseen: status.unseen || 0,
      recent: status.recent || 0
    };
  } catch (e) {
    return { path: folderPath, total: 0, unseen: 0, recent: 0 };
  }
}

async function testConnection(config) {
  const client = new ImapFlow({
    host: config.imap_host,
    port: config.imap_port,
    secure: !!config.imap_tls,
    auth: { user: config.username, pass: config.password },
    logger: false,
    tls: { rejectUnauthorized: false }
  });

  try {
    await client.connect();
    await client.logout();
    return { success: true };
  } catch (err) {
    try { await client.logout(); } catch (e) { /* ignore */ }
    return { success: false, error: err.message };
  }
}

function hasAttachments(structure) {
  if (!structure) return false;
  if (structure.disposition === 'attachment') return true;
  if (structure.childNodes) {
    return structure.childNodes.some(child => hasAttachments(child));
  }
  return false;
}

async function closeAll() {
  for (const [, { client }] of connectionPool) {
    try {
      if (client && client.usable) await client.logout();
    } catch (e) { /* ignore */ }
  }
  connectionPool.clear();
}

setInterval(() => {
  const now = Date.now();
  for (const [key, entry] of connectionPool) {
    if (now - entry.lastUsed > CONNECTION_TIMEOUT) {
      try {
        if (entry.client && entry.client.usable) {
          entry.client.logout().catch(() => {});
        }
      } catch (e) { /* ignore */ }
      connectionPool.delete(key);
    }
  }
}, 60000);

module.exports = {
  listFolders,
  fetchMessages,
  fetchMessage,
  fetchAttachment,
  setFlags,
  moveMessage,
  deleteMessage,
  expungeMessage,
  appendMessage,
  appendDraft,
  getSentFolder,
  getDraftsFolder,
  getJunkFolder,
  createFolder,
  deleteFolder,
  getFolderStatus,
  testConnection,
  closeAll
};
