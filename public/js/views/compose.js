/**
 * Compose View — Email Composition Window
 * Features: rich-text editor, auto-save drafts, signatures, autocomplete,
 * scheduled send.
 */
const ComposeView = {
  attachments: [],
  _draftTimer: null,
  _draftUid: null,
  _draftFolder: null,
  _dirty: false,
  _saving: false,

  show(account, options = {}) {
    if (!account) { Toast.error('Kein E-Mail-Konto ausgewählt'); return; }
    this.attachments = [];
    this._draftUid = options.draftUid || null;
    this._draftFolder = options.draftFolder || null;
    this._dirty = false;

    const { replyTo, replyAll, forward } = options;
    let to = '', cc = '', subject = '', bodyText = '', bodyHtml = '', inReplyTo = '', references = '';

    const formatQuote = (msg, header) => {
      const fromStr = msg.from?.map(f => f.name ? `${f.name} <${f.address}>` : f.address).join(', ') || '';
      const dateStr = msg.date ? new Date(msg.date).toLocaleString('de-DE') : '';
      const escFn = (s) => this.esc(String(s || ''));
      const lines = (msg.text || '').split('\n').map(l => escFn(l)).join('<br>');
      return `<br><br><div style="border-left:3px solid #555;padding-left:12px;color:#9090a8">--- ${header} ---<br>Von: ${escFn(fromStr)}<br>Datum: ${escFn(dateStr)}<br>Betreff: ${escFn(msg.subject || '')}<br><br>${lines}</div>`;
    };

    if (replyTo) {
      const replyAddr = replyTo.replyTo?.[0]?.address || replyTo.from?.[0]?.address || '';
      to = replyAddr;
      subject = replyTo.subject?.startsWith('Re:') ? replyTo.subject : `Re: ${replyTo.subject || ''}`;
      bodyHtml = formatQuote(replyTo, 'Originalnachricht');
      inReplyTo = replyTo.messageId || '';
      references = (replyTo.references ? (Array.isArray(replyTo.references) ? replyTo.references.join(' ') : replyTo.references) + ' ' : '') + (replyTo.messageId || '');
    }
    if (replyAll) {
      const replyAddr = replyAll.replyTo?.[0]?.address || replyAll.from?.[0]?.address || '';
      to = replyAddr;
      const ccAddrs = [...(replyAll.to || []), ...(replyAll.cc || [])]
        .filter(a => a.address && a.address !== account.email && a.address !== replyAddr)
        .map(a => a.address);
      cc = [...new Set(ccAddrs)].join(', ');
      subject = replyAll.subject?.startsWith('Re:') ? replyAll.subject : `Re: ${replyAll.subject || ''}`;
      bodyHtml = formatQuote(replyAll, 'Originalnachricht');
      inReplyTo = replyAll.messageId || '';
      references = (replyAll.references ? (Array.isArray(replyAll.references) ? replyAll.references.join(' ') : replyAll.references) + ' ' : '') + (replyAll.messageId || '');
    }
    if (forward) {
      subject = forward.subject?.startsWith('Fwd:') ? forward.subject : `Fwd: ${forward.subject || ''}`;
      bodyHtml = formatQuote(forward, 'Weitergeleitete Nachricht');
    }

    // Append signature (HTML preferred)
    const sigHtml = account.signature_html || (account.signature ? account.signature.replace(/\n/g, '<br>') : '');
    if (sigHtml) {
      bodyHtml = bodyHtml + '<br><br>--<br>' + sigHtml;
    }

    const overlay = document.createElement('div');
    overlay.className = 'compose-overlay';
    overlay.id = 'compose-overlay';
    overlay.innerHTML = `
      <div class="compose-window">
        <div class="compose-header">
          <h3>${forward ? 'Weiterleiten' : (replyTo || replyAll) ? 'Antworten' : 'Neue Nachricht'}</h3>
          <button class="btn-icon" id="compose-close" title="Schließen">${Icon('close', { size: 18 })}</button>
        </div>
        <div class="compose-fields">
          <div class="compose-field">
            <span class="compose-field-label">Von</span>
            <span style="color:var(--text-secondary);font-size:var(--text-sm)">${this.esc(account.name)} &lt;${this.esc(account.email)}&gt;</span>
          </div>
          <div class="compose-field recipient-field">
            <span class="compose-field-label">An</span>
            <input type="text" id="compose-to" placeholder="empfänger@example.com" value="${this.esc(to)}" autocomplete="off">
            <div class="ac-dropdown" id="ac-to"></div>
          </div>
          <div class="compose-field recipient-field">
            <span class="compose-field-label">CC</span>
            <input type="text" id="compose-cc" placeholder="CC Empfänger" value="${this.esc(cc)}" autocomplete="off">
            <div class="ac-dropdown" id="ac-cc"></div>
          </div>
          <div class="compose-field recipient-field">
            <span class="compose-field-label">BCC</span>
            <input type="text" id="compose-bcc" placeholder="BCC Empfänger" autocomplete="off">
            <div class="ac-dropdown" id="ac-bcc"></div>
          </div>
          <div class="compose-field">
            <span class="compose-field-label">Betreff</span>
            <input type="text" id="compose-subject" placeholder="Betreff" value="${this.esc(subject)}">
          </div>
        </div>
        <div class="rt-toolbar">
          <button class="rt-btn" type="button" data-cmd="bold" title="Fett (Strg+B)">${Icon('bold', { size: 14 })}</button>
          <button class="rt-btn" type="button" data-cmd="italic" title="Kursiv (Strg+I)">${Icon('italic', { size: 14 })}</button>
          <button class="rt-btn" type="button" data-cmd="underline" title="Unterstrichen (Strg+U)">${Icon('underline', { size: 14 })}</button>
          <div class="rt-sep"></div>
          <button class="rt-btn" type="button" data-cmd="insertUnorderedList" title="Liste">${Icon('listBullet', { size: 14 })}</button>
          <button class="rt-btn" type="button" data-cmd="insertOrderedList" title="Nummerierte Liste">${Icon('listOrdered', { size: 14 })}</button>
          <div class="rt-sep"></div>
          <button class="rt-btn" type="button" data-cmd="createLink" title="Link einfügen">${Icon('link', { size: 14 })}</button>
          <div class="rt-sep"></div>
          <button class="rt-btn" type="button" data-cmd="removeFormat" title="Formatierung entfernen">A</button>
        </div>
        <div class="compose-attachments" id="compose-attachments"></div>
        <div class="compose-body">
          <div class="compose-editor" id="compose-editor" contenteditable="true" data-placeholder="Nachricht schreiben...">${bodyHtml || ''}</div>
        </div>
        <div class="compose-footer">
          <div class="compose-footer-left">
            <label class="btn btn-ghost btn-sm" style="cursor:pointer">
              ${Icon('attachment', { size: 14 })} <span>Anhang</span>
              <input type="file" id="compose-file" multiple style="display:none">
            </label>
            <button class="btn btn-ghost btn-sm" type="button" id="compose-schedule">
              ${Icon('clock', { size: 14 })} <span>Planen</span>
            </button>
            <button class="btn btn-ghost btn-sm" type="button" id="compose-contacts" title="Kontakt einfügen">
              ${Icon('users', { size: 14 })} <span>Kontakte</span>
            </button>
            <span id="compose-status" class="compose-status"></span>
          </div>
          <button class="btn btn-primary" id="compose-send">
            ${Icon('send', { size: 14 })} <span>Senden</span>
          </button>
        </div>
      </div>
    `;

    document.body.appendChild(overlay);

    if (!to) document.getElementById('compose-to')?.focus();
    else document.getElementById('compose-editor')?.focus();

    // Close handlers
    const close = () => {
      this.stopAutoSave();
      overlay.remove();
      document.removeEventListener('keydown', this._onEsc);
    };
    overlay.querySelector('#compose-close').onclick = close;
    overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });

    // Attachments
    overlay.querySelector('#compose-file').addEventListener('change', (e) => {
      Array.from(e.target.files).forEach(f => this.attachments.push(f));
      this.renderAttachments();
      e.target.value = '';
      this.markDirty();
    });

    // Rich-text toolbar
    overlay.querySelectorAll('.rt-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const cmd = btn.dataset.cmd;
        if (cmd === 'createLink') {
          const url = prompt('URL eingeben:');
          if (url) document.execCommand('createLink', false, url);
        } else {
          document.execCommand(cmd, false, null);
        }
        document.getElementById('compose-editor')?.focus();
      });
    });

    // Send
    overlay.querySelector('#compose-send').addEventListener('click', async () => {
      await this.sendNow(account, overlay, { inReplyTo, references });
    });

    // Scheduled send
    overlay.querySelector('#compose-schedule').addEventListener('click', () => {
      this.openScheduleDialog(account, overlay, { inReplyTo, references });
    });

    // Contacts button
    overlay.querySelector('#compose-contacts').addEventListener('click', () => {
      if (typeof ContactsView !== 'undefined') ContactsView.showPicker((emails) => {
        const toInput = document.getElementById('compose-to');
        const existing = toInput.value.trim();
        toInput.value = existing ? existing + ', ' + emails.join(', ') : emails.join(', ');
      });
    });

    // Track dirty state for auto-save
    ['compose-to', 'compose-cc', 'compose-bcc', 'compose-subject'].forEach((id) => {
      overlay.querySelector('#' + id)?.addEventListener('input', () => this.markDirty());
    });
    overlay.querySelector('#compose-editor').addEventListener('input', () => this.markDirty());

    // Shortcuts
    overlay.querySelector('#compose-editor').addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') overlay.querySelector('#compose-send').click();
    });

    document.addEventListener('keydown', this._onEsc = (e) => {
      if (e.key === 'Escape' && document.getElementById('compose-overlay')) {
        close();
      }
    });

    // Autocomplete on recipient fields
    ['to', 'cc', 'bcc'].forEach((kind) => {
      const input = document.getElementById('compose-' + kind);
      const dropdown = document.getElementById('ac-' + kind);
      if (!input || !dropdown) return;
      this.attachAutocomplete(input, dropdown);
    });

    // Start auto-save loop (every 30s if dirty)
    this.startAutoSave(account);
  },

  markDirty() {
    this._dirty = true;
    const status = document.getElementById('compose-status');
    if (status) status.textContent = 'Ungespeicherte Änderungen';
  },

  startAutoSave(account) {
    this.stopAutoSave();
    this._draftTimer = setInterval(() => this.saveDraft(account), 30000);
  },

  stopAutoSave() {
    if (this._draftTimer) clearInterval(this._draftTimer);
    this._draftTimer = null;
  },

  async saveDraft(account) {
    if (!this._dirty || this._saving) return;
    if (!document.getElementById('compose-overlay')) return;
    this._saving = true;
    const status = document.getElementById('compose-status');
    if (status) status.textContent = 'Wird gespeichert…';

    try {
      const fd = new FormData();
      fd.append('to', document.getElementById('compose-to')?.value || '');
      fd.append('cc', document.getElementById('compose-cc')?.value || '');
      fd.append('bcc', document.getElementById('compose-bcc')?.value || '');
      fd.append('subject', document.getElementById('compose-subject')?.value || '');
      fd.append('html', document.getElementById('compose-editor')?.innerHTML || '');
      fd.append('text', document.getElementById('compose-editor')?.innerText || '');
      if (this._draftUid) fd.append('replaceUid', String(this._draftUid));
      this.attachments.forEach((f) => fd.append('attachments', f));

      const result = await API.saveDraft(account.id, fd);
      if (result && result.uid) this._draftUid = result.uid;
      if (result && result.folder) this._draftFolder = result.folder;
      this._dirty = false;
      if (status) status.textContent = 'Entwurf gespeichert · ' + new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
    } catch (err) {
      if (status) status.textContent = 'Speichern fehlgeschlagen';
    } finally {
      this._saving = false;
    }
  },

  async sendNow(account, overlay, ctx) {
    const toVal = document.getElementById('compose-to').value.trim();
    if (!toVal) { Toast.warning('Bitte gib einen Empfänger ein'); return; }
    const sendBtn = overlay.querySelector('#compose-send');
    sendBtn.disabled = true;
    sendBtn.innerHTML = '<span class="spinner" style="width:14px;height:14px;border-width:2px"></span> <span>Senden...</span>';
    const status = overlay.querySelector('#compose-status');
    status.textContent = 'Wird gesendet...';

    const ccVal = document.getElementById('compose-cc').value.trim();
    const bccVal = document.getElementById('compose-bcc').value.trim();
    const subject = document.getElementById('compose-subject').value;
    const htmlBody = document.getElementById('compose-editor').innerHTML;
    const textBody = document.getElementById('compose-editor').innerText;

    try {
      const formData = new FormData();
      formData.append('to', toVal);
      formData.append('cc', ccVal);
      formData.append('bcc', bccVal);
      formData.append('subject', subject);
      formData.append('text', textBody);
      formData.append('html', htmlBody);
      if (ctx.inReplyTo) formData.append('inReplyTo', ctx.inReplyTo);
      if (ctx.references) formData.append('references', ctx.references);
      this.attachments.forEach(f => formData.append('attachments', f));

      await API.sendMail(account.id, formData);
      Toast.success('E-Mail gesendet!');

      // Touch contacts with extracted addresses for autocomplete history
      const emails = this.extractEmails([toVal, ccVal, bccVal].join(','));
      if (emails.length) {
        try { await API.touchContacts(emails.map(e => ({ email: e }))); } catch (e) { /* ignore */ }
      }

      // Drop the saved draft (best-effort)
      this._draftUid = null;
      this.stopAutoSave();
      overlay.remove();
    } catch (err) {
      Toast.error('Senden fehlgeschlagen: ' + err.message);
      sendBtn.disabled = false;
      sendBtn.innerHTML = Icon('send', { size: 14 }) + ' <span>Senden</span>';
      status.textContent = '';
    }
  },

  openScheduleDialog(account, overlay, ctx) {
    const toVal = document.getElementById('compose-to').value.trim();
    if (!toVal) { Toast.warning('Bitte gib zuerst einen Empfänger ein'); return; }
    const now = new Date();
    now.setMinutes(now.getMinutes() + 10);
    const isoLocal = now.toISOString().slice(0, 16);

    const formHtml = `
      <p style="color:var(--text-secondary);font-size:var(--text-sm);margin-bottom:var(--space-3)">Wann soll die E-Mail gesendet werden?</p>
      <input type="datetime-local" name="send_at" value="${isoLocal}" style="width:100%">
    `;

    Modal.form('Geplant senden', formHtml, async (data) => {
      if (!data.send_at) { Toast.warning('Zeitpunkt fehlt'); return; }
      const ccVal = document.getElementById('compose-cc').value.trim();
      const bccVal = document.getElementById('compose-bcc').value.trim();
      const subject = document.getElementById('compose-subject').value;
      const htmlBody = document.getElementById('compose-editor').innerHTML;
      const textBody = document.getElementById('compose-editor').innerText;
      try {
        await API.scheduleMail({
          account_id: account.id,
          send_at: new Date(data.send_at).toISOString(),
          to: toVal, cc: ccVal || null, bcc: bccVal || null,
          subject, text: textBody, html: htmlBody,
          inReplyTo: ctx.inReplyTo || null, references: ctx.references || null
        });
        Toast.success('Versand geplant für ' + new Date(data.send_at).toLocaleString('de-DE'));
        this.stopAutoSave();
        overlay.remove();
      } catch (err) {
        Toast.error('Planung fehlgeschlagen: ' + err.message);
      }
    });
  },

  attachAutocomplete(input, dropdown) {
    let activeIdx = -1;
    let suggestions = [];

    const close = () => {
      dropdown.style.display = 'none';
      dropdown.innerHTML = '';
      activeIdx = -1;
    };

    const render = () => {
      if (!suggestions.length) { close(); return; }
      dropdown.style.display = 'block';
      dropdown.innerHTML = suggestions.map((c, i) => `
        <div class="ac-item ${i === activeIdx ? 'active' : ''}" data-idx="${i}">
          <div class="ac-name">${this.esc(c.name || c.email)}</div>
          ${c.name ? `<div class="ac-email">${this.esc(c.email)}</div>` : ''}
        </div>
      `).join('');
      dropdown.querySelectorAll('.ac-item').forEach((row) => {
        row.addEventListener('mousedown', (e) => { e.preventDefault(); apply(suggestions[parseInt(row.dataset.idx)]); });
      });
    };

    const apply = (contact) => {
      const cur = input.value;
      const lastSep = Math.max(cur.lastIndexOf(','), cur.lastIndexOf(';'));
      const head = lastSep >= 0 ? cur.slice(0, lastSep + 1) + ' ' : '';
      const addr = contact.name ? `${contact.name} <${contact.email}>` : contact.email;
      input.value = head + addr + ', ';
      close();
      this.markDirty();
    };

    const lookup = async () => {
      const cur = input.value;
      const lastSep = Math.max(cur.lastIndexOf(','), cur.lastIndexOf(';'));
      const term = cur.slice(lastSep + 1).trim().toLowerCase();
      if (term.length < 2) { close(); return; }
      try {
        const rows = await API.getContacts(term);
        suggestions = (rows || []).slice(0, 8);
        activeIdx = suggestions.length ? 0 : -1;
        render();
      } catch (e) { close(); }
    };

    let debounce;
    input.addEventListener('input', () => {
      this.markDirty();
      clearTimeout(debounce);
      debounce = setTimeout(lookup, 150);
    });
    input.addEventListener('keydown', (e) => {
      if (dropdown.style.display !== 'block') return;
      if (e.key === 'ArrowDown') { e.preventDefault(); activeIdx = Math.min(suggestions.length - 1, activeIdx + 1); render(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); activeIdx = Math.max(0, activeIdx - 1); render(); }
      else if (e.key === 'Enter' || e.key === 'Tab') {
        if (activeIdx >= 0) { e.preventDefault(); apply(suggestions[activeIdx]); }
      } else if (e.key === 'Escape') { close(); }
    });
    input.addEventListener('blur', () => setTimeout(close, 200));
  },

  extractEmails(str) {
    const re = /[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}/g;
    return [...new Set((String(str || '').match(re) || []).map(e => e.toLowerCase()))];
  },

  renderAttachments() {
    const el = document.getElementById('compose-attachments');
    if (!el) return;
    el.innerHTML = this.attachments.map((f, i) => `
      <div class="compose-attachment-chip">
        ${Icon('attachment', { size: 12 })} ${this.esc(f.name)} (${this.formatSize(f.size)})
        <span class="remove" data-index="${i}" title="Entfernen">${Icon('close', { size: 12 })}</span>
      </div>
    `).join('');
    el.querySelectorAll('.remove').forEach(btn => {
      btn.addEventListener('click', () => {
        this.attachments.splice(parseInt(btn.dataset.index), 1);
        this.renderAttachments();
      });
    });
  },

  formatSize(bytes) {
    if (!bytes) return '0 B';
    const units = ['B', 'KB', 'MB', 'GB'];
    let i = 0;
    while (bytes >= 1024 && i < units.length - 1) { bytes /= 1024; i++; }
    return bytes.toFixed(i > 0 ? 1 : 0) + ' ' + units[i];
  },

  esc(str) {
    if (!str) return '';
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  }
};
