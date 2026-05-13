/**
 * Account Management View
 */
const AccountsView = {
  accounts: [],

  async render() {
    const app = document.getElementById('app');
    app.innerHTML = `
      <div class="main-layout">
        <div class="settings-layout" style="background:var(--bg-primary)">
          <div class="settings-header">
            <div style="display:flex;align-items:center;gap:var(--space-3)">
              <button class="btn-icon" id="accounts-back" title="Zurück">${Icon('back', { size: 18 })}</button>
              <h1 style="display:flex;align-items:center;gap:var(--space-3)">${Icon('mail', { size: 22 })} E-Mail Konten</h1>
            </div>
            <button class="btn btn-primary" id="add-account-btn">${Icon('plus', { size: 14 })} <span>Konto hinzufügen</span></button>
          </div>
          <div class="settings-body" id="accounts-body">
            <div class="loading-center"><div class="spinner spinner-lg"></div></div>
          </div>
        </div>
      </div>
    `;
    document.getElementById('accounts-back').onclick = () => { location.hash = '#/inbox'; };
    document.getElementById('add-account-btn').onclick = () => this.showAddForm();
    await this.loadAccounts();
  },

  async loadAccounts() {
    try {
      this.accounts = await API.getAccounts();
      this.renderList();
    } catch (err) { Toast.error(err.message); }
  },

  renderList() {
    const el = document.getElementById('accounts-body');
    if (this.accounts.length === 0) {
      el.innerHTML = `<div class="empty-state"><div class="empty-state-icon">${Icon('mail', { size: 48 })}</div>
        <div class="empty-state-title">Keine E-Mail-Konten</div>
        <div class="empty-state-text">Füge dein erstes IMAP/SMTP Konto hinzu.</div></div>`;
      return;
    }
    el.innerHTML = `<div style="display:grid;gap:var(--space-4)">
      ${this.accounts.map(a => `
        <div class="card">
          <div class="card-header">
            <div>
              <div class="card-title">${this.esc(a.name)}</div>
              <div style="font-size:var(--text-sm);color:var(--text-secondary)">${this.esc(a.email)}</div>
            </div>
            <div style="display:flex;gap:var(--space-2)">
              ${a.is_default ? '<span class="badge badge-active">Standard</span>' : ''}
              <button class="btn btn-sm btn-ghost" data-test="${a.id}">${Icon('plug', { size: 14 })} <span>Testen</span></button>
              <button class="btn btn-sm btn-ghost" data-signature="${a.id}" title="Signatur">${Icon('edit', { size: 14 })} <span>Signatur</span></button>
              <button class="btn btn-sm btn-ghost" data-edit="${a.id}" title="Bearbeiten">${Icon('edit', { size: 14 })}</button>
              <button class="btn btn-sm btn-ghost" data-delete="${a.id}" title="Löschen" style="color:var(--error)">${Icon('trash', { size: 14 })}</button>
            </div>
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:var(--space-4);font-size:var(--text-sm);color:var(--text-secondary)">
            <div><span style="color:var(--text-tertiary)">IMAP:</span> ${this.esc(a.imap_host)}:${a.imap_port}</div>
            <div><span style="color:var(--text-tertiary)">SMTP:</span> ${this.esc(a.smtp_host)}:${a.smtp_port}</div>
            <div><span style="color:var(--text-tertiary)">User:</span> ${this.esc(a.username)}</div>
            <div style="display:flex;align-items:center;gap:var(--space-1)"><span style="color:var(--text-tertiary)">TLS:</span> <span class="${a.imap_tls ? 'icon-success' : 'icon-danger'}">${Icon(a.imap_tls ? 'check' : 'close', { size: 14 })}</span> / <span class="${a.smtp_tls ? 'icon-success' : 'icon-danger'}">${Icon(a.smtp_tls ? 'check' : 'close', { size: 14 })}</span></div>
          </div>
        </div>
      `).join('')}
    </div>`;

    el.querySelectorAll('[data-test]').forEach(btn => {
      btn.onclick = async () => {
        btn.disabled = true;
        btn.innerHTML = '<span class="spinner" style="width:14px;height:14px;border-width:2px"></span> <span>Teste...</span>';
        try {
          const r = await API.testAccount(parseInt(btn.dataset.test));
          if (r.imap.success && r.smtp.success) {
            Toast.success('Verbindung erfolgreich! IMAP & SMTP funktionieren.');
          } else {
            // Show detailed error modal
            const errorHtml = `
              <div style="margin-bottom:var(--space-3)">
                <h4 style="color:${r.imap.success ? 'var(--success)' : 'var(--error)'}">IMAP (Posteingang): ${r.imap.success ? 'Erfolgreich ✓' : 'Fehler ✕'}</h4>
                ${!r.imap.success ? `<pre class="mono" style="background:var(--bg-tertiary);padding:8px;border-radius:4px;font-size:12px;white-space:pre-wrap;color:var(--error)">${this.esc(r.imap.error)}</pre>` : ''}
              </div>
              <div>
                <h4 style="color:${r.smtp.success ? 'var(--success)' : 'var(--error)'}">SMTP (Postausgang): ${r.smtp.success ? 'Erfolgreich ✓' : 'Fehler ✕'}</h4>
                ${!r.smtp.success ? `<pre class="mono" style="background:var(--bg-tertiary);padding:8px;border-radius:4px;font-size:12px;white-space:pre-wrap;color:var(--error)">${this.esc(r.smtp.error)}</pre>` : ''}
              </div>
            `;
            Modal.alert('Verbindungstest fehlgeschlagen', errorHtml);
          }
        } catch (err) { 
          Modal.alert('Kritischer Fehler beim Testen', `<pre style="color:var(--error)">${this.esc(err.message)}</pre>`);
        }
        btn.disabled = false;
        btn.innerHTML = Icon('plug', { size: 14 }) + ' <span>Testen</span>';
      };
    });
    el.querySelectorAll('[data-delete]').forEach(btn => {
      btn.onclick = () => Modal.confirm('Konto löschen', 'Möchtest du dieses E-Mail-Konto wirklich löschen?', async () => {
        try { await API.deleteAccount(parseInt(btn.dataset.delete)); Toast.success('Gelöscht'); this.loadAccounts(); }
        catch (err) { Toast.error(err.message); }
      });
    });
    el.querySelectorAll('[data-edit]').forEach(btn => {
      btn.onclick = () => this.showAddForm(this.accounts.find(a => a.id == btn.dataset.edit));
    });
    el.querySelectorAll('[data-signature]').forEach(btn => {
      btn.onclick = () => this.showSignatureModal(this.accounts.find(a => a.id == btn.dataset.signature));
    });
  },

  showSignatureModal(account) {
    if (!account) return;
    const container = document.createElement('div');
    container.innerHTML = `
      <p style="color:var(--text-secondary);font-size:var(--text-sm);margin-bottom:var(--space-3)">
        Signatur für <strong>${this.esc(account.email)}</strong> — wird beim Verfassen automatisch angefügt.
      </p>
      <div class="rt-toolbar" style="margin-bottom:var(--space-2)">
        <button class="rt-btn" type="button" data-cmd="bold" title="Fett">${Icon('bold', { size: 14 })}</button>
        <button class="rt-btn" type="button" data-cmd="italic" title="Kursiv">${Icon('italic', { size: 14 })}</button>
        <button class="rt-btn" type="button" data-cmd="underline" title="Unterstrichen">${Icon('underline', { size: 14 })}</button>
        <button class="rt-btn" type="button" data-cmd="createLink" title="Link">${Icon('link', { size: 14 })}</button>
      </div>
      <div id="sig-editor" class="compose-editor" contenteditable="true" style="min-height:160px;padding:var(--space-3);border:1px solid var(--border-default);border-radius:var(--radius-md);background:var(--bg-primary)">${account.signature_html || (account.signature || '').replace(/\n/g, '<br>')}</div>
    `;
    container.querySelectorAll('.rt-btn').forEach((b) => {
      b.onclick = () => {
        const cmd = b.dataset.cmd;
        if (cmd === 'createLink') {
          const url = prompt('URL:');
          if (url) document.execCommand('createLink', false, url);
        } else document.execCommand(cmd, false, null);
        container.querySelector('#sig-editor')?.focus();
      };
    });

    Modal.show({
      title: 'Signatur',
      content: container,
      confirmText: 'Speichern',
      onConfirm: async () => {
        const html = container.querySelector('#sig-editor').innerHTML;
        const text = container.querySelector('#sig-editor').innerText;
        try {
          await API.updateSignature(account.id, text, html);
          Toast.success('Signatur gespeichert');
          await this.loadAccounts();
        } catch (err) { Toast.error(err.message); }
      }
    });
  },

  showAddForm(existing = null) {
    Modal.form(existing ? 'Konto bearbeiten' : 'Neues E-Mail-Konto', `
      <div class="form-group"><label class="form-label">Anzeigename</label>
        <input name="name" class="form-input" value="${this.esc(existing?.name || '')}" placeholder="z.B. Privat" required></div>
      <div class="form-group"><label class="form-label">E-Mail Adresse</label>
        <input name="email" id="email_input" class="form-input" value="${this.esc(existing?.email || '')}" placeholder="mail@example.com" required></div>
      <div class="form-row">
        <div class="form-group"><label class="form-label">IMAP Host</label>
          <input name="imap_host" id="imap_host_input" class="form-input" value="${this.esc(existing?.imap_host || '')}" placeholder="imap.example.com" required></div>
        <div class="form-group"><label class="form-label">IMAP Port</label>
          <input name="imap_port" id="imap_port_input" type="number" class="form-input" value="${existing?.imap_port || 993}"></div>
      </div>
      <div class="form-row">
        <div class="form-group"><label class="form-label">SMTP Host</label>
          <input name="smtp_host" id="smtp_host_input" class="form-input" value="${this.esc(existing?.smtp_host || '')}" placeholder="smtp.example.com" required></div>
        <div class="form-group"><label class="form-label">SMTP Port</label>
          <input name="smtp_port" id="smtp_port_input" type="number" class="form-input" value="${existing?.smtp_port || 465}"></div>
      </div>
      <div class="form-group"><label class="form-label">Benutzername</label>
        <input name="username" id="username_input" class="form-input" value="${this.esc(existing?.username || '')}" placeholder="mail@example.com" required></div>
      <div class="form-group"><label class="form-label">Passwort ${existing ? '(leer = unverändert)' : ''}</label>
        <input name="password" type="password" class="form-input" ${existing ? '' : 'required'}></div>
      <div class="form-row">
        <div class="form-group"><label class="form-check"><input type="checkbox" name="imap_tls" id="imap_tls_input" ${existing ? (existing.imap_tls ? 'checked' : '') : 'checked'}> IMAP TLS</label></div>
        <div class="form-group"><label class="form-check"><input type="checkbox" name="smtp_tls" id="smtp_tls_input" ${existing ? (existing.smtp_tls ? 'checked' : '') : 'checked'}> SMTP TLS</label></div>
        <div class="form-group"><label class="form-check"><input type="checkbox" name="is_default" ${existing?.is_default ? 'checked' : ''}> Standard</label></div>
      </div>
    `, async (data) => {
      try {
        data.imap_port = parseInt(data.imap_port) || 993;
        data.smtp_port = parseInt(data.smtp_port) || 465;
        // Modal.form returns booleans for checkboxes
        data.imap_tls = data.imap_tls ? 1 : 0;
        data.smtp_tls = data.smtp_tls ? 1 : 0;
        data.is_default = data.is_default ? 1 : 0;

        if (existing) {
          if (!data.password) delete data.password;
          await API.updateAccount(existing.id, data);
          Toast.success('Konto aktualisiert');
        } else {
          await API.createAccount(data);
          Toast.success('Konto erfolgreich hinzugefügt!');
        }
        this.loadAccounts();
      } catch (err) { 
        if (err.details && (err.details.imap || err.details.smtp)) {
          const r = err.details;
          const errorHtml = `
            <div style="margin-bottom:var(--space-3)">
              <h4 style="color:${r.imap?.success ? 'var(--success)' : 'var(--error)'}">IMAP (Posteingang): ${r.imap?.success ? 'Erfolgreich ✓' : 'Fehler ✕'}</h4>
              ${r.imap && !r.imap.success ? `<pre class="mono" style="background:var(--bg-tertiary);padding:8px;border-radius:4px;font-size:12px;white-space:pre-wrap;color:var(--error)">${this.esc(r.imap.error)}</pre>` : ''}
            </div>
            <div>
              <h4 style="color:${r.smtp?.success ? 'var(--success)' : 'var(--error)'}">SMTP (Postausgang): ${r.smtp?.success ? 'Erfolgreich ✓' : 'Fehler ✕'}</h4>
              ${r.smtp && !r.smtp.success ? `<pre class="mono" style="background:var(--bg-tertiary);padding:8px;border-radius:4px;font-size:12px;white-space:pre-wrap;color:var(--error)">${this.esc(r.smtp.error)}</pre>` : ''}
            </div>
          `;
          Modal.alert('Verbindung fehlgeschlagen', errorHtml);
        } else {
          Toast.error(err.message); 
        }
      }
    });

    // Auto-Discovery Logic
    setTimeout(() => {
      const emailInput = document.getElementById('email_input');
      const imapHost = document.getElementById('imap_host_input');
      const smtpHost = document.getElementById('smtp_host_input');
      const username = document.getElementById('username_input');
      const imapPort = document.getElementById('imap_port_input');
      const smtpPort = document.getElementById('smtp_port_input');
      const imapTls = document.getElementById('imap_tls_input');
      const smtpTls = document.getElementById('smtp_tls_input');

      if (emailInput) {
        emailInput.addEventListener('blur', async () => {
          const email = emailInput.value.trim();
          if (!email || !email.includes('@')) return;

          if (!username.value) username.value = email;
          if (imapHost.value || smtpHost.value) return; // Don't overwrite

          const originalText = emailInput.style.color;
          emailInput.style.color = 'var(--primary)'; // Indicate loading

          try {
            const config = await API.discoverAccount(email);
            if (config.success) {
              imapHost.value = config.imap_host || '';
              if (config.imap_port) imapPort.value = config.imap_port;
              smtpHost.value = config.smtp_host || '';
              if (config.smtp_port) smtpPort.value = config.smtp_port;
              if (imapTls && config.imap_tls !== undefined) imapTls.checked = !!config.imap_tls;
              if (smtpTls && config.smtp_tls !== undefined) smtpTls.checked = !!config.smtp_tls;

              if (config.source === 'ispdb') {
                Toast.success('Server-Einstellungen via Mozilla ISPDB automatisch erkannt!');
              } else if (config.source === 'preset') {
                Toast.info('Server-Einstellungen für diesen Anbieter automatisch erkannt.');
              } else {
                Toast.info(`Standard-Server für diese Domain werden ausprobiert.`);
              }
            }
          } catch (err) {
            console.error('Auto-discovery error:', err);
          } finally {
            emailInput.style.color = originalText;
          }
        });
      }
    }, 100);
  },

  esc(str) { if (!str) return ''; const d = document.createElement('div'); d.textContent = str; return d.innerHTML; }
};
