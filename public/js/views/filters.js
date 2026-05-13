/**
 * Filters View — Inbox rules
 */
const FiltersView = {
  filters: [],
  accounts: [],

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
      <button class="sidebar-footer-btn active">${Icon('filter', { size: 16 })} <span>Filter & Regeln</span></button>
      <button class="sidebar-footer-btn" id="nav-scheduled">${Icon('clock', { size: 16 })} <span>Geplante Mails</span></button>
      <button class="sidebar-footer-btn" id="nav-unified">${Icon('inboxMulti', { size: 16 })} <span>Vereinte Inbox</span></button>
    `;
    el.querySelector('#back-inbox')?.addEventListener('click', () => { location.hash = '#/inbox'; });
    el.querySelector('#nav-contacts')?.addEventListener('click', () => { location.hash = '#/contacts'; });
    el.querySelector('#nav-scheduled')?.addEventListener('click', () => { location.hash = '#/scheduled'; });
    el.querySelector('#nav-unified')?.addEventListener('click', () => { location.hash = '#/unified'; });
  },

  async load() {
    try {
      this.accounts = await API.getAccounts();
      this.filters = await API.getFilters();
    } catch (err) {
      Toast.error('Laden fehlgeschlagen: ' + err.message);
      this.filters = [];
    }
  },

  renderList() {
    const el = document.getElementById('content-panel');
    if (!el) return;
    el.innerHTML = `
      <div class="content-toolbar">
        <h2 style="font-size:var(--text-lg);font-weight:600">Filter & Regeln (${this.filters.length})</h2>
        <div style="flex:1"></div>
        <button class="btn btn-primary btn-sm" id="filter-add">${Icon('plus', { size: 14 })} Neue Regel</button>
      </div>
      <p style="color:var(--text-secondary);font-size:var(--text-sm);margin-bottom:var(--space-4)">
        Regeln werden manuell ausgeführt (Button "Anwenden") — auf Anfrage des Posteingangs.
      </p>
      <div class="filter-list">
        ${this.filters.length === 0 ? `
          <div class="empty-state" style="padding:var(--space-8) 0">
            <div class="empty-state-icon">${Icon('filter', { size: 48 })}</div>
            <div class="empty-state-title">Keine Regeln</div>
            <div class="empty-state-text">Lege eine Regel an, um eingehende Mails automatisch zu verschieben oder zu markieren.</div>
          </div>
        ` : this.filters.map(f => this.renderRow(f)).join('')}
      </div>
    `;
    el.querySelector('#filter-add')?.addEventListener('click', () => this.openEditor());
    el.querySelectorAll('.filter-row').forEach((row) => {
      const id = parseInt(row.dataset.id);
      const f = this.filters.find(x => x.id === id);
      row.querySelector('[data-act="edit"]')?.addEventListener('click', () => this.openEditor(f));
      row.querySelector('[data-act="del"]')?.addEventListener('click', () => {
        Modal.confirm('Regel löschen', `Soll "${f.name}" gelöscht werden?`, async () => {
          try { await API.deleteFilter(id); await this.load(); this.renderList(); Toast.success('Gelöscht'); }
          catch (err) { Toast.error(err.message); }
        });
      });
      row.querySelector('[data-act="toggle"]')?.addEventListener('change', async (e) => {
        try {
          await API.updateFilter(id, { ...f, enabled: e.target.checked });
          await this.load(); this.renderList();
        } catch (err) { Toast.error(err.message); }
      });
      row.querySelector('[data-act="run"]')?.addEventListener('click', async () => {
        if (!f.account_id) { Toast.warning('Regel ist nicht an ein Konto gebunden'); return; }
        try {
          const r = await API.runFilters(f.account_id, 'INBOX');
          Toast.success(`${r.applied || 0} Nachricht${r.applied === 1 ? '' : 'en'} verarbeitet`);
        } catch (err) { Toast.error(err.message); }
      });
    });
  },

  renderRow(f) {
    const accName = f.account_id
      ? (this.accounts.find(a => a.id === f.account_id)?.name || `#${f.account_id}`)
      : 'Alle Konten';
    return `
      <div class="filter-row" data-id="${f.id}">
        <label class="switch">
          <input type="checkbox" data-act="toggle" ${f.enabled ? 'checked' : ''}>
          <span></span>
        </label>
        <div class="filter-info">
          <div class="filter-name">${this.esc(f.name)}</div>
          <div class="filter-meta">${this.esc(accName)} · ${f.conditions.length} Bedingung${f.conditions.length === 1 ? '' : 'en'} · ${f.actions.length} Aktion${f.actions.length === 1 ? '' : 'en'}</div>
        </div>
        <button class="btn btn-sm" data-act="run">${Icon('play', { size: 12 })} Anwenden</button>
        <button class="btn-icon" data-act="edit">${Icon('edit', { size: 14 })}</button>
        <button class="btn-icon btn-icon-danger" data-act="del">${Icon('trash', { size: 14 })}</button>
      </div>
    `;
  },

  openEditor(filter) {
    const isEdit = !!filter;
    const data = filter || { name: '', account_id: null, enabled: 1, match_type: 'all', conditions: [{ field: 'from', value: '' }], actions: [{ type: 'move', target: '' }], priority: 0 };

    const html = `
      <div class="form-grid">
        <label>Name<input type="text" name="name" value="${this.esc(data.name)}" required></label>
        <label>Konto
          <select name="account_id">
            <option value="">Alle Konten</option>
            ${this.accounts.map(a => `<option value="${a.id}" ${a.id === data.account_id ? 'selected' : ''}>${this.esc(a.name)}</option>`).join('')}
          </select>
        </label>
        <label>Treffen
          <select name="match_type">
            <option value="all" ${data.match_type === 'all' ? 'selected' : ''}>Alle Bedingungen müssen zutreffen</option>
            <option value="any" ${data.match_type === 'any' ? 'selected' : ''}>Irgendeine Bedingung trifft zu</option>
          </select>
        </label>
        <div>
          <div style="font-size:var(--text-sm);color:var(--text-secondary);margin-bottom:var(--space-2)">Bedingungen</div>
          <div id="cond-list">
            ${data.conditions.map((c, i) => this.condRow(c, i)).join('')}
          </div>
          <button class="btn btn-sm btn-ghost" type="button" id="cond-add">${Icon('plus', { size: 12 })} Bedingung</button>
        </div>
        <div>
          <div style="font-size:var(--text-sm);color:var(--text-secondary);margin-bottom:var(--space-2)">Aktionen</div>
          <div id="act-list">
            ${data.actions.map((a, i) => this.actRow(a, i)).join('')}
          </div>
          <button class="btn btn-sm btn-ghost" type="button" id="act-add">${Icon('plus', { size: 12 })} Aktion</button>
        </div>
      </div>
    `;

    const container = document.createElement('div');
    container.innerHTML = html;

    const collect = () => {
      const conds = [];
      container.querySelectorAll('#cond-list .cond-row').forEach((row) => {
        conds.push({
          field: row.querySelector('select[name="cond-field"]').value,
          value: row.querySelector('input[name="cond-value"]').value.trim()
        });
      });
      const acts = [];
      container.querySelectorAll('#act-list .act-row').forEach((row) => {
        const t = row.querySelector('select[name="act-type"]').value;
        const target = row.querySelector('input[name="act-target"]')?.value.trim();
        const flag = row.querySelector('input[name="act-flag"]')?.value.trim();
        const a = { type: t };
        if (t === 'move') a.target = target || '';
        if (t === 'flag') a.flag = flag || '\\Flagged';
        acts.push(a);
      });
      return { conditions: conds, actions: acts };
    };

    Modal.show({
      title: isEdit ? 'Regel bearbeiten' : 'Neue Regel',
      content: container,
      confirmText: 'Speichern',
      onConfirm: async () => {
        const name = container.querySelector('input[name="name"]').value.trim();
        const account_id = container.querySelector('select[name="account_id"]').value || null;
        const match_type = container.querySelector('select[name="match_type"]').value;
        const { conditions, actions } = collect();

        if (!name) { Toast.warning('Name fehlt'); return; }
        if (!conditions.length) { Toast.warning('Mindestens eine Bedingung benötigt'); return; }
        if (!actions.length) { Toast.warning('Mindestens eine Aktion benötigt'); return; }

        try {
          const payload = { name, account_id: account_id ? parseInt(account_id) : null, match_type, conditions, actions, enabled: data.enabled };
          if (isEdit) await API.updateFilter(filter.id, payload);
          else await API.createFilter(payload);
          await this.load();
          this.renderList();
          Toast.success('Gespeichert');
        } catch (err) { Toast.error(err.message); }
      }
    });

    container.querySelector('#cond-add').addEventListener('click', () => {
      const list = container.querySelector('#cond-list');
      const div = document.createElement('div');
      div.innerHTML = this.condRow({ field: 'from', value: '' }, list.children.length);
      list.appendChild(div.firstElementChild);
      this.bindCondRemoves(container);
    });
    container.querySelector('#act-add').addEventListener('click', () => {
      const list = container.querySelector('#act-list');
      const div = document.createElement('div');
      div.innerHTML = this.actRow({ type: 'move', target: '' }, list.children.length);
      list.appendChild(div.firstElementChild);
      this.bindActRemoves(container);
      this.bindActTypeChange(container);
    });

    this.bindCondRemoves(container);
    this.bindActRemoves(container);
    this.bindActTypeChange(container);
  },

  condRow(c) {
    return `
      <div class="cond-row" style="display:flex;gap:var(--space-2);margin-bottom:var(--space-2)">
        <select name="cond-field" style="width:130px">
          <option value="from" ${c.field === 'from' ? 'selected' : ''}>Von</option>
          <option value="to" ${c.field === 'to' ? 'selected' : ''}>An</option>
          <option value="subject" ${c.field === 'subject' ? 'selected' : ''}>Betreff</option>
        </select>
        <input type="text" name="cond-value" value="${this.esc(c.value || '')}" placeholder="enthält…" style="flex:1">
        <button type="button" class="btn-icon" data-cond-remove>${Icon('close', { size: 14 })}</button>
      </div>
    `;
  },

  actRow(a) {
    return `
      <div class="act-row" style="display:flex;gap:var(--space-2);margin-bottom:var(--space-2)">
        <select name="act-type" style="width:160px">
          <option value="move" ${a.type === 'move' ? 'selected' : ''}>Verschieben nach</option>
          <option value="flag" ${a.type === 'flag' ? 'selected' : ''}>Flag setzen</option>
          <option value="markRead" ${a.type === 'markRead' ? 'selected' : ''}>Als gelesen markieren</option>
          <option value="delete" ${a.type === 'delete' ? 'selected' : ''}>Löschen</option>
        </select>
        <input type="text" name="act-target" value="${this.esc(a.target || '')}" placeholder="Ordnerpfad" style="flex:1;${a.type !== 'move' ? 'display:none' : ''}">
        <input type="text" name="act-flag" value="${this.esc(a.flag || '')}" placeholder="\\Flagged" style="flex:1;${a.type !== 'flag' ? 'display:none' : ''}">
        <button type="button" class="btn-icon" data-act-remove>${Icon('close', { size: 14 })}</button>
      </div>
    `;
  },

  bindCondRemoves(c) {
    c.querySelectorAll('[data-cond-remove]').forEach((b) => {
      b.onclick = () => { b.closest('.cond-row').remove(); };
    });
  },
  bindActRemoves(c) {
    c.querySelectorAll('[data-act-remove]').forEach((b) => {
      b.onclick = () => { b.closest('.act-row').remove(); };
    });
  },
  bindActTypeChange(c) {
    c.querySelectorAll('select[name="act-type"]').forEach((sel) => {
      sel.onchange = () => {
        const row = sel.closest('.act-row');
        const target = row.querySelector('input[name="act-target"]');
        const flag = row.querySelector('input[name="act-flag"]');
        target.style.display = sel.value === 'move' ? '' : 'none';
        flag.style.display = sel.value === 'flag' ? '' : 'none';
      };
    });
  },

  esc(str) {
    if (!str) return '';
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  }
};
