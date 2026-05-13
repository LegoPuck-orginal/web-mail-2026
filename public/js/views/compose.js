/**
 * Compose View — Email Composition Window
 */
const ComposeView = {
  attachments: [],

  show(account, options = {}) {
    if (!account) { Toast.error('Kein E-Mail-Konto ausgewählt'); return; }
    this.attachments = [];
    const { replyTo, replyAll, forward } = options;
    let to = '', cc = '', subject = '', body = '', inReplyTo = '', references = '';

    const formatQuote = (msg, header) => {
      const fromStr = msg.from?.map(f => f.name ? `${f.name} <${f.address}>` : f.address).join(', ') || '';
      const dateStr = msg.date ? new Date(msg.date).toLocaleString('de-DE') : '';
      const body = (msg.text || '').split('\n').map(l => '> ' + l).join('\n');
      return `\n\n--- ${header} ---\nVon: ${fromStr}\nDatum: ${dateStr}\nBetreff: ${msg.subject || ''}\n\n${body}`;
    };

    if (replyTo) {
      const replyAddr = replyTo.replyTo?.[0]?.address || replyTo.from?.[0]?.address || '';
      to = replyAddr;
      subject = replyTo.subject?.startsWith('Re:') ? replyTo.subject : `Re: ${replyTo.subject || ''}`;
      body = formatQuote(replyTo, 'Originalnachricht');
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
      body = formatQuote(replyAll, 'Originalnachricht');
      inReplyTo = replyAll.messageId || '';
      references = (replyAll.references ? (Array.isArray(replyAll.references) ? replyAll.references.join(' ') : replyAll.references) + ' ' : '') + (replyAll.messageId || '');
    }
    if (forward) {
      subject = forward.subject?.startsWith('Fwd:') ? forward.subject : `Fwd: ${forward.subject || ''}`;
      body = formatQuote(forward, 'Weitergeleitete Nachricht');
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
          <div class="compose-field">
            <span class="compose-field-label">An</span>
            <input type="text" id="compose-to" placeholder="empfänger@example.com" value="${this.esc(to)}">
          </div>
          <div class="compose-field">
            <span class="compose-field-label">CC</span>
            <input type="text" id="compose-cc" placeholder="CC Empfänger" value="${this.esc(cc)}">
          </div>
          <div class="compose-field">
            <span class="compose-field-label">BCC</span>
            <input type="text" id="compose-bcc" placeholder="BCC Empfänger">
          </div>
          <div class="compose-field">
            <span class="compose-field-label">Betreff</span>
            <input type="text" id="compose-subject" placeholder="Betreff" value="${this.esc(subject)}">
          </div>
        </div>
        <div class="compose-attachments" id="compose-attachments"></div>
        <div class="compose-body">
          <textarea class="compose-editor" id="compose-editor" placeholder="Nachricht schreiben...">${this.esc(body)}</textarea>
        </div>
        <div class="compose-footer">
          <div class="compose-footer-left">
            <label class="btn btn-ghost btn-sm" style="cursor:pointer">
              ${Icon('attachment', { size: 14 })} <span>Anhang</span>
              <input type="file" id="compose-file" multiple style="display:none">
            </label>
            <span id="compose-status" style="font-size:var(--text-xs);color:var(--text-tertiary);margin-left:var(--space-2)"></span>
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

    overlay.querySelector('#compose-close').onclick = () => overlay.remove();
    overlay.addEventListener('click', (e) => { if (e.target === overlay) overlay.remove(); });

    overlay.querySelector('#compose-file').addEventListener('change', (e) => {
      Array.from(e.target.files).forEach(f => this.attachments.push(f));
      this.renderAttachments();
      e.target.value = '';
    });

    overlay.querySelector('#compose-send').addEventListener('click', async () => {
      const toVal = document.getElementById('compose-to').value.trim();
      if (!toVal) { Toast.warning('Bitte gib einen Empfänger ein'); return; }
      const sendBtn = overlay.querySelector('#compose-send');
      sendBtn.disabled = true;
      sendBtn.innerHTML = '<span class="spinner" style="width:14px;height:14px;border-width:2px"></span> <span>Senden...</span>';
      const status = overlay.querySelector('#compose-status');
      status.textContent = 'Wird gesendet...';

      try {
        const formData = new FormData();
        formData.append('to', toVal);
        formData.append('cc', document.getElementById('compose-cc').value.trim());
        formData.append('bcc', document.getElementById('compose-bcc').value.trim());
        formData.append('subject', document.getElementById('compose-subject').value);
        formData.append('text', document.getElementById('compose-editor').value);
        if (inReplyTo) formData.append('inReplyTo', inReplyTo);
        if (references) formData.append('references', references);
        this.attachments.forEach(f => formData.append('attachments', f));

        await API.sendMail(account.id, formData);
        Toast.success('E-Mail gesendet!');
        overlay.remove();
      } catch (err) {
        Toast.error('Senden fehlgeschlagen: ' + err.message);
        sendBtn.disabled = false;
        sendBtn.innerHTML = Icon('send', { size: 14 }) + ' <span>Senden</span>';
        status.textContent = '';
      }
    });

    overlay.querySelector('#compose-editor').addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') overlay.querySelector('#compose-send').click();
    });

    document.addEventListener('keydown', this._onEsc = (e) => {
      if (e.key === 'Escape' && document.getElementById('compose-overlay')) {
        overlay.remove();
        document.removeEventListener('keydown', this._onEsc);
      }
    });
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
