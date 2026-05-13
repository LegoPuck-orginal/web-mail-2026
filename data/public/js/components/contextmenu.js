/**
 * Context Menu System
 */
const ContextMenu = {
  container: null,
  init() { 
    this.container = document.getElementById('context-menu-container');
    document.addEventListener('click', () => this.hide());
    document.addEventListener('contextmenu', () => this.hide());
  },

  show(x, y, items) {
    if (!this.container) this.init();
    this.hide();

    const menu = document.createElement('div');
    menu.className = 'context-menu';
    
    items.forEach(item => {
      if (item.divider) {
        menu.innerHTML += '<div class="context-menu-divider"></div>';
        return;
      }
      const el = document.createElement('div');
      el.className = 'context-menu-item';
      el.innerHTML = `<span>${item.icon || ''}</span><span>${item.label}</span>`;
      el.onclick = (e) => { e.stopPropagation(); this.hide(); if (item.action) item.action(); };
      menu.appendChild(el);
    });

    // Position
    menu.style.left = x + 'px';
    menu.style.top = y + 'px';
    this.container.appendChild(menu);

    // Keep in viewport
    const rect = menu.getBoundingClientRect();
    if (rect.right > window.innerWidth) menu.style.left = (x - rect.width) + 'px';
    if (rect.bottom > window.innerHeight) menu.style.top = (y - rect.height) + 'px';
  },

  hide() {
    if (this.container) this.container.innerHTML = '';
  }
};
