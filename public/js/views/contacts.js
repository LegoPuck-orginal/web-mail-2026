/**
 * Contacts View — Address Book
 */
const ContactsView = {
  contacts: [],

  async render() {
    const app = document.getElementById('app');
    app.innerHTML = `<div class="main-layout">
      <aside class="sidebar" id="sidebar"></aside>
      <section class="content-panel" id="content-panel"></section>
    </div>`;
    if (typeof InboxView !== 'undefined' && InboxView.state.accounts.length === 0) {
      try { InboxView.state.accounts = await API.getAccounts(); } catch (e) { /* ignore */ }
    }
    this.renderSidebar();
    await this.loadContacts();
    this.renderList();
  },

  renderSidebar() {
    const el = document.getElementById('sidebar');
    if (!el) return;
    el.innerHTML = `
      <div class="sidebar-header">
        <div class="sidebar-logo">
          ${Icon.logo({ size: 32 })}
          <div class="sidebar-logo-text"><span>Neo</span>Mail</div>
        </div>
      </div>
      <button class="compose-btn" id="back-inbox">${Icon('back', { size: 16 })} <span>Zurück zur Inbox</span></button>
      <div class="sidebar-section-title" style="padding:var(--space-4) var(--space-3) var(--space-2);color:var(--text-tertiary);font-size:var(--text-xs);text-transform:uppercase;letter-spacing:0.05em">Werkzeuge</div>
      <button class="sidebar-footer-btn active">${Icon('users', { size: 16 })} <span>Kontakte</span></button>
      <button class="sidebar-footer-btn" id="nav-filters">${Icon('filter', { size: 16 })} <span>Filter & Regeln</span></button>
      <button class="sidebar-footer-btn" id="nav-scheduled">${Icon('clock', { size: 16 })} <span>Geplante Mails</span></button>
      <button class="sidebar-footer-btn" id="nav-unified">${Icon('inboxMulti', { size: 16 })} <span>Vereinte Inbox</span></button>
    `;
    el.querySelector('#back-inbox')?.addEventListener('click', () => { location.hash = '#/inbox'; });
    el.querySelector('#nav-filters')?.addEventListener('click', () => { location.hash = '#/filters'; });
    el.querySelector('#nav-scheduled')?.addEventListener('click', () => { location.hash = '#/scheduled'; });
    el.querySelector('#nav-unified')?.addEventListener('click', () => { location.hash = '#/unified'; });
  },

  async loadContacts(q) {
    try { this.contacts = await API.getContacts(q); }
    catch (err) { Toast.error('Kontakte laden fehlgeschlagen: ' + err.message); this.contacts = []; }
  },

  renderList() {
    const el = document.getElementById('content-panel');
    if (!el) return;
    el.innerHTML = `
      <div class="content-toolbar">
        <h2 style="font-size:var(--text-lg);font-weight:600">Kontakte (${this.contacts.length})</h2>
        <div style="flex:1"></div>
        <input type="text" id="contact-search" class="input-plain" placeholder="Suchen…" style="width:200px">
        <button class="btn btn-primary btn-sm" id="contact-add">${Icon('plus', { size: 14 })} Neu</button>
      </div>
      <div class="contact-list">
        ${this.contacts.length === 0 ? `
          <div class="empty-state" style="padding:var(--space-12) 0">
            <div class="empty-state-icon">${Icon('users', { size: 48 })}</div>
            <div class="empty-state-title">Keine Kontakte</div>
            <div class="empty-state-text">Versende E-Mails — Empfänger werden automatisch hinzugefügt.</div>
          </div>
        ` : this.contacts.map(c => `
          <div class="contact-row" data-id="${c.id}">
            <div class="contact-avatar">${this.esc(((c.name || c.email || '?')[0] || '?').toUpperCase())}</div>
            <div class="contact-info">
              <div class="contact-name">${this.esc(c.name || '—')}</div>
              <div class="contact-email">${this.esc(c.email)}</div>
            </div>
            ${c.phone ? `<div class="contact-phone">${this.esc(c.phone)}</div>` : ''}
            <div class="contact-actions">
              <button class="btn-icon" data-act="edit" title="Bearbeiten">${Icon('edit', { size: 14 })}</button>
              <button class="btn-icon btn-icon-danger" data-act="del" title="Löschen">${Icon('trash', { size: 14 })}</button>
            </div>
          </div>
        `).join('')}
      </div>
    `;

    el.querySelector('#contact-search')?.addEventListener('input', (e) => {
      clearTimeout(this._t);
      this._t = setTimeout(async () => { await this.loadContacts(e.target.value); this.renderList(); }, 200);
    });
    el.querySelector('#contact-add')?.addEventListener('click', () => this.openEditModal());
    el.querySelectorAll('.contact-row').forEach((row) => {
      const id = parseInt(row.dataset.id);
      const c = this.contacts.find(x => x.id === id);
      row.querySelector('[data-act="edit"]')?.addEventListener('click', () => this.openEditModal(c));
      row.querySelector('[data-act="del"]')?.addEventListener('click', () => {
        Modal.confirm('Kontakt löschen', `Soll "${c.name || c.email}" gelöscht werden?`, async () => {
          try { await API.deleteContact(id); await this.loadContacts(); this.renderList(); Toast.success('Gelöscht'); }
          catch (err) { Toast.error(err.message); }
        });
      });
    });
  },

  openEditModal(c) {
    const isEdit = !!c;
    const html = `
      <div class="form-grid">
        <label>Name<input type="text" name="name" value="${this.esc(c?.name || '')}"></label>
        <label>E-Mail<input type="email" name="email" value="${this.esc(c?.email || '')}" required></label>
        <label>Telefon<input type="text" name="phone" value="${this.esc(c?.phone || '')}"></label>
        <label>Notizen<textarea name="notes" rows="3">${this.esc(c?.notes || '')}</textarea></label>
      </div>
    `;
    Modal.form(isEdit ? 'Kontakt bearbeiten' : 'Neuer Kontakt', html, async (data) => {
      if (!data.email) { Toast.warning('E-Mail-Adresse fehlt'); return; }
      try {
        if (isEdit) await API.updateContact(c.id, data);
        else await API.createContact(data);
        await this.loadContacts();
        this.renderList();
        Toast.success('Gespeichert');
      } catch (err) { Toast.error(err.message); }
    });
  },

  // Picker dialog for compose view
  async showPicker(onPick) {
    try {
      const list = await API.getContacts();
      const selected = new Set();
      const html = `
        <input type="text" id="picker-search" class="input-plain" placeholder="Suchen…" style="width:100%;margin-bottom:var(--space-3)">
        <div id="picker-list" class="picker-list">
          ${list.map(c => `
            <label class="picker-row" data-email="${this.esc(c.email)}">
              <input type="checkbox" value="${this.esc(c.email)}">
              <span class="contact-name">${this.esc(c.name || c.email)}</span>
              ${c.name ? `<span class="contact-email">${this.esc(c.email)}</span>` : ''}
            </label>
          `).join('')}
        </div>
      `;
      const container = document.createElement('div');
      container.innerHTML = html;
      Modal.show({
        title: 'Kontakte auswählen',
        content: container,
        confirmText: 'Einfügen',
        onConfirm: () => {
          const emails = Array.from(selected);
          if (emails.length && onPick) onPick(emails);
        }
      });
      container.querySelectorAll('input[type=checkbox]').forEach((cb) => {
        cb.addEventListener('change', () => {
          if (cb.checked) selected.add(cb.value); else selected.delete(cb.value);
        });
      });
      container.querySelector('#picker-search')?.addEventListener('input', (e) => {
        const t = e.target.value.toLowerCase();
        container.querySelectorAll('.picker-row').forEach((row) => {
          row.style.display = row.textContent.toLowerCase().includes(t) ? '' : 'none';
        });
      });
    } catch (err) { Toast.error(err.message); }
  },

  esc(str) {
    if (!str) return '';
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  }
};
