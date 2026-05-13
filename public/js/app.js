/**
 * NeoMail — Main Application
 * Hash-based SPA Router & Initialization
 */
window.NeoMail = {
  user: null,
  authenticated: false
};

const App = {
  routes: {
    '/login': () => LoginView.render(),
    '/inbox': () => InboxView.render(),
    '/accounts': () => AccountsView.render(),
    '/admin': () => AdminView.render(),
    '/dashboard': () => DashboardView.render(),
    '/contacts': () => ContactsView.render(),
    '/filters': () => FiltersView.render(),
    '/scheduled': () => ScheduledView.render(),
    '/unified': () => UnifiedView.render(),
  },

  async init() {
    Toast.init();
    ContextMenu.init();

    // Check authentication
    try {
      const auth = await API.getMe();
      window.NeoMail.authenticated = auth.authenticated;
      window.NeoMail.user = auth.user;
    } catch (e) {
      window.NeoMail.authenticated = false;
    }

    // Start router
    window.addEventListener('hashchange', () => this.route());
    this.route();
  },

  async route() {
    const hash = location.hash.replace('#', '') || '/';
    
    // Auth guard
    if (!window.NeoMail.authenticated) {
      if (hash !== '/login') {
        location.hash = '#/login';
        return;
      }
      return LoginView.render();
    }

    // Default route
    if (hash === '/' || hash === '') {
      location.hash = '#/inbox';
      return;
    }

    // Admin guard
    if (hash === '/admin' && window.NeoMail.user?.role !== 'admin') {
      Toast.error('Kein Admin-Zugriff');
      location.hash = '#/inbox';
      return;
    }

    // Find and execute route
    const handler = this.routes[hash];
    if (handler) {
      await handler();
    } else {
      location.hash = '#/inbox';
    }
  }
};

// Boot
document.addEventListener('DOMContentLoaded', () => App.init());
