/**
 * Dashboard View — Mailbox Summary & Statistics
 */
const DashboardView = {
  async render() {
    const app = document.getElementById('app');
    app.innerHTML = `
      <div class="main-layout">
        <div class="settings-layout" style="background:var(--bg-primary)">
          <div class="settings-header">
            <div style="display:flex;align-items:center;gap:var(--space-3)">
              <button class="btn-icon" id="dashboard-back" title="Zurück">${Icon('back', { size: 18 })}</button>
              <h1 style="display:flex;align-items:center;gap:var(--space-3)">${Icon('inbox', { size: 22 })} Mailbox-Übersicht</h1>
            </div>
          </div>
          <div class="settings-body" id="dashboard-body">
            <div class="loading-center"><div class="spinner spinner-lg"></div></div>
          </div>
        </div>
      </div>
    `;
    document.getElementById('dashboard-back').onclick = () => { location.hash = '#/inbox'; };
    await this.loadSummary();
  },

  async loadSummary() {
    const el = document.getElementById('dashboard-body');
    try {
      const accounts = await API.getAccounts();
      if (accounts.length === 0) {
        el.innerHTML = `<div class="empty-state"><div class="empty-state-icon">${Icon('mail', { size: 48 })}</div>
          <div class="empty-state-title">Keine E-Mail-Konten</div></div>`;
        return;
      }

      let totalUnread = 0;
      let totalMessages = 0;
      const accountStats = [];

      for (const account of accounts) {
        try {
          const folders = await API.getFolders(account.id);
          let accountUnread = 0;
          let accountTotal = 0;
          const folderStats = [];

          for (const folder of folders) {
            const count = folder.messages || 0;
            const unread = folder.unread || 0;
            accountUnread += unread;
            accountTotal += count;
            folderStats.push({ name: folder.name, count, unread });
          }

          totalUnread += accountUnread;
          totalMessages += accountTotal;
          accountStats.push({ account, accountUnread, accountTotal, folderStats });
        } catch (e) {
          console.error('Failed to load stats for account', account.id);
        }
      }

      el.innerHTML = `
        <div style="display:grid;gap:var(--space-4)">
          <!-- Overall Stats -->
          <div class="card">
            <div class="card-header">
              <h3 style="margin:0">Gesamt-Statistik</h3>
            </div>
            <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:var(--space-4);padding:var(--space-4)">
              <div style="text-align:center;padding:var(--space-3);border:1px solid var(--bg-tertiary);border-radius:8px">
                <div style="font-size:var(--text-lg);font-weight:600;color:var(--primary)">${totalMessages}</div>
                <div style="font-size:var(--text-sm);color:var(--text-secondary);margin-top:var(--space-1)">Nachrichten gesamt</div>
              </div>
              <div style="text-align:center;padding:var(--space-3);border:1px solid var(--bg-tertiary);border-radius:8px">
                <div style="font-size:var(--text-lg);font-weight:600;color:var(--error)">${totalUnread}</div>
                <div style="font-size:var(--text-sm);color:var(--text-secondary);margin-top:var(--space-1)">Ungelesene</div>
              </div>
              <div style="text-align:center;padding:var(--space-3);border:1px solid var(--bg-tertiary);border-radius:8px">
                <div style="font-size:var(--text-lg);font-weight:600">${accounts.length}</div>
                <div style="font-size:var(--text-sm);color:var(--text-secondary);margin-top:var(--space-1)">E-Mail Konten</div>
              </div>
            </div>
          </div>

          <!-- Per-Account Stats -->
          ${accountStats.map(stat => `
            <div class="card">
              <div class="card-header">
                <h3 style="margin:0">${this.esc(stat.account.name)}</h3>
                <span style="font-size:var(--text-sm);color:var(--text-secondary)">${this.esc(stat.account.email)}</span>
              </div>
              <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:var(--space-2);padding:var(--space-3)">
                ${stat.folderStats.map(f => `
                  <div style="padding:var(--space-2);background:var(--bg-secondary);border-radius:6px">
                    <div style="font-size:var(--text-sm);font-weight:600;color:var(--text-primary)">${this.esc(f.name)}</div>
                    <div style="display:flex;gap:var(--space-2);margin-top:var(--space-1);font-size:var(--text-xs);color:var(--text-secondary)">
                      <span title="Gesamt">${f.count}</span>
                      ${f.unread > 0 ? `<span style="color:var(--error)" title="Ungelesen">📨 ${f.unread}</span>` : ''}
                    </div>
                  </div>
                `).join('')}
              </div>
            </div>
          `).join('')}
        </div>
      `;
    } catch (err) {
      el.innerHTML = `<div class="empty-state"><div class="empty-state-title" style="color:var(--error)">${err.message}</div></div>`;
    }
  },

  esc(str) { if (!str) return ''; const d = document.createElement('div'); d.textContent = str; return d.innerHTML; }
};
