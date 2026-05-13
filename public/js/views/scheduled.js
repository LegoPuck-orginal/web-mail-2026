/**
 * Scheduled Mails View
 */
const ScheduledView = {
  items: [],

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
      <button class="sidebar-footer-btn active">${Icon('clock', { size: 16 })} <span>Geplante Mails</span></button>
      <button class="sidebar-footer-btn" id="nav-unified">${Icon('inboxMulti', { size: 16 })} <span>Vereinte Inbox</span></button>
    `;
    el.querySelector('#back-inbox')?.addEventListener('click', () => { location.hash = '#/inbox'; });
    el.querySelector('#nav-contacts')?.addEventListener('click', () => { location.hash = '#/contacts'; });
    el.querySelector('#nav-filters')?.addEventListener('click', () => { location.hash = '#/filters'; });
    el.querySelector('#nav-unified')?.addEventListener('click', () => { location.hash = '#/unified'; });
  },

  async load() {
    try { this.items = await API.getScheduled(); }
    catch (err) { Toast.error('Laden fehlgeschlagen: ' + err.message); this.items = []; }
  },

  renderList() {
    const el = document.getElementById('content-panel');
    if (!el) return;
    el.innerHTML = `
      <div class="content-toolbar">
        <h2 style="font-size:var(--text-lg);font-weight:600">Geplante Mails (${this.items.length})</h2>
      </div>
      <div class="scheduled-list">
        ${this.items.length === 0 ? `
          <div class="empty-state" style="padding:var(--space-12) 0">
            <div class="empty-state-icon">${Icon('clock', { size: 48 })}</div>
            <div class="empty-state-title">Keine geplanten Mails</div>
            <div class="empty-state-text">Im Compose-Fenster über den Button "Planen" einen Versand-Zeitpunkt festlegen.</div>
          </div>
        ` : this.items.map(i => `
          <div class="scheduled-row" data-id="${i.id}">
            <div class="scheduled-status status-${i.status}">${this.statusLabel(i.status)}</div>
            <div class="scheduled-info">
              <div class="scheduled-subject">${this.esc(i.subject || '(Kein Betreff)')}</div>
              <div class="scheduled-meta">
                Konto: ${this.esc(i.account_name)} · An: ${this.esc(i.to_addr)}
              </div>
              <div class="scheduled-meta">
                Geplant: ${new Date(i.send_at).toLocaleString('de-DE')}
                ${i.sent_at ? ` · Gesendet: ${new Date(i.sent_at).toLocaleString('de-DE')}` : ''}
              </div>
              ${i.last_error ? `<div class="scheduled-error">Fehler: ${this.esc(i.last_error)}</div>` : ''}
            </div>
            ${i.status === 'pending' ? `
              <button class="btn-icon btn-icon-danger" data-act="cancel" title="Abbrechen">${Icon('close', { size: 14 })}</button>
            ` : ''}
          </div>
        `).join('')}
      </div>
    `;
    el.querySelectorAll('[data-act="cancel"]').forEach((b) => {
      b.onclick = async () => {
        const id = parseInt(b.closest('.scheduled-row').dataset.id);
        try { await API.cancelScheduled(id); await this.load(); this.renderList(); Toast.success('Abgebrochen'); }
        catch (err) { Toast.error(err.message); }
      };
    });
  },

  statusLabel(s) {
    if (s === 'pending') return 'wartet';
    if (s === 'sent') return 'gesendet';
    if (s === 'failed') return 'fehlgeschlagen';
    if (s === 'cancelled') return 'abgebrochen';
    return s;
  },

  esc(str) {
    if (!str) return '';
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  }
};
