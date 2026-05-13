/**
 * NeoMail API Client
 */
const API = {
  async request(url, options = {}) {
    const opts = { credentials: 'same-origin', ...options };
    opts.headers = { ...(options.headers || {}) };

    if (opts.body && !(opts.body instanceof FormData) && typeof opts.body !== 'string') {
      opts.body = JSON.stringify(opts.body);
      opts.headers['Content-Type'] = opts.headers['Content-Type'] || 'application/json';
    } else if (opts.body && typeof opts.body === 'string' && !opts.headers['Content-Type']) {
      opts.headers['Content-Type'] = 'application/json';
    }

    const res = await fetch(url, opts);
    const contentType = res.headers.get('content-type') || '';
    let data = null;
    if (contentType.includes('application/json')) {
      try { data = await res.json(); } catch (e) { data = null; }
    } else {
      data = await res.text();
    }

    if (!res.ok) {
      const err = new Error((data && data.error) || `Request failed (${res.status})`);
      err.status = res.status;
      err.details = data && data.details;
      throw err;
    }
    return data;
  },

  // Auth
  getMe() { return this.request('/auth/me'); },
  getProviders() { return this.request('/auth/providers'); },
  logout() { return this.request('/auth/logout', { method: 'POST' }); },
  setup(data) {
    return this.request('/auth/setup', {
      method: 'POST',
      body: data,
      headers: { 'X-Setup-Key': data.setup_key }
    });
  },

  // Admin
  getOIDCProviders() { return this.request('/api/admin/oidc-providers'); },
  createOIDCProvider(data) { return this.request('/api/admin/oidc-providers', { method: 'POST', body: data }); },
  updateOIDCProvider(id, data) { return this.request(`/api/admin/oidc-providers/${id}`, { method: 'PUT', body: data }); },
  deleteOIDCProvider(id) { return this.request(`/api/admin/oidc-providers/${id}`, { method: 'DELETE' }); },
  getUsers() { return this.request('/api/admin/users'); },
  updateUserRole(id, role) { return this.request(`/api/admin/users/${id}/role`, { method: 'PUT', body: { role } }); },
  deleteUser(id) { return this.request(`/api/admin/users/${id}`, { method: 'DELETE' }); },

  // Accounts
  getAccounts() { return this.request('/api/accounts'); },
  createAccount(data) { return this.request('/api/accounts', { method: 'POST', body: data }); },
  updateAccount(id, data) { return this.request(`/api/accounts/${id}`, { method: 'PUT', body: data }); },
  deleteAccount(id) { return this.request(`/api/accounts/${id}`, { method: 'DELETE' }); },
  testAccount(id) { return this.request(`/api/accounts/${id}/test`, { method: 'POST' }); },
  testConnection(data) { return this.request('/api/accounts/test-connection', { method: 'POST', body: data }); },
  discoverAccount(email) { return this.request(`/api/accounts/discover?email=${encodeURIComponent(email)}`); },

  // Mail
  getFolders(accountId) { return this.request(`/api/mail/${accountId}/folders`); },
  getMessages(accountId, folder, page, search) {
    const params = new URLSearchParams({ folder, page: page || 1 });
    if (search) params.set('search', search);
    return this.request(`/api/mail/${accountId}/messages?${params}`);
  },
  getMessage(accountId, uid, folder) {
    return this.request(`/api/mail/${accountId}/message/${uid}?folder=${encodeURIComponent(folder)}`);
  },
  attachmentUrl(accountId, uid, folder, index) {
    return `/api/mail/${accountId}/message/${uid}/attachment/${index}?folder=${encodeURIComponent(folder)}`;
  },
  attachmentInlineUrl(accountId, uid, folder, index) {
    return `/api/mail/${accountId}/message/${uid}/attachment/${index}?folder=${encodeURIComponent(folder)}&inline=1`;
  },
  sendMail(accountId, formData) {
    return this.request(`/api/mail/${accountId}/send`, { method: 'POST', body: formData });
  },
  setFlags(accountId, uid, folder, flags, action) {
    return this.request(`/api/mail/${accountId}/message/${uid}/flags?folder=${encodeURIComponent(folder)}`, {
      method: 'PUT', body: { flags, action }
    });
  },
  moveMessage(accountId, uid, folder, target) {
    return this.request(`/api/mail/${accountId}/message/${uid}/move?folder=${encodeURIComponent(folder)}`, {
      method: 'PUT', body: { target }
    });
  },
  deleteMessage(accountId, uid, folder) {
    return this.request(`/api/mail/${accountId}/message/${uid}?folder=${encodeURIComponent(folder)}`, {
      method: 'DELETE'
    });
  },
  createFolder(accountId, path) {
    return this.request(`/api/mail/${accountId}/folders`, { method: 'POST', body: { path } });
  },

  // Labels
  getLabels() { return this.request('/api/labels'); },
  createLabel(data) { return this.request('/api/labels', { method: 'POST', body: data }); },
  updateLabel(id, data) { return this.request(`/api/labels/${id}`, { method: 'PUT', body: data }); },
  deleteLabel(id) { return this.request(`/api/labels/${id}`, { method: 'DELETE' }); },

  // Bulk / spam / drafts
  bulkAction(accountId, payload) {
    return this.request(`/api/mail/${accountId}/bulk`, { method: 'POST', body: payload });
  },
  saveDraft(accountId, formData) {
    return this.request(`/api/mail/${accountId}/draft`, { method: 'POST', body: formData });
  },
  getUnifiedInbox() {
    return this.request('/api/mail/unified/inbox');
  },

  // Account signature
  updateSignature(accountId, signature, signature_html) {
    return this.request(`/api/accounts/${accountId}/signature`, {
      method: 'PUT', body: { signature, signature_html }
    });
  },

  // Contacts
  getContacts(q) {
    return this.request('/api/contacts' + (q ? `?q=${encodeURIComponent(q)}` : ''));
  },
  createContact(data) { return this.request('/api/contacts', { method: 'POST', body: data }); },
  updateContact(id, data) { return this.request(`/api/contacts/${id}`, { method: 'PUT', body: data }); },
  deleteContact(id) { return this.request(`/api/contacts/${id}`, { method: 'DELETE' }); },
  touchContacts(emails) { return this.request('/api/contacts/touch', { method: 'POST', body: { emails } }); },

  // Filters
  getFilters() { return this.request('/api/filters'); },
  createFilter(data) { return this.request('/api/filters', { method: 'POST', body: data }); },
  updateFilter(id, data) { return this.request(`/api/filters/${id}`, { method: 'PUT', body: data }); },
  deleteFilter(id) { return this.request(`/api/filters/${id}`, { method: 'DELETE' }); },
  runFilters(accountId, folder) {
    return this.request(`/api/filters/run/${accountId}`, { method: 'POST', body: { folder } });
  },

  // Scheduled
  getScheduled() { return this.request('/api/scheduled'); },
  scheduleMail(data) { return this.request('/api/scheduled', { method: 'POST', body: data }); },
  cancelScheduled(id) { return this.request(`/api/scheduled/${id}`, { method: 'DELETE' }); }
};
