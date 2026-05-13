/**
 * Toast Notification System
 */
const Toast = {
  container: null,
  init() { this.container = document.getElementById('toast-container'); },

  show(message, type = 'info', duration = 4000) {
    if (!this.container) this.init();
    const iconMap = { success: 'check', error: 'close', warning: 'alert', info: 'info' };
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;

    const iconEl = document.createElement('span');
    iconEl.className = 'toast-icon';
    iconEl.innerHTML = Icon(iconMap[type] || 'info', { size: 18 });

    const msgEl = document.createElement('span');
    msgEl.className = 'toast-message';
    msgEl.textContent = String(message);

    const closeEl = document.createElement('span');
    closeEl.className = 'toast-close';
    closeEl.innerHTML = Icon('close', { size: 16 });
    closeEl.onclick = () => toast.remove();

    toast.append(iconEl, msgEl, closeEl);
    this.container.appendChild(toast);

    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transform = 'translateX(20px)';
      toast.style.transition = 'all 300ms';
      setTimeout(() => toast.remove(), 300);
    }, duration);
  },

  success(msg) { this.show(msg, 'success'); },
  error(msg) { this.show(msg, 'error', 6000); },
  warning(msg) { this.show(msg, 'warning'); },
  info(msg) { this.show(msg, 'info'); }
};
