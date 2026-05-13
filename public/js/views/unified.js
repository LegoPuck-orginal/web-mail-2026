/**
 * Unified Inbox View — aggregates INBOX across all accounts
 */
const UnifiedView = {
  state: { messages: [], loading: true, errors: [] },

  async render() {
    const app = document.getElementById('app');
    app.innerHTML = `<div class="main-layout">
      <aside class="sidebar" id="sidebar"></aside>
      <section class="content-panel" id="content-panel"></section>
    </div>`;
    this.renderSidebar();
    await this.load();
    this.renderList();
  },

  renderSidebar() {
    const el = document.getElementById('sidebar');
    if (!el) return;
    el.innerHTML = `
      <div class="sidebar-header">
        <div class="sidebar-logo">${Icon.logo({ size: 32 })}<div class="sidebar-logo-text"><span>Neo</span>Mail</div></div>
      </div>
      <button class="compose-btn" id="back-inbox">${Icon('back', { size: 16 })} <span>Zurück zur Inbox</span></button>
      <div class="sidebar-section-title" style="padding:var(--space-4) var(--space-3) var(--space-2);color:var(--text-tertiary);font-size:var(--text-xs);text-transform:uppercase;letter-spacing:0.05em">Werkzeuge</div>
      <button class="sidebar-footer-btn" id="nav-contacts">${Icon('users', { size: 16 })} <span>Kontakte</span></button>
      <button class="sidebar-footer-btn" id="nav-filters">${Icon('filter', { size: 16 })} <span>Filter & Regeln</span></button>
      <button class="sidebar-footer-btn" id="nav-scheduled">${Icon('clock', { size: 16 })} <span>Geplante Mails</span></button>
      <button class="sidebar-footer-btn active">${Icon('inboxMulti', { size: 16 })} <span>Vereinte Inbox</span></button>
    `;
    el.querySelector('#back-inbox')?.addEventListener('click', () => { location.hash = '#/inbox'; });
    el.querySelector('#nav-contacts')?.addEventListener('click', () => { location.hash = '#/contacts'; });
    el.querySelector('#nav-filters')?.addEventListener('click', () => { location.hash = '#/filters'; });
    el.querySelector('#nav-scheduled')?.addEventListener('click', () => { location.hash = '#/scheduled'; });
  },

  async load() {
    this.state.loading = true;
    try {
      const res = await API.getUnifiedInbox();
      this.state.messages = res.messages || [];
      this.state.errors = res.errors || [];
    } catch (err) {
      Toast.error('Laden fehlgeschlagen: ' + err.message);
      this.state.messages = [];
    } finally {
      this.state.loading = false;
    }
  },

  renderList() {
    const el = document.getElementById('content-panel');
    if (!el) return;

    el.innerHTML = `
      <div class="content-toolbar">
        <h2 style="font-size:var(--text-lg);font-weight:600">Vereinte Inbox (${this.state.messages.length})</h2>
        <div style="flex:1"></div>
        <button class="btn btn-sm" id="refresh-unified">${Icon('refresh', { size: 14 })} Aktualisieren</button>
      </div>
      ${this.state.errors.length ? `<div class="alert-warning">Einige Konten konnten nicht geladen werden (${this.state.errors.length}).</div>` : ''}
      <div class="message-list" id="unified-list">
        ${this.state.messages.length === 0 ? `
          <div class="empty-state" style="padding:var(--space-12) 0">
            <div class="empty-state-icon">${Icon('inboxMulti', { size: 48 })}</div>
            <div class="empty-state-title">Keine Nachrichten</div>
          </div>
        ` : this.state.messages.map(m => {
          const from = m.envelope?.from?.[0];
          const senderName = from?.name || from?.address || 'Unbekannt';
          const isUnread = !m.flags?.includes('\\Seen');
          const date = m.date ? new Date(m.date).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' }) : '';
          return `
            <div class="message-item ${isUnread ? 'unread' : ''}" data-account="${m.accountId}" data-uid="${m.uid}">
              <div class="message-item-content">
                <div class="message-item-header">
                  <span class="message-item-sender truncate">
                    ${isUnread ? '<span class="unread-dot" style="display:inline-block;margin-right:6px"></span>' : ''}
                    ${this.esc(senderName)}
                  </span>
                  <span class="message-item-date">${date}</span>
                </div>
                <div class="message-item-subject truncate">${this.esc(m.envelope?.subject || '(Kein Betreff)')}</div>
                <div class="message-item-flags">
                  <span class="account-pill" title="${this.esc(m.accountEmail)}">${this.esc(m.accountName)}</span>
                  ${m.hasAttachments ? `<span class="message-item-attachment">${Icon('attachment', { size: 14 })}</span>` : ''}
                </div>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;
    el.querySelector('#refresh-unified')?.addEventListener('click', async () => { await this.load(); this.renderList(); });
    el.querySelectorAll('.message-item').forEach(row => {
      row.addEventListener('click', () => {
        // Jump into the corresponding account's normal inbox view
        const accId = parseInt(row.dataset.account);
        const uid = parseInt(row.dataset.uid);
        if (!InboxView.state.accounts || !InboxView.state.accounts.length) {
          API.getAccounts().then(list => { InboxView.state.accounts = list; this._jump(accId, uid); });
        } else {
          this._jump(accId, uid);
        }
      });
    });
  },

  _jump(accountId, uid) {
    const acc = InboxView.state.accounts.find(a => a.id === accountId);
    if (!acc) { Toast.error('Konto nicht gefunden'); return; }
    InboxView.state.currentAccount = acc;
    InboxView.state.currentFolder = 'INBOX';
    location.hash = '#/inbox';
    setTimeout(() => InboxView.openMessage(uid), 400);
  },

  esc(str) {
    if (!str) return '';
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  }
};
