/**
 * Modal Dialog System
 */
const Modal = {
  show(options) {
    const {
      title, content, onConfirm, onCancel,
      confirmText = 'Bestätigen', cancelText = 'Abbrechen',
      danger = false, hideCancel = false
    } = options;
    const overlay = document.createElement('div');
    overlay.className = 'modal-overlay';
    overlay.innerHTML = `
      <div class="modal animate-scale-in">
        <div class="modal-header">
          <h3>${title}</h3>
          <button class="btn-icon modal-close-btn" type="button" aria-label="Schließen">${Icon('close', { size: 18 })}</button>
        </div>
        <div class="modal-body">${typeof content === 'string' ? content : ''}</div>
        <div class="modal-footer">
          ${hideCancel ? '' : `<button class="btn modal-cancel-btn" type="button">${cancelText}</button>`}
          ${onConfirm ? `<button class="btn ${danger ? 'btn-danger' : 'btn-primary'} modal-confirm-btn" type="button">${confirmText}</button>` : ''}
        </div>
      </div>
    `;

    if (typeof content !== 'string') {
      overlay.querySelector('.modal-body').appendChild(content);
    }

    const close = () => overlay.remove();
    overlay.querySelector('.modal-close-btn').onclick = () => { close(); if (onCancel) onCancel(); };
    overlay.querySelector('.modal-cancel-btn') &&
      (overlay.querySelector('.modal-cancel-btn').onclick = () => { close(); if (onCancel) onCancel(); });
    if (onConfirm) {
      overlay.querySelector('.modal-confirm-btn').onclick = () => { close(); onConfirm(); };
    }
    overlay.addEventListener('click', (e) => { if (e.target === overlay) { close(); if (onCancel) onCancel(); } });

    // Esc to close
    const onEsc = (e) => {
      if (e.key === 'Escape') {
        close();
        document.removeEventListener('keydown', onEsc);
        if (onCancel) onCancel();
      }
    };
    document.addEventListener('keydown', onEsc);

    document.body.appendChild(overlay);
    return { close, overlay };
  },

  alert(title, content) {
    return this.show({
      title,
      content,
      hideCancel: true,
      onConfirm: () => {},
      confirmText: 'OK'
    });
  },

  confirm(title, message, onConfirm) {
    return this.show({
      title,
      content: `<p style="color:var(--text-secondary)">${message}</p>`,
      onConfirm,
      danger: true,
      confirmText: 'Löschen'
    });
  },

  form(title, formHTML, onSubmit) {
    const formEl = document.createElement('form');
    formEl.innerHTML = formHTML;
    formEl.addEventListener('submit', (e) => e.preventDefault());

    const modal = this.show({
      title,
      content: formEl,
      confirmText: 'Speichern',
      onConfirm: () => {
        const data = {};
        formEl.querySelectorAll('input, select, textarea').forEach(el => {
          if (!el.name) return;
          if (el.type === 'checkbox') data[el.name] = el.checked;
          else data[el.name] = el.value;
        });
        onSubmit(data);
      }
    });

    // Submit form via Enter on inputs (except textarea)
    formEl.querySelectorAll('input').forEach(input => {
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          modal.overlay.querySelector('.modal-confirm-btn')?.click();
        }
      });
    });

    return modal;
  }
};
