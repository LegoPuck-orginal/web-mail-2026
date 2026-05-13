/**
 * Inbox View — Main 3-Panel Email Interface
 */
const InboxView = {
  state: {
    accounts: [], currentAccount: null, folders: [], currentFolder: 'INBOX',
    messages: [], currentMessage: null, page: 1, total: 0, search: '', loading: false,
    lastRefresh: null, messageCountBefore: 0,
    selected: new Set(),
    showRemoteImages: false,
    threaded: localStorage.getItem('neomail_threaded') === '1',
    expandedThreads: new Set()
  },
  _keyboardBound: false,
  _refreshTimer: null,
  _imageBlockCounts: new Map(),

  buildThreads(messages) {
    // Group by normalized subject (Re:/Fwd: stripped). Sort each group by date.
    const norm = (s) => String(s || '').replace(/^\s*((re|aw|antwort|fwd|wg|fw)\s*:\s*)+/i, '').trim().toLowerCase();
    const groups = new Map();
    for (const m of messages) {
      const key = norm(m.envelope?.subject) || `__uid_${m.uid}`;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(m);
    }
    const threads = [];
    for (const [key, msgs] of groups) {
      msgs.sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0));
      const head = msgs[0];
      threads.push({
        key,
        head,
        messages: msgs,
        count: msgs.length,
        unread: msgs.some(m => !m.flags.includes('\\Seen')),
        starred: msgs.some(m => m.flags.includes('\\Flagged'))
      });
    }
    threads.sort((a, b) => new Date(b.head.date || 0) - new Date(a.head.date || 0));
    return threads;
  },

  async render() {
    const app = document.getElementById('app');
    app.innerHTML = `<div class="main-layout">
      <aside class="sidebar" id="sidebar"></aside>
      <section class="message-list-panel" id="message-list-panel"></section>
      <section class="reader-panel" id="reader-panel"></section>
    </div>`;
    await this.loadAccounts();
    this.bindKeyboard();
    this.startAutoRefresh();
  },

  startAutoRefresh() {
    if (this._refreshTimer) clearInterval(this._refreshTimer);
    this._refreshTimer = setInterval(() => {
      if (location.hash !== '#/inbox' && location.hash !== '#/' && location.hash !== '') return;
      if (document.hidden) return;
      this.performAutoRefresh();
    }, 60000);
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && (location.hash === '#/inbox' || location.hash === '#/' || location.hash === '')) {
        this.performAutoRefresh();
      }
    });
  },

  async performAutoRefresh() {
    const newCount = this.state.messages.length;
    await this.loadMessages(true);
    await this.refreshFolderStatuses();
    this.state.lastRefresh = new Date();
    this.renderMessageListToolbar();

    if (this.state.messages.length > newCount) {
      Toast.info(`${this.state.messages.length - newCount} neue Nachricht${this.state.messages.length - newCount > 1 ? 'en' : ''}`);
    }
  },

  async refreshFolderStatuses() {
    if (!this.state.currentAccount) return;
    try {
      this.state.folders = await API.getFolders(this.state.currentAccount.id);
      this.renderSidebar();
    } catch (e) { /* silent */ }
  },

  async loadAccounts() {
    try {
      this.state.accounts = await API.getAccounts();
      if (this.state.accounts.length === 0) {
        this.renderSidebar();
        this.renderEmptyNoAccounts();
        return;
      }
      this.state.currentAccount = this.state.accounts.find(a => a.is_default) || this.state.accounts[0];
      await this.loadFolders();
      this.renderSidebar();
      this.renderMessageListToolbar();
      await this.loadMessages();
      this.renderReader();
    } catch (err) {
      Toast.error('Konten laden fehlgeschlagen: ' + err.message);
    }
  },

  async loadFolders() {
    if (!this.state.currentAccount) return;
    try {
      this.state.folders = await API.getFolders(this.state.currentAccount.id);
    } catch (err) {
      Toast.error('Ordner laden fehlgeschlagen: ' + err.message);
    }
  },

  async loadMessages(silent = false) {
    if (!this.state.currentAccount) return;
    if (!silent) {
      this.state.loading = true;
      this.renderMessageList(true);
    }
    try {
      const result = await API.getMessages(
        this.state.currentAccount.id,
        this.state.currentFolder,
        this.state.page,
        this.state.search
      );
      this.state.messages = result.messages || [];
      this.state.total = result.total || 0;
    } catch (err) {
      if (!silent) Toast.error('Nachrichten laden fehlgeschlagen: ' + err.message);
      this.state.messages = [];
    }
    this.state.loading = false;
    this.renderMessageList();
  },

  sortFolders(folders) {
    const order = { 'inbox': 0, 'sent': 1, 'drafts': 2, 'archive': 3, 'junk': 4, 'trash': 5 };
    const rank = (f) => {
      if (f.path === 'INBOX' || f.path.toUpperCase() === 'INBOX') return 0;
      if (f.specialUse) {
        const su = f.specialUse.toLowerCase().replace('\\', '');
        return order[su] !== undefined ? order[su] : 50;
      }
      return 100;
    };
    return [...folders].sort((a, b) => {
      const ra = rank(a), rb = rank(b);
      if (ra !== rb) return ra - rb;
      return a.name.localeCompare(b.name);
    });
  },

  getFolderIcon(f) {
    const make = (name) => Icon(name, { size: 16 });
    if (f.path === 'INBOX' || f.path.toUpperCase() === 'INBOX') return make('inbox');
    if (f.specialUse) {
      const su = f.specialUse.toLowerCase();
      if (su.includes('sent')) return make('sent');
      if (su.includes('drafts')) return make('drafts');
      if (su.includes('trash')) return make('trash');
      if (su.includes('junk')) return make('spam');
      if (su.includes('archive')) return make('archive');
    }
    const n = f.name.toLowerCase();
    if (n.includes('sent') || n.includes('gesendet')) return make('sent');
    if (n.includes('draft') || n.includes('entwurf')) return make('drafts');
    if (n.includes('trash') || n.includes('papierkorb')) return make('trash');
    if (n.includes('junk') || n.includes('spam')) return make('spam');
    if (n.includes('archiv')) return make('archive');
    return make('folder');
  },

  renderSidebar() {
    const el = document.getElementById('sidebar');
    if (!el) return;

    const sortedFolders = this.sortFolders(this.state.folders);

    el.innerHTML = `
      <div class="sidebar-header">
        <div class="sidebar-logo">
          ${Icon.logo({ size: 32 })}
          <div class="sidebar-logo-text"><span>Neo</span>Mail</div>
        </div>
      </div>
      <button class="compose-btn" id="compose-btn" title="Neue E-Mail verfassen (c)">
        ${Icon('compose', { size: 16 })} <span>Verfassen</span>
      </button>
      ${this.state.accounts.length > 1 ? `
        <div class="account-selector">
          <select class="account-select" id="account-select">
            ${this.state.accounts.map(a => `<option value="${a.id}" ${a.id === this.state.currentAccount?.id ? 'selected' : ''}>${this.esc(a.name)} (${this.esc(a.email)})</option>`).join('')}
          </select>
        </div>
      ` : ''}
      <nav class="folder-nav" id="folder-nav">
        <div class="folder-section-title">Ordner</div>
        ${sortedFolders.map(f => `
          <div class="folder-item ${f.path === this.state.currentFolder ? 'active' : ''}" data-folder="${this.esc(f.path)}" title="${this.esc(f.path)}">
            <span class="folder-item-icon">${this.getFolderIcon(f)}</span>
            <span class="folder-item-name truncate">${this.esc(f.name)}</span>
            ${f.unseen > 0 ? `<span class="folder-item-badge">${f.unseen}</span>` : ''}
          </div>
        `).join('')}
      </nav>
      <div class="sidebar-footer">
        <button class="sidebar-footer-btn" id="nav-dashboard">${Icon('info', { size: 16 })} <span>Übersicht</span></button>
        <button class="sidebar-footer-btn" id="nav-unified">${Icon('inboxMulti', { size: 16 })} <span>Vereinte Inbox</span></button>
        <button class="sidebar-footer-btn" id="nav-contacts">${Icon('users', { size: 16 })} <span>Kontakte</span></button>
        <button class="sidebar-footer-btn" id="nav-filters">${Icon('filter', { size: 16 })} <span>Filter</span></button>
        <button class="sidebar-footer-btn" id="nav-scheduled">${Icon('clock', { size: 16 })} <span>Geplant</span></button>
        <button class="sidebar-footer-btn" id="nav-accounts">${Icon('mail', { size: 16 })} <span>E-Mail Konten</span></button>
        <button class="sidebar-footer-btn" id="nav-pgp">${Icon('shield', { size: 16 })} <span>PGP</span></button>
        ${window.NeoMail?.user?.role === 'admin' ? `<button class="sidebar-footer-btn" id="nav-admin">${Icon('settings', { size: 16 })} <span>Admin Panel</span></button>` : ''}
        <button class="sidebar-footer-btn" id="nav-logout">${Icon('logout', { size: 16 })} <span>Abmelden</span></button>
      </div>
    `;

    el.querySelector('#compose-btn')?.addEventListener('click', () => ComposeView.show(this.state.currentAccount));
    el.querySelector('#account-select')?.addEventListener('change', (e) => {
      this.state.currentAccount = this.state.accounts.find(a => a.id == e.target.value);
      this.state.currentFolder = 'INBOX';
      this.state.currentMessage = null;
      this.state.page = 1;
      this.loadFolders().then(() => {
        this.renderSidebar();
        this.loadMessages();
        this.renderReader();
      });
    });
    el.querySelectorAll('.folder-item').forEach(item => {
      item.addEventListener('click', () => {
        this.state.currentFolder = item.dataset.folder;
        this.state.page = 1;
        this.state.currentMessage = null;
        this.state.search = '';
        this.state.selected.clear();
        this.renderSidebar();
        this.renderMessageListToolbar();
        this.loadMessages();
        this.renderReader();
      });
    });
    el.querySelector('#nav-dashboard')?.addEventListener('click', () => { location.hash = '#/dashboard'; });
    el.querySelector('#nav-unified')?.addEventListener('click', () => { location.hash = '#/unified'; });
    el.querySelector('#nav-contacts')?.addEventListener('click', () => { location.hash = '#/contacts'; });
    el.querySelector('#nav-filters')?.addEventListener('click', () => { location.hash = '#/filters'; });
    el.querySelector('#nav-scheduled')?.addEventListener('click', () => { location.hash = '#/scheduled'; });
    el.querySelector('#nav-accounts')?.addEventListener('click', () => { location.hash = '#/accounts'; });
    el.querySelector('#nav-admin')?.addEventListener('click', () => { location.hash = '#/admin'; });
    el.querySelector('#nav-pgp')?.addEventListener('click', () => { if (typeof PGP !== 'undefined') PGP.showManager(); });
    el.querySelector('#nav-logout')?.addEventListener('click', async () => {
      try { await API.logout(); } catch (e) { /* ignore */ }
      window.NeoMail.authenticated = false;
      window.NeoMail.user = null;
      location.hash = '#/login';
      location.reload();
    });
  },

  renderMessageListToolbar() {
    const panel = document.getElementById('message-list-panel');
    if (!panel) return;
    let toolbar = panel.querySelector('.message-list-toolbar');
    if (!toolbar) {
      toolbar = document.createElement('div');
      toolbar.className = 'message-list-toolbar';
      panel.prepend(toolbar);
    }
    const refreshTime = this.state.lastRefresh
      ? `vor ${this.getTimeAgo(this.state.lastRefresh)}`
      : 'nie';
    const selectionCount = this.state.selected.size;

    if (selectionCount > 0) {
      toolbar.innerHTML = `
        <div class="bulk-toolbar">
          <button class="btn-icon" id="bulk-clear" title="Auswahl aufheben">${Icon('close', { size: 16 })}</button>
          <span class="bulk-count">${selectionCount} ausgewählt</span>
          <div style="flex:1"></div>
          <button class="btn-icon" id="bulk-read" title="Als gelesen markieren">${Icon('markRead', { size: 18 })}</button>
          <button class="btn-icon" id="bulk-unread" title="Als ungelesen markieren">${Icon('markUnread', { size: 18 })}</button>
          <button class="btn-icon" id="bulk-star" title="Mit Stern markieren">${Icon('star', { size: 18 })}</button>
          <button class="btn-icon" id="bulk-archive" title="Archivieren">${Icon('archive', { size: 18 })}</button>
          <button class="btn-icon" id="bulk-spam" title="Als Spam markieren">${Icon('spam', { size: 18 })}</button>
          <button class="btn-icon btn-icon-danger" id="bulk-delete" title="Löschen">${Icon('trash', { size: 18 })}</button>
        </div>
      `;
      toolbar.querySelector('#bulk-clear').addEventListener('click', () => { this.state.selected.clear(); this.renderMessageList(); this.renderMessageListToolbar(); });
      toolbar.querySelector('#bulk-read').addEventListener('click', () => this.bulkAction('flag', null, ['\\Seen']));
      toolbar.querySelector('#bulk-unread').addEventListener('click', () => this.bulkAction('unflag', null, ['\\Seen']));
      toolbar.querySelector('#bulk-star').addEventListener('click', () => this.bulkAction('flag', null, ['\\Flagged']));
      toolbar.querySelector('#bulk-archive').addEventListener('click', () => this.bulkAction('move', this.findFolderByUse('Archive') || 'Archive'));
      toolbar.querySelector('#bulk-spam').addEventListener('click', () => this.bulkAction('spam'));
      toolbar.querySelector('#bulk-delete').addEventListener('click', () => this.bulkAction('delete'));
      return;
    }

    toolbar.innerHTML = `
      <div class="search-box">
        <span class="search-icon">${Icon('search', { size: 16 })}</span>
        <input type="text" id="search-input" placeholder="Suchen..." value="${this.esc(this.state.search)}">
      </div>
      <div style="display:flex;align-items:center;gap:var(--space-2)">
        <span style="font-size:var(--text-xs);color:var(--text-tertiary)" title="Letzte Aktualisierung">${refreshTime}</span>
        <button class="btn-icon ${this.state.threaded ? 'active' : ''}" id="threaded-btn" title="Konversationsansicht">${Icon('inboxMulti', { size: 18 })}</button>
        <button class="btn-icon" id="refresh-btn" title="Aktualisieren">${Icon('refresh', { size: 18 })}</button>
      </div>
    `;
    toolbar.querySelector('#search-input').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        this.state.search = e.target.value;
        this.state.page = 1;
        this.loadMessages();
      }
    });
    toolbar.querySelector('#refresh-btn').addEventListener('click', () => {
      this.performAutoRefresh();
    });
    toolbar.querySelector('#threaded-btn').addEventListener('click', () => {
      this.state.threaded = !this.state.threaded;
      localStorage.setItem('neomail_threaded', this.state.threaded ? '1' : '0');
      this.state.expandedThreads.clear();
      this.renderMessageListToolbar();
      this.renderMessageList();
    });
  },

  async bulkAction(action, target = null, flags = null) {
    const uids = Array.from(this.state.selected);
    if (uids.length === 0) return;

    try {
      await API.bulkAction(this.state.currentAccount.id, {
        uids, folder: this.state.currentFolder, action, target, flags
      });
      Toast.success(`${uids.length} Nachricht${uids.length > 1 ? 'en' : ''} verarbeitet`);

      if (action === 'delete' || action === 'move' || action === 'spam') {
        this.state.messages = this.state.messages.filter(m => !this.state.selected.has(m.uid));
        if (this.state.currentMessage && this.state.selected.has(this.state.currentMessage.uid)) {
          this.state.currentMessage = null;
          this.renderReader();
        }
      } else if (action === 'flag' && flags?.includes('\\Seen')) {
        this.state.messages.forEach(m => {
          if (this.state.selected.has(m.uid) && !m.flags.includes('\\Seen')) m.flags.push('\\Seen');
        });
      } else if (action === 'unflag' && flags?.includes('\\Seen')) {
        this.state.messages.forEach(m => {
          if (this.state.selected.has(m.uid)) m.flags = m.flags.filter(f => f !== '\\Seen');
        });
      } else if (action === 'flag' && flags?.includes('\\Flagged')) {
        this.state.messages.forEach(m => {
          if (this.state.selected.has(m.uid) && !m.flags.includes('\\Flagged')) m.flags.push('\\Flagged');
        });
      }

      this.state.selected.clear();
      this.renderMessageList();
      this.renderMessageListToolbar();
      this.refreshFolderStatuses();
    } catch (err) {
      Toast.error('Massen-Aktion fehlgeschlagen: ' + err.message);
    }
  },

  toggleSelect(uid, mode = 'toggle') {
    if (mode === 'clear') { this.state.selected.clear(); }
    else if (this.state.selected.has(uid)) this.state.selected.delete(uid);
    else this.state.selected.add(uid);
    this.renderMessageList();
    this.renderMessageListToolbar();
  },

  renderMessageList(loading = false) {
    const panel = document.getElementById('message-list-panel');
    if (!panel) return;
    let list = panel.querySelector('.message-list');
    if (!list) { list = document.createElement('div'); list.className = 'message-list'; panel.appendChild(list); }

    if (loading) {
      list.innerHTML = Array(8).fill(0).map(() => `
        <div class="message-item" style="pointer-events:none">
          <div class="message-item-header">
            <div class="skeleton" style="width:120px;height:14px"></div>
            <div class="skeleton" style="width:60px;height:12px"></div>
          </div>
          <div class="skeleton" style="width:80%;height:14px;margin-top:4px"></div>
          <div class="skeleton" style="width:60%;height:12px;margin-top:4px"></div>
        </div>
      `).join('');
      return;
    }

    if (this.state.messages.length === 0) {
      list.innerHTML = `<div class="empty-state"><div class="empty-state-icon">${Icon('inbox', { size: 48 })}</div>
        <div class="empty-state-title">Keine Nachrichten</div>
        <div class="empty-state-text">${this.state.search ? 'Keine Ergebnisse für diese Suche.' : 'Dieser Ordner ist leer.'}</div></div>`;
      return;
    }

    if (this.state.threaded) {
      this.renderThreadedList(list);
      return;
    }

    list.innerHTML = this.state.messages.map(m => {
      const from = m.envelope?.from?.[0];
      const senderName = from?.name || from?.address || 'Unbekannt';
      const isUnread = !m.flags.includes('\\Seen');
      const isStarred = m.flags.includes('\\Flagged');
      const isActive = this.state.currentMessage?.uid === m.uid;
      const isSelected = this.state.selected.has(m.uid);
      const date = this.formatDate(m.date || m.envelope?.date);

      return `<div class="message-item ${isUnread ? 'unread' : ''} ${isActive ? 'active' : ''} ${isSelected ? 'selected' : ''}" data-uid="${m.uid}">
        <label class="message-item-checkbox" title="Auswählen" onclick="event.stopPropagation()">
          <input type="checkbox" data-select-uid="${m.uid}" ${isSelected ? 'checked' : ''}>
          <span></span>
        </label>
        <div class="message-item-content">
          <div class="message-item-header">
            <span class="message-item-sender truncate">${isUnread ? '<span class="unread-dot" style="display:inline-block;margin-right:6px"></span>' : ''}${this.esc(senderName)}</span>
            <span class="message-item-date">${date}</span>
          </div>
          <div class="message-item-subject truncate">${this.esc(m.envelope?.subject || '(Kein Betreff)')}</div>
          <div class="message-item-flags">
            <span class="message-item-star ${isStarred ? 'starred' : ''}" data-uid="${m.uid}" data-action="star" title="Stern umschalten">${Icon('star', { size: 14, filled: isStarred })}</span>
            ${m.hasAttachments ? `<span class="message-item-attachment" title="Anhang">${Icon('attachment', { size: 14 })}</span>` : ''}
          </div>
        </div>
      </div>`;
    }).join('');

    list.querySelectorAll('.message-item').forEach(item => {
      item.addEventListener('click', (e) => {
        if (e.target.closest('.message-item-star')) return;
        if (e.target.closest('.message-item-checkbox')) return;
        const uid = parseInt(item.dataset.uid);
        this.openMessage(uid);
      });
      item.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        const uid = parseInt(item.dataset.uid);
        const msg = this.state.messages.find(m => m.uid === uid);
        const isUnread = !msg.flags.includes('\\Seen');
        ContextMenu.show(e.clientX, e.clientY, [
          { icon: Icon(isUnread ? 'markRead' : 'markUnread', { size: 14 }), label: isUnread ? 'Als gelesen markieren' : 'Als ungelesen markieren', action: () => this.toggleRead(uid, isUnread) },
          { icon: Icon('star', { size: 14 }), label: 'Stern umschalten', action: () => this.toggleStar(uid) },
          { divider: true },
          { icon: Icon('archive', { size: 14 }), label: 'Archivieren', action: () => this.moveMsg(uid, this.findFolderByUse('Archive') || 'Archive') },
          { icon: Icon('spam', { size: 14 }), label: 'Als Spam markieren', action: () => this.markAsSpam(uid) },
          { icon: Icon('trash', { size: 14 }), label: 'Löschen', action: () => this.deleteMsg(uid) }
        ]);
      });
    });
    list.querySelectorAll('.message-item-star').forEach(star => {
      star.addEventListener('click', (e) => {
        e.stopPropagation();
        this.toggleStar(parseInt(star.dataset.uid));
      });
    });
    list.querySelectorAll('input[data-select-uid]').forEach((cb) => {
      cb.addEventListener('change', (e) => {
        const uid = parseInt(cb.dataset.selectUid);
        if (cb.checked) this.state.selected.add(uid);
        else this.state.selected.delete(uid);
        this.renderMessageListToolbar();
        const item = cb.closest('.message-item');
        if (item) item.classList.toggle('selected', cb.checked);
      });
    });
  },

  async markAsSpam(uid) {
    try {
      await API.bulkAction(this.state.currentAccount.id, {
        uids: [uid], folder: this.state.currentFolder, action: 'spam'
      });
      this.state.messages = this.state.messages.filter(m => m.uid !== uid);
      if (this.state.currentMessage?.uid === uid) this.state.currentMessage = null;
      this.renderMessageList();
      this.renderReader();
      this.refreshFolderStatuses();
      Toast.success('Als Spam markiert');
    } catch (err) {
      Toast.error('Spam-Markierung fehlgeschlagen: ' + err.message);
    }
  },

  renderThreadedList(list) {
    const threads = this.buildThreads(this.state.messages);
    list.innerHTML = threads.map(t => {
      const m = t.head;
      const from = m.envelope?.from?.[0];
      const senderName = from?.name || from?.address || 'Unbekannt';
      const date = this.formatDate(m.date || m.envelope?.date);
      const expanded = this.state.expandedThreads.has(t.key);
      const childrenHtml = expanded && t.count > 1 ? t.messages.slice(1).map(child => {
        const cFrom = child.envelope?.from?.[0];
        const cName = cFrom?.name || cFrom?.address || 'Unbekannt';
        const cDate = this.formatDate(child.date || child.envelope?.date);
        const cUnread = !child.flags.includes('\\Seen');
        const cActive = this.state.currentMessage?.uid === child.uid;
        return `
          <div class="message-item thread-child ${cUnread ? 'unread' : ''} ${cActive ? 'active' : ''}" data-uid="${child.uid}">
            <div class="message-item-content">
              <div class="message-item-header">
                <span class="message-item-sender truncate">↳ ${this.esc(cName)}</span>
                <span class="message-item-date">${cDate}</span>
              </div>
            </div>
          </div>
        `;
      }).join('') : '';

      return `
        <div class="thread-block ${expanded ? 'expanded' : ''}" data-key="${this.esc(t.key)}">
          <div class="message-item ${t.unread ? 'unread' : ''} ${this.state.currentMessage?.uid === m.uid ? 'active' : ''} thread-head" data-uid="${m.uid}">
            <div class="message-item-content">
              <div class="message-item-header">
                <span class="message-item-sender truncate">
                  ${t.unread ? '<span class="unread-dot" style="display:inline-block;margin-right:6px"></span>' : ''}
                  ${this.esc(senderName)}${t.count > 1 ? ` <span class="thread-count">+${t.count - 1}</span>` : ''}
                </span>
                <span class="message-item-date">${date}</span>
              </div>
              <div class="message-item-subject truncate">${this.esc(m.envelope?.subject || '(Kein Betreff)')}</div>
              <div class="message-item-flags">
                <span class="message-item-star ${t.starred ? 'starred' : ''}" data-uid="${m.uid}">${Icon('star', { size: 14, filled: t.starred })}</span>
                ${t.messages.some(x => x.hasAttachments) ? `<span class="message-item-attachment">${Icon('attachment', { size: 14 })}</span>` : ''}
                ${t.count > 1 ? `<button class="btn-icon thread-toggle" data-thread="${this.esc(t.key)}" title="Konversation anzeigen">${Icon(expanded ? 'back' : 'forward', { size: 12 })}</button>` : ''}
              </div>
            </div>
          </div>
          ${childrenHtml}
        </div>
      `;
    }).join('');

    list.querySelectorAll('.thread-head, .thread-child').forEach((item) => {
      item.addEventListener('click', (e) => {
        if (e.target.closest('.thread-toggle')) return;
        if (e.target.closest('.message-item-star')) return;
        this.openMessage(parseInt(item.dataset.uid));
      });
    });
    list.querySelectorAll('.thread-toggle').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const key = btn.dataset.thread;
        if (this.state.expandedThreads.has(key)) this.state.expandedThreads.delete(key);
        else this.state.expandedThreads.add(key);
        this.renderMessageList();
      });
    });
    list.querySelectorAll('.message-item-star').forEach((star) => {
      star.addEventListener('click', (e) => {
        e.stopPropagation();
        this.toggleStar(parseInt(star.dataset.uid));
      });
    });
  },

  findFolderByUse(use) {
    const f = this.state.folders.find(f => f.specialUse && f.specialUse.toLowerCase().includes(use.toLowerCase()));
    return f ? f.path : null;
  },

  async openMessage(uid) {
    if (!this.state.currentAccount) return;
    try {
      const msg = await API.getMessage(this.state.currentAccount.id, uid, this.state.currentFolder);
      this.state.currentMessage = { ...msg, uid };
      this.state.showRemoteImages = false;
      const localMsg = this.state.messages.find(m => m.uid === uid);
      if (localMsg && !localMsg.flags.includes('\\Seen')) localMsg.flags.push('\\Seen');
      this.renderMessageList();
      this.renderReader();
    } catch (err) {
      Toast.error('Nachricht laden fehlgeschlagen: ' + err.message);
    }
  },

  renderReader() {
    const el = document.getElementById('reader-panel');
    if (!el) return;
    const msg = this.state.currentMessage;

    if (!msg) {
      el.innerHTML = `<div class="reader-empty"><div class="reader-empty-icon">${Icon('mailEmpty', { size: 64 })}</div>
        <p>Wähle eine Nachricht aus</p></div>`;
      return;
    }

    const from = msg.from?.[0] || {};
    const avatar = ((from.name || from.address || '?')[0] || '?').toUpperCase();

    el.innerHTML = `
      <div class="reader-toolbar">
        <button class="btn-icon" id="reader-reply" title="Antworten (r)">${Icon('reply', { size: 18 })}</button>
        <button class="btn-icon" id="reader-reply-all" title="Allen antworten (a)">${Icon('replyAll', { size: 18 })}</button>
        <button class="btn-icon" id="reader-forward" title="Weiterleiten (f)">${Icon('forward', { size: 18 })}</button>
        <div style="flex:1"></div>
        <button class="btn-icon" id="reader-mark-unread" title="Als ungelesen (u)">${Icon('markUnread', { size: 18 })}</button>
        <button class="btn-icon" id="reader-archive" title="Archivieren (e)">${Icon('archive', { size: 18 })}</button>
        <button class="btn-icon" id="reader-spam" title="Als Spam markieren (!)">${Icon('spam', { size: 18 })}</button>
        <button class="btn-icon btn-icon-danger" id="reader-delete" title="Löschen (Entf)">${Icon('trash', { size: 18 })}</button>
      </div>
      <div class="reader-content animate-fade-in">
        <h2 class="reader-subject">${this.esc(msg.subject)}</h2>
        <div class="reader-meta">
          <div class="reader-meta-row">
            <div class="reader-avatar">${this.esc(avatar)}</div>
            <div>
              <div style="font-weight:600">${this.esc(from.name || from.address || 'Unbekannt')}</div>
              <div style="font-size:var(--text-xs);color:var(--text-tertiary)">${this.esc(from.address || '')}</div>
            </div>
            <div style="flex:1"></div>
            <div style="font-size:var(--text-xs);color:var(--text-tertiary)">${this.esc(this.formatDate(msg.date, true))}</div>
          </div>
          <div class="reader-meta-row">
            <span class="reader-meta-label">An:</span>
            <span class="reader-meta-value">${(msg.to || []).map(t => this.esc(t.name || t.address)).join(', ')}</span>
          </div>
          ${msg.cc?.length ? `<div class="reader-meta-row"><span class="reader-meta-label">CC:</span>
            <span class="reader-meta-value">${msg.cc.map(t => this.esc(t.name || t.address)).join(', ')}</span></div>` : ''}
        </div>
        <div class="reader-body" id="reader-body"></div>
        ${msg.attachments?.length ? `
          <div class="reader-attachments">
            <h4>${Icon('attachment', { size: 14 })} ${msg.attachments.length} Anhang${msg.attachments.length > 1 ? 'e' : ''}</h4>
            <div class="attachment-grid">
              ${msg.attachments.map((att) => this.renderAttachment(msg, att)).join('')}
            </div>
          </div>
        ` : ''}
      </div>
    `;

    const bodyEl = document.getElementById('reader-body');
    if (msg.html) {
      this.renderHtmlBody(bodyEl, msg.html);
    } else {
      bodyEl.innerHTML = `<pre style="white-space:pre-wrap;font-family:var(--font-sans);margin:0">${this.esc(msg.text || '')}</pre>`;
    }

    el.querySelector('#reader-reply')?.addEventListener('click', () => ComposeView.show(this.state.currentAccount, { replyTo: msg }));
    el.querySelector('#reader-reply-all')?.addEventListener('click', () => ComposeView.show(this.state.currentAccount, { replyAll: msg }));
    el.querySelector('#reader-forward')?.addEventListener('click', () => ComposeView.show(this.state.currentAccount, { forward: msg }));
    el.querySelector('#reader-mark-unread')?.addEventListener('click', () => this.toggleRead(msg.uid, false));
    el.querySelector('#reader-archive')?.addEventListener('click', () => {
      const archive = this.findFolderByUse('Archive') || 'Archive';
      this.moveMsg(msg.uid, archive);
    });
    el.querySelector('#reader-spam')?.addEventListener('click', () => this.markAsSpam(msg.uid));
    el.querySelector('#reader-delete')?.addEventListener('click', () => this.deleteMsg(msg.uid));

    el.querySelectorAll('.attachment-preview').forEach((card) => {
      card.addEventListener('click', (e) => {
        if (e.target.closest('.attachment-preview-dl')) return;
        const url = card.dataset.attUrl;
        const name = card.dataset.attName;
        const type = card.dataset.attType;
        if (type === 'pdf') this.openPdfPreview(url, name);
        else if (type === 'image') this.openImagePreview(url, name);
      });
    });
  },

  renderHtmlBody(bodyEl, html) {
    const blockImages = !this.state.showRemoteImages;
    const safeHtml = this.sanitizeHtml(html, { blockRemoteImages: blockImages });
    const blockedCount = this._lastBlockedImageCount || 0;

    if (blockImages && blockedCount > 0) {
      const banner = document.createElement('div');
      banner.className = 'tracking-banner';
      banner.innerHTML = `
        ${Icon('shield', { size: 16 })}
        <span><strong>${blockedCount}</strong> externe${blockedCount > 1 ? '' : 's'} Bild${blockedCount > 1 ? 'er' : ''} blockiert (Tracking-Schutz)</span>
        <button class="btn btn-sm" id="load-images-btn">${Icon('eye', { size: 12 })} Bilder laden</button>
      `;
      bodyEl.appendChild(banner);
      banner.querySelector('#load-images-btn').addEventListener('click', () => {
        this.state.showRemoteImages = true;
        this.renderReader();
      });
    }

    const docHtml = `<!DOCTYPE html><html><head><meta charset="utf-8"><base target="_blank"><style>
        body{color:#e8e8f0;background:transparent;font-family:Inter,sans-serif;font-size:14px;line-height:1.7;margin:0;padding:0;word-wrap:break-word}
        a{color:#ff8c38}
        img{max-width:100%;height:auto}
        .blocked{display:inline-block;background:#1a1a22;border:1px dashed #555;padding:4px 10px;border-radius:6px;color:#9090a8;font-size:11px;font-style:italic;line-height:1.4}
        blockquote{border-left:3px solid #333;margin:8px 0;padding-left:12px;color:#9090a8}
        pre{white-space:pre-wrap;word-wrap:break-word}
        table{max-width:100%}
        *{max-width:100%}
      </style></head><body>${safeHtml}</body></html>`;

    const iframe = document.createElement('iframe');
    iframe.sandbox = 'allow-same-origin';
    iframe.style.cssText = 'width:100%;border:none;min-height:300px;background:transparent';
    iframe.srcdoc = docHtml;
    bodyEl.appendChild(iframe);

    const onReady = () => {
      const doc = iframe.contentDocument;
      if (!doc || !doc.body) return;
      const resize = () => {
        iframe.style.height = Math.max(300, doc.body.scrollHeight + 20) + 'px';
      };
      resize();
      doc.querySelectorAll('img').forEach((img) => {
        if (!img.complete) img.addEventListener('load', resize);
      });
      doc.querySelectorAll('a').forEach((a) => {
        a.setAttribute('target', '_blank');
        a.setAttribute('rel', 'noopener noreferrer');
      });
    };
    iframe.addEventListener('load', onReady);
    // Fallback: if load already happened or the browser skipped it for the
    // srcdoc iframe, run readiness logic after the next paint.
    setTimeout(() => { try { onReady(); } catch (e) { /* ignore */ } }, 50);
  },

  // Strip script tags, event handlers, and dangerous URLs as a defense-in-depth
  // measure on top of iframe sandboxing.
  sanitizeHtml(html, opts = {}) {
    const blockRemoteImages = !!opts.blockRemoteImages;
    let blocked = 0;

    let result = String(html)
      .replace(/<script[\s\S]*?<\/script>/gi, '')
      .replace(/<iframe[\s\S]*?<\/iframe>/gi, '')
      .replace(/<object[\s\S]*?<\/object>/gi, '')
      .replace(/<embed[\s\S]*?>/gi, '')
      .replace(/<base[\s\S]*?>/gi, '')
      .replace(/<meta[\s\S]*?>/gi, '')
      .replace(/<link[^>]*>/gi, '')
      .replace(/\son[a-z]+\s*=\s*"[^"]*"/gi, '')
      .replace(/\son[a-z]+\s*=\s*'[^']*'/gi, '')
      .replace(/\son[a-z]+\s*=\s*[^\s>]+/gi, '')
      .replace(/javascript:/gi, 'javascript-blocked:')
      .replace(/data:text\/html/gi, 'data-blocked:');

    // Sanitize img tags: allow only src, alt, width, height attributes.
    // When blockRemoteImages is enabled, replace remote (http/https) images
    // with a placeholder so tracking pixels cannot beacon.
    result = result.replace(/<img[^>]*>/gi, (match) => {
      const srcMatch = match.match(/src\s*=\s*["']([^"']+)["']/i);
      const altMatch = match.match(/alt\s*=\s*["']([^"']+)["']/i);
      const widthMatch = match.match(/width\s*=\s*["']?([^"'\s>]+)["']?/i);
      const heightMatch = match.match(/height\s*=\s*["']?([^"'\s>]+)["']?/i);

      if (!srcMatch) return '';
      const src = srcMatch[1];
      const lower = src.toLowerCase();
      if (lower.startsWith('data:')) return '';

      const isRemote = lower.startsWith('http://') || lower.startsWith('https://') || lower.startsWith('//');
      if (blockRemoteImages && isRemote) {
        blocked++;
        const alt = altMatch ? altMatch[1] : '(externes Bild)';
        return `<span class="blocked" title="Externes Bild blockiert: ${alt}">${Icon('eyeOff', { size: 12 })} ${alt}</span>`;
      }

      let img = `<img src="${src}"`;
      if (altMatch) img += ` alt="${altMatch[1]}"`;
      if (widthMatch) img += ` width="${widthMatch[1]}"`;
      if (heightMatch) img += ` height="${heightMatch[1]}"`;
      img += ` style="max-width:100%;height:auto">`;
      return img;
    });

    this._lastBlockedImageCount = blocked;
    return result;
  },

  async toggleStar(uid) {
    const msg = this.state.messages.find(m => m.uid === uid);
    if (!msg) return;
    const starred = msg.flags.includes('\\Flagged');
    try {
      await API.setFlags(this.state.currentAccount.id, uid, this.state.currentFolder, ['\\Flagged'], starred ? 'remove' : 'add');
      if (starred) msg.flags = msg.flags.filter(f => f !== '\\Flagged');
      else msg.flags.push('\\Flagged');
      this.renderMessageList();
    } catch (err) { Toast.error(err.message); }
  },

  async toggleRead(uid, read) {
    try {
      await API.setFlags(this.state.currentAccount.id, uid, this.state.currentFolder, ['\\Seen'], read ? 'add' : 'remove');
      const msg = this.state.messages.find(m => m.uid === uid);
      if (msg) {
        if (read) { if (!msg.flags.includes('\\Seen')) msg.flags.push('\\Seen'); }
        else { msg.flags = msg.flags.filter(f => f !== '\\Seen'); }
      }
      this.renderMessageList();
      this.refreshFolderStatuses();
    } catch (err) { Toast.error(err.message); }
  },

  async moveMsg(uid, target) {
    try {
      await API.moveMessage(this.state.currentAccount.id, uid, this.state.currentFolder, target);
      this.state.messages = this.state.messages.filter(m => m.uid !== uid);
      if (this.state.currentMessage?.uid === uid) this.state.currentMessage = null;
      this.renderMessageList();
      this.renderReader();
      this.refreshFolderStatuses();
      Toast.success('Verschoben nach ' + target);
    } catch (err) { Toast.error(err.message); }
  },

  async deleteMsg(uid) {
    try {
      await API.deleteMessage(this.state.currentAccount.id, uid, this.state.currentFolder);
      this.state.messages = this.state.messages.filter(m => m.uid !== uid);
      if (this.state.currentMessage?.uid === uid) this.state.currentMessage = null;
      this.renderMessageList();
      this.renderReader();
      this.refreshFolderStatuses();
      Toast.success('Gelöscht');
    } catch (err) { Toast.error(err.message); }
  },

  renderEmptyNoAccounts() {
    document.getElementById('message-list-panel').innerHTML = '';
    const reader = document.getElementById('reader-panel');
    reader.innerHTML = `
      <div class="empty-state" style="height:100%">
        <div class="empty-state-icon">${Icon('mail', { size: 48 })}</div>
        <div class="empty-state-title">Kein E-Mail-Konto eingerichtet</div>
        <div class="empty-state-text">Füge ein IMAP/SMTP Konto hinzu, um loszulegen.</div>
        <button class="btn btn-primary" id="empty-add-account-btn" style="margin-top:var(--space-4)">E-Mail-Konto hinzufügen</button>
      </div>`;
    reader.querySelector('#empty-add-account-btn')?.addEventListener('click', () => {
      location.hash = '#/accounts';
    });
  },

  bindKeyboard() {
    if (this._keyboardBound) return;
    this._keyboardBound = true;
    document.addEventListener('keydown', (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.isContentEditable) return;
      if (location.hash !== '#/inbox' && location.hash !== '#/' && location.hash !== '') return;
      if (document.querySelector('.modal-overlay, .compose-overlay')) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      const idx = this.state.messages.findIndex(m => m.uid === this.state.currentMessage?.uid);

      if (e.key === 'j' || e.key === 'ArrowDown') {
        e.preventDefault();
        if (idx < this.state.messages.length - 1) this.openMessage(this.state.messages[idx + 1].uid);
        else if (idx === -1 && this.state.messages[0]) this.openMessage(this.state.messages[0].uid);
        return;
      }
      if (e.key === 'k' || e.key === 'ArrowUp') {
        e.preventDefault();
        if (idx > 0) this.openMessage(this.state.messages[idx - 1].uid);
        return;
      }
      if (e.key === 'r' && this.state.currentMessage) { ComposeView.show(this.state.currentAccount, { replyTo: this.state.currentMessage }); return; }
      if (e.key === 'a' && this.state.currentMessage) { ComposeView.show(this.state.currentAccount, { replyAll: this.state.currentMessage }); return; }
      if (e.key === 'f' && this.state.currentMessage) { ComposeView.show(this.state.currentAccount, { forward: this.state.currentMessage }); return; }
      if (e.key === 'c') { ComposeView.show(this.state.currentAccount); return; }
      if ((e.key === 'Delete' || e.key === '#') && this.state.currentMessage) { this.deleteMsg(this.state.currentMessage.uid); return; }
      if (e.key === 's' && this.state.currentMessage) { this.toggleStar(this.state.currentMessage.uid); return; }
      if (e.key === 'e' && this.state.currentMessage) {
        const archive = this.findFolderByUse('Archive') || 'Archive';
        this.moveMsg(this.state.currentMessage.uid, archive);
        return;
      }
      if (e.key === 'u' && this.state.currentMessage) { this.toggleRead(this.state.currentMessage.uid, false); return; }
      if (e.key === '!' && this.state.currentMessage) { this.markAsSpam(this.state.currentMessage.uid); return; }
      if (e.key === 'x' && this.state.currentMessage) {
        const uid = this.state.currentMessage.uid;
        if (this.state.selected.has(uid)) this.state.selected.delete(uid);
        else this.state.selected.add(uid);
        this.renderMessageList();
        this.renderMessageListToolbar();
        return;
      }
      if (e.key === '/') { e.preventDefault(); document.getElementById('search-input')?.focus(); return; }
      if (e.key === 'g' && !this._gPrefix) { this._gPrefix = true; setTimeout(() => this._gPrefix = false, 1000); return; }
      if (this._gPrefix && e.key === 'i') { this._gPrefix = false; this.gotoFolder('INBOX'); return; }
      if (this._gPrefix && e.key === 's') { this._gPrefix = false; const sent = this.findFolderByUse('Sent') || 'Sent'; this.gotoFolder(sent); return; }
      if (this._gPrefix && e.key === 'd') { this._gPrefix = false; const drafts = this.findFolderByUse('Drafts') || 'Drafts'; this.gotoFolder(drafts); return; }
      if (this._gPrefix && e.key === 't') { this._gPrefix = false; const trash = this.findFolderByUse('Trash') || 'Trash'; this.gotoFolder(trash); return; }
      if (e.key === '?' || (e.shiftKey && e.key === '/')) { e.preventDefault(); this.showShortcutsHelp(); return; }
    });
  },

  gotoFolder(folder) {
    this.state.currentFolder = folder;
    this.state.page = 1;
    this.state.currentMessage = null;
    this.state.search = '';
    this.state.selected.clear();
    this.renderSidebar();
    this.renderMessageListToolbar();
    this.loadMessages();
    this.renderReader();
  },

  showShortcutsHelp() {
    const rows = [
      ['j / ↓', 'Nächste Nachricht'],
      ['k / ↑', 'Vorherige Nachricht'],
      ['c', 'Neue E-Mail verfassen'],
      ['r', 'Antworten'],
      ['a', 'Allen antworten'],
      ['f', 'Weiterleiten'],
      ['s', 'Stern umschalten'],
      ['u', 'Als ungelesen markieren'],
      ['e', 'Archivieren'],
      ['!', 'Als Spam markieren'],
      ['Entf / #', 'Löschen'],
      ['x', 'Auswählen (für Massen-Aktion)'],
      ['/', 'Suche fokussieren'],
      ['g i / s / d / t', 'Springe zu Inbox / Sent / Drafts / Trash'],
      ['?', 'Diese Hilfe']
    ];
    const html = `
      <table class="shortcuts-table">
        ${rows.map(([k, v]) => `<tr><td><kbd>${k}</kbd></td><td>${v}</td></tr>`).join('')}
      </table>
    `;
    Modal.show({
      title: 'Tastaturkürzel',
      content: html,
      hideCancel: true,
      confirmText: 'Schließen',
      onConfirm: () => {}
    });
  },

  formatDate(dateStr, full = false) {
    if (!dateStr) return '';
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return '';
    const now = new Date();
    if (full) return d.toLocaleString('de-DE', { dateStyle: 'long', timeStyle: 'short' });
    if (d.toDateString() === now.toDateString()) return d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
    if (d.getFullYear() === now.getFullYear()) return d.toLocaleDateString('de-DE', { day: 'numeric', month: 'short' });
    return d.toLocaleDateString('de-DE', { day: 'numeric', month: 'short', year: 'numeric' });
  },

  getFileIcon(filename) {
    if (!filename) return 'attachment';
    const ext = filename.split('.').pop().toLowerCase();
    const iconMap = {
      'pdf': 'pdf',
      'jpg': 'image', 'jpeg': 'image', 'png': 'image', 'gif': 'image', 'webp': 'image', 'svg': 'image',
      'mp3': 'audio', 'wav': 'audio', 'aac': 'audio', 'm4a': 'audio', 'ogg': 'audio',
      'mp4': 'video', 'mkv': 'video', 'avi': 'video', 'mov': 'video', 'webm': 'video',
      'zip': 'zip', 'rar': 'zip', '7z': 'zip', 'tar': 'zip', 'gz': 'zip',
      'doc': 'document', 'docx': 'document', 'txt': 'document', 'odt': 'document',
      'xls': 'document', 'xlsx': 'document', 'ods': 'document',
      'ppt': 'document', 'pptx': 'document', 'odp': 'document'
    };
    return iconMap[ext] || 'attachment';
  },

  getFileExt(filename) {
    if (!filename) return '';
    return (filename.split('.').pop() || '').toLowerCase();
  },

  isPdf(filename, contentType) {
    if (this.getFileExt(filename) === 'pdf') return true;
    return (contentType || '').toLowerCase().includes('pdf');
  },

  isImage(filename, contentType) {
    const imgExt = ['jpg','jpeg','png','gif','webp','svg','bmp'];
    if (imgExt.includes(this.getFileExt(filename))) return true;
    return (contentType || '').toLowerCase().startsWith('image/');
  },

  openPdfPreview(url, filename) {
    const container = document.createElement('div');
    container.innerHTML = `
      <div class="pdf-viewer">
        <iframe src="${url}" class="pdf-viewer-frame" title="${this.esc(filename)}"></iframe>
        <div class="pdf-viewer-actions">
          <a class="btn btn-primary" href="${url.replace('&inline=1','')}" download="${this.esc(filename)}">
            ${Icon('download', { size: 14 })} Herunterladen
          </a>
        </div>
      </div>
    `;
    Modal.show({
      title: filename,
      content: container,
      hideCancel: true,
      confirmText: 'Schließen',
      onConfirm: () => {}
    });
  },

  openImagePreview(url, filename) {
    const container = document.createElement('div');
    container.innerHTML = `
      <div class="image-viewer">
        <img src="${url}" alt="${this.esc(filename)}" class="image-viewer-img">
        <div class="pdf-viewer-actions">
          <a class="btn btn-primary" href="${url.replace('&inline=1','')}" download="${this.esc(filename)}">
            ${Icon('download', { size: 14 })} Herunterladen
          </a>
        </div>
      </div>
    `;
    Modal.show({
      title: filename,
      content: container,
      hideCancel: true,
      confirmText: 'Schließen',
      onConfirm: () => {}
    });
  },

  renderAttachment(msg, att) {
    const dlUrl = API.attachmentUrl(this.state.currentAccount.id, msg.uid, this.state.currentFolder, att.index);
    const inlineUrl = API.attachmentInlineUrl(this.state.currentAccount.id, msg.uid, this.state.currentFolder, att.index);
    const name = this.esc(att.filename);
    const size = this.formatSize(att.size);

    if (this.isPdf(att.filename, att.contentType)) {
      return `
        <div class="attachment-preview attachment-preview-pdf" data-att-url="${inlineUrl}" data-att-name="${name}" data-att-type="pdf">
          <div class="attachment-preview-thumb">
            <iframe src="${inlineUrl}#toolbar=0&navpanes=0&view=FitH" class="attachment-preview-iframe" title="${name}" tabindex="-1"></iframe>
            <div class="attachment-preview-overlay">${Icon('eye', { size: 18 })} Vorschau öffnen</div>
          </div>
          <div class="attachment-preview-meta">
            ${Icon('pdf', { size: 14 })}
            <span class="attachment-preview-name">${name}</span>
            <span class="attachment-preview-size">(${size})</span>
            <a class="attachment-preview-dl" href="${dlUrl}" download="${name}" title="Herunterladen" onclick="event.stopPropagation()">${Icon('download', { size: 14 })}</a>
          </div>
        </div>
      `;
    }

    if (this.isImage(att.filename, att.contentType)) {
      return `
        <div class="attachment-preview attachment-preview-image" data-att-url="${inlineUrl}" data-att-name="${name}" data-att-type="image">
          <div class="attachment-preview-thumb attachment-preview-thumb-img">
            <img src="${inlineUrl}" alt="${name}" loading="lazy">
            <div class="attachment-preview-overlay">${Icon('eye', { size: 18 })} Vorschau öffnen</div>
          </div>
          <div class="attachment-preview-meta">
            ${Icon('image', { size: 14 })}
            <span class="attachment-preview-name">${name}</span>
            <span class="attachment-preview-size">(${size})</span>
            <a class="attachment-preview-dl" href="${dlUrl}" download="${name}" title="Herunterladen" onclick="event.stopPropagation()">${Icon('download', { size: 14 })}</a>
          </div>
        </div>
      `;
    }

    return `
      <a class="attachment-item" href="${dlUrl}" download="${name}">
        ${Icon(this.getFileIcon(att.filename), { size: 14 })} ${name}
        <span style="color:var(--text-tertiary);font-size:var(--text-xs)">(${size})</span>
      </a>
    `;
  },

  getTimeAgo(date) {
    const seconds = Math.floor((new Date() - date) / 1000);
    if (seconds < 60) return 'gerade eben';
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes} Min.`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours} Std.`;
    const days = Math.floor(hours / 24);
    return `${days} Tagen`;
  },

  formatSize(bytes) {
    if (!bytes) return '0 B';
    const units = ['B', 'KB', 'MB', 'GB'];
    let i = 0;
    while (bytes >= 1024 && i < units.length - 1) { bytes /= 1024; i++; }
    return bytes.toFixed(i > 0 ? 1 : 0) + ' ' + units[i];
  },

  esc(str) {
    if (str === null || str === undefined) return '';
    const div = document.createElement('div');
    div.textContent = String(str);
    return div.innerHTML;
  }
};
