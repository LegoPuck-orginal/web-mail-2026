/**
 * Login View
 */
const LoginView = {
  async render() {
    let providers = [];
    try { providers = await API.getProviders(); } catch (e) { /* no providers yet */ }

    const app = document.getElementById('app');
    app.innerHTML = `
      <div class="login-container">
        <div class="login-card">
          <div class="login-logo">
            ${Icon.logo({ size: 48 })}
            <div class="login-logo-text"><span>Neo</span>Mail</div>
          </div>
          <p class="login-subtitle">Melde dich an, um auf deine E-Mails zuzugreifen</p>
          <div class="login-providers" id="login-providers">
            ${providers.length === 0 ? `
              <div class="empty-state" style="padding:var(--space-6)">
                <div class="empty-state-icon">${Icon('settings', { size: 40 })}</div>
                <div class="empty-state-title">Kein OIDC Provider konfiguriert</div>
                <div class="empty-state-text">Bitte richte zuerst einen OpenID Connect Provider ein.</div>
              </div>
            ` : providers.map(p => `
              <a href="/auth/login/${p.id}" class="login-provider-btn">
                ${Icon('lock', { size: 16 })}
                <span>Anmelden mit ${this.escapeHtml(p.name)}</span>
              </a>
            `).join('')}
          </div>
          <div class="login-setup-link">
            <a href="#" id="setup-link">Ersteinrichtung (Setup)</a>
          </div>
        </div>
      </div>
    `;

    document.getElementById('setup-link')?.addEventListener('click', (e) => {
      e.preventDefault();
      this.showSetup();
    });
  },

  showSetup() {
    Modal.form('OIDC Provider einrichten', `
      <div class="form-group">
        <label class="form-label">Setup Key</label>
        <input name="setup_key" type="password" class="form-input" placeholder="Aus .env Datei" required>
      </div>
      <div class="form-group">
        <label class="form-label">Provider Name</label>
        <input name="name" class="form-input" placeholder="z.B. Keycloak, Authentik, Google" required>
      </div>
      <div class="form-group">
        <label class="form-label">Issuer URL</label>
        <input name="issuer" class="form-input" placeholder="https://auth.example.com/realms/master" required>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label class="form-label">Client ID</label>
          <input name="client_id" class="form-input" required>
        </div>
        <div class="form-group">
          <label class="form-label">Client Secret</label>
          <input name="client_secret" type="password" class="form-input" required>
        </div>
      </div>
      <div class="form-group">
        <label class="form-label">Authorization URL <span class="form-hint">(optional, für Discovery leer lassen)</span></label>
        <input name="authorization_url" class="form-input" placeholder="Auto-Discovery">
      </div>
      <div class="form-group">
        <label class="form-label">Token URL <span class="form-hint">(optional)</span></label>
        <input name="token_url" class="form-input" placeholder="Auto-Discovery">
      </div>
      <div class="form-group">
        <label class="form-label">UserInfo URL <span class="form-hint">(optional)</span></label>
        <input name="userinfo_url" class="form-input" placeholder="Auto-Discovery">
      </div>
      <div class="form-group">
        <label class="form-label">Scopes</label>
        <input name="scopes" class="form-input" value="openid profile email">
      </div>
    `, async (data) => {
      try {
        await API.setup(data);
        Toast.success('OIDC Provider erfolgreich eingerichtet! Seite wird neu geladen...');
        setTimeout(() => location.reload(), 1500);
      } catch (err) {
        Modal.alert('Setup fehlgeschlagen', `<p style="color:var(--error)">${this.escapeHtml(err.message)}</p>`);
      }
    });
  },

  escapeHtml(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  }
};
