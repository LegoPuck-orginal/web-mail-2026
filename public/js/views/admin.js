/**
 * Admin Panel View
 */
const AdminView = {
  tab: 'providers',

  async render() {
    const app = document.getElementById('app');
    app.innerHTML = `
      <div class="main-layout">
        <div class="settings-layout" style="background:var(--bg-primary)">
          <div class="settings-header">
            <div style="display:flex;align-items:center;gap:var(--space-3)">
              <button class="btn-icon" id="admin-back" title="Zurück">${Icon('back', { size: 18 })}</button>
              <h1 style="display:flex;align-items:center;gap:var(--space-3)">${Icon('settings', { size: 22 })} Admin Panel</h1>
            </div>
            <div style="display:flex;gap:var(--space-2)">
              <button class="btn ${this.tab === 'providers' ? 'btn-primary' : ''}" id="tab-providers">OIDC Provider</button>
              <button class="btn ${this.tab === 'users' ? 'btn-primary' : ''}" id="tab-users">Benutzer</button>
            </div>
          </div>
          <div class="settings-body" id="admin-body">
            <div class="loading-center"><div class="spinner spinner-lg"></div></div>
          </div>
        </div>
      </div>
    `;
    document.getElementById('admin-back').onclick = () => { location.hash = '#/inbox'; };
    document.getElementById('tab-providers').onclick = () => { this.tab = 'providers'; this.loadTab(); };
    document.getElementById('tab-users').onclick = () => { this.tab = 'users'; this.loadTab(); };
    await this.loadTab();
  },

  async loadTab() {
    // Update tab buttons
    document.getElementById('tab-providers').className = `btn ${this.tab === 'providers' ? 'btn-primary' : ''}`;
    document.getElementById('tab-users').className = `btn ${this.tab === 'users' ? 'btn-primary' : ''}`;
    
    if (this.tab === 'providers') await this.loadProviders();
    else await this.loadUsers();
  },

  async loadProviders() {
    const el = document.getElementById('admin-body');
    try {
      const providers = await API.getOIDCProviders();
      el.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:var(--space-4)">
          <h2 style="font-size:var(--text-lg)">OpenID Connect Provider</h2>
          <button class="btn btn-primary" id="add-provider-btn">${Icon('plus', { size: 14 })} <span>Provider hinzufügen</span></button>
        </div>
        ${providers.length === 0 ? `<div class="empty-state"><div class="empty-state-icon">${Icon('lock', { size: 48 })}</div><div class="empty-state-title">Keine Provider konfiguriert</div></div>` : `
          <div class="table-container"><table>
            <thead><tr><th>Name</th><th>Issuer</th><th>Client ID</th><th>Status</th><th>Aktionen</th></tr></thead>
            <tbody>
              ${providers.map(p => `<tr>
                <td style="font-weight:600;color:var(--text-primary)">${this.esc(p.name)}</td>
                <td class="mono" style="font-size:var(--text-xs)">${this.esc(p.issuer)}</td>
                <td class="mono" style="font-size:var(--text-xs)">${this.esc(p.client_id)}</td>
                <td>${p.is_active ? '<span class="badge badge-active">Aktiv</span>' : '<span class="badge badge-inactive">Inaktiv</span>'}</td>
                <td>
                  <button class="btn btn-sm btn-ghost" data-edit-p="${p.id}" title="Bearbeiten">${Icon('edit', { size: 14 })}</button>
                  <button class="btn btn-sm btn-ghost" data-toggle-p="${p.id}" data-active="${p.is_active}" title="${p.is_active ? 'Deaktivieren' : 'Aktivieren'}">${Icon(p.is_active ? 'pause' : 'play', { size: 14 })}</button>
                  <button class="btn btn-sm btn-ghost" data-delete-p="${p.id}" title="Löschen" style="color:var(--error)">${Icon('trash', { size: 14 })}</button>
                </td>
              </tr>`).join('')}
            </tbody>
          </table></div>
        `}
      `;
      document.getElementById('add-provider-btn').onclick = () => this.showProviderForm();
      el.querySelectorAll('[data-edit-p]').forEach(btn => {
        btn.onclick = () => this.showProviderForm(providers.find(p => p.id == btn.dataset.editP));
      });
      el.querySelectorAll('[data-toggle-p]').forEach(btn => {
        btn.onclick = async () => {
          try {
            await API.updateOIDCProvider(parseInt(btn.dataset.toggleP), { is_active: btn.dataset.active !== '1' });
            Toast.success('Status geändert'); this.loadProviders();
          } catch (err) { Toast.error(err.message); }
        };
      });
      el.querySelectorAll('[data-delete-p]').forEach(btn => {
        btn.onclick = () => Modal.confirm('Provider löschen', 'Wirklich löschen?', async () => {
          try { await API.deleteOIDCProvider(parseInt(btn.dataset.deleteP)); Toast.success('Gelöscht'); this.loadProviders(); }
          catch (err) { Toast.error(err.message); }
        });
      });
    } catch (err) { el.innerHTML = `<div class="empty-state"><div class="empty-state-title" style="color:var(--error)">${err.message}</div></div>`; }
  },

  async loadUsers() {
    const el = document.getElementById('admin-body');
    try {
      const users = await API.getUsers();
      el.innerHTML = `
        <h2 style="font-size:var(--text-lg);margin-bottom:var(--space-4)">Benutzer (${users.length})</h2>
        <div class="table-container"><table>
          <thead><tr><th>Name</th><th>E-Mail</th><th>Rolle</th><th>Letzter Login</th><th>Aktionen</th></tr></thead>
          <tbody>
            ${users.map(u => `<tr>
              <td style="font-weight:600;color:var(--text-primary)">${this.esc(u.display_name || '—')}</td>
              <td>${this.esc(u.email || '—')}</td>
              <td><span class="badge ${u.role === 'admin' ? 'badge-admin' : 'badge-user'}">${u.role}</span></td>
              <td style="font-size:var(--text-xs)">${u.last_login ? new Date(u.last_login).toLocaleString('de-DE') : '—'}</td>
              <td>
                <button class="btn btn-sm btn-ghost" data-toggle-role="${u.id}" data-role="${u.role}" title="Rolle wechseln">
                  ${u.role === 'admin' ? Icon('user', { size: 14 }) + ' <span>→ User</span>' : Icon('crown', { size: 14 }) + ' <span>→ Admin</span>'}
                </button>
                <button class="btn btn-sm btn-ghost" data-delete-u="${u.id}" title="Löschen" style="color:var(--error)">${Icon('trash', { size: 14 })}</button>
              </td>
            </tr>`).join('')}
          </tbody>
        </table></div>
      `;
      el.querySelectorAll('[data-toggle-role]').forEach(btn => {
        btn.onclick = async () => {
          const newRole = btn.dataset.role === 'admin' ? 'user' : 'admin';
          try { await API.updateUserRole(parseInt(btn.dataset.toggleRole), newRole); Toast.success('Rolle geändert'); this.loadUsers(); }
          catch (err) { Toast.error(err.message); }
        };
      });
      el.querySelectorAll('[data-delete-u]').forEach(btn => {
        btn.onclick = () => Modal.confirm('Benutzer löschen', 'Wirklich löschen?', async () => {
          try { await API.deleteUser(parseInt(btn.dataset.deleteU)); Toast.success('Gelöscht'); this.loadUsers(); }
          catch (err) { Toast.error(err.message); }
        });
      });
    } catch (err) { el.innerHTML = `<div class="empty-state"><div class="empty-state-title" style="color:var(--error)">${err.message}</div></div>`; }
  },

  showProviderForm(existing = null) {
    Modal.form(existing ? 'Provider bearbeiten' : 'Neuer OIDC Provider', `
      <div class="form-group"><label class="form-label">Name</label>
        <input name="name" class="form-input" value="${this.esc(existing?.name || '')}" required></div>
      <div class="form-group"><label class="form-label">Issuer URL</label>
        <input name="issuer" class="form-input" value="${this.esc(existing?.issuer || '')}" required></div>
      <div class="form-row">
        <div class="form-group"><label class="form-label">Client ID</label>
          <input name="client_id" class="form-input" value="${this.esc(existing?.client_id || '')}" required></div>
        <div class="form-group"><label class="form-label">Client Secret</label>
          <input name="client_secret" type="password" class="form-input" ${existing ? 'placeholder="(unverändert)"' : ''} ${existing ? '' : 'required'}></div>
      </div>
      <div class="form-group"><label class="form-label">Authorization URL (optional)</label>
        <input name="authorization_url" class="form-input" value="${this.esc(existing?.authorization_url || '')}"></div>
      <div class="form-group"><label class="form-label">Token URL (optional)</label>
        <input name="token_url" class="form-input" value="${this.esc(existing?.token_url || '')}"></div>
      <div class="form-group"><label class="form-label">UserInfo URL (optional)</label>
        <input name="userinfo_url" class="form-input" value="${this.esc(existing?.userinfo_url || '')}"></div>
      <div class="form-group"><label class="form-label">Scopes</label>
        <input name="scopes" class="form-input" value="${this.esc(existing?.scopes || 'openid profile email')}"></div>
    `, async (data) => {
      try {
        if (existing) {
          if (!data.client_secret) delete data.client_secret;
          await API.updateOIDCProvider(existing.id, data);
          Toast.success('Provider aktualisiert');
        } else {
          await API.createOIDCProvider(data);
          Toast.success('Provider erstellt');
        }
        this.loadProviders();
      } catch (err) { Toast.error(err.message); }
    });
  },

  esc(str) { if (!str) return ''; const d = document.createElement('div'); d.textContent = str; return d.innerHTML; }
};
