(function () {
  if (window.__wpUnifiedSidebarInit) return;
  window.__wpUnifiedSidebarInit = true;

  const SIDEBAR_CSS = `
    body.wp-sb-ready { margin: 0; }
    body.wp-sb-ready .app:not(.emp-mode),
    body.wp-sb-ready .layout:not(.emp-mode) {
      display: grid !important;
      grid-template-columns: 228px 1fr !important;
      min-height: 100vh !important;
      transition: grid-template-columns .2s ease;
    }
    body.wp-sb-ready.wp-sb-collapsed .app:not(.emp-mode),
    body.wp-sb-ready.wp-sb-collapsed .layout:not(.emp-mode) {
      grid-template-columns: 68px 1fr !important;
    }
    .wp-side-unified {
      background: var(--panel, #ffffff) !important;
      border-right: 1px solid var(--line, #e6eaf0) !important;
      display: flex !important;
      flex-direction: column !important;
      align-items: stretch !important;
      padding: 0 !important;
      gap: 0 !important;
      position: sticky !important;
      top: 0 !important;
      height: 100vh !important;
      height: 100dvh !important;
      z-index: 40 !important;
      min-height: 0 !important;
      width: auto !important;
      font-family: 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
    }
    .wp-sb-profile {
      display: flex; align-items: center; gap: 11px; padding: 15px 16px;
      border-bottom: 1px solid var(--line, #e6eaf0); min-height: 66px; position: relative;
    }
    .wp-sb-avatar {
      width: 38px; height: 38px; border-radius: 50%; flex-shrink: 0;
      background: linear-gradient(135deg, #2563eb, #06b6d4); color: #fff;
      display: grid; place-items: center; font-weight: 800; font-size: 15px; overflow: hidden;
    }
    .wp-sb-avatar img { width: 100%; height: 100%; object-fit: cover; background: #fff; }
    .wp-sb-user-meta { min-width: 0; flex: 1; }
    .wp-sb-user-name {
      font-size: 13.5px; font-weight: 700; color: var(--text, #1e293b);
      white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
    }
    .wp-sb-user-role {
      font-size: 11.5px; color: var(--muted, #64748b); font-weight: 500; text-transform: capitalize;
    }
    .wp-sb-collapse-btn {
      position: absolute; right: -12px; top: 50%; transform: translateY(-50%);
      width: 24px; height: 24px; border-radius: 50%; background: var(--panel, #ffffff);
      border: 1px solid var(--line, #e6eaf0); color: var(--muted, #64748b);
      display: grid; place-items: center; font-size: 13px; cursor: pointer;
      box-shadow: 0 2px 8px rgba(0,0,0,.08); z-index: 45; transition: .15s;
    }
    .wp-sb-collapse-btn:hover { color: var(--primary, #2563eb); border-color: var(--primary, #2563eb); }
    .wp-sb-nav {
      flex: 1; overflow-y: auto; padding: 10px 8px; display: flex; flex-direction: column; gap: 2px;
    }
    .wp-sb-item {
      width: 100%; padding: 9px 12px; border-radius: 9px;
      display: flex; align-items: center; gap: 11px; color: var(--muted, #64748b);
      border: none; background: none; position: relative; text-align: left;
      font-size: 11.5px; font-weight: 700; letter-spacing: .04em; text-transform: uppercase;
      text-decoration: none; cursor: pointer; font-family: inherit;
      transition: all .14s ease; white-space: nowrap; box-sizing: border-box;
    }
    .wp-sb-item:hover { background: var(--soft, #f1f5f9); color: var(--text, #1e293b); }
    .wp-sb-item.active { background: var(--primary-soft, #eff6ff); color: var(--primary, #2563eb); }
    .wp-sb-item svg { width: 18px; height: 18px; flex-shrink: 0; }
    .wp-sb-caret { margin-left: auto; font-size: 10px; opacity: .65; transition: transform .18s ease; }
    .wp-sb-group.open > .wp-sb-item .wp-sb-caret { transform: rotate(180deg); }
    .wp-sb-sub {
      display: none; flex-direction: column; gap: 2px;
      padding: 3px 0 4px 28px; margin-left: 10px;
      border-left: 1px solid var(--line, #e6eaf0);
    }
    .wp-sb-group.open > .wp-sb-sub { display: flex; }
    .wp-sb-sub-item {
      display: flex; align-items: center; gap: 8px; padding: 7px 11px; border-radius: 8px;
      font-size: 12px; font-weight: 600; color: var(--muted, #64748b); text-decoration: none;
      transition: all .14s ease;
    }
    .wp-sb-sub-item:hover { background: var(--soft, #f1f5f9); color: var(--text, #1e293b); }
    .wp-sb-sub-item.active { background: var(--primary-soft, #eff6ff); color: var(--primary, #2563eb); }
    body.wp-sb-collapsed .wp-sb-sub { display: none !important; }
    .wp-sb-foot {
      border-top: 1px solid var(--line, #e6eaf0); padding: 8px;
      display: flex; flex-direction: column; gap: 2px;
    }
    body.wp-sb-collapsed .wp-sb-user-meta,
    body.wp-sb-collapsed .wp-sb-txt,
    body.wp-sb-collapsed .wp-sb-caret { display: none; }
    body.wp-sb-collapsed .wp-sb-profile { justify-content: center; padding: 14px 8px; }
    body.wp-sb-collapsed .wp-sb-item { justify-content: center; padding: 10px; }
    body.wp-sb-collapsed .wp-sb-collapse-btn { transform: translateY(-50%) rotate(180deg); }
    body.wp-sb-collapsed .wp-sb-item[data-tip]:hover::after {
      content: attr(data-tip); position: absolute; left: 58px; top: 50%; transform: translateY(-50%);
      background: #0f172a; color: #fff; padding: 5px 10px; border-radius: 7px; font-size: 11.5px;
      text-transform: none; letter-spacing: 0; white-space: nowrap; z-index: 95; pointer-events: none;
    }
    .wp-mob-fab {
      display: none; position: fixed; left: 14px; bottom: calc(14px + env(safe-area-inset-bottom, 0px)); z-index: 75;
      width: 44px; height: 44px; border-radius: 12px; border: 1px solid var(--line, #e2e8f0);
      background: var(--panel, #fff); color: var(--text, #1e293b);
      box-shadow: 0 8px 22px rgba(15,23,42,.18); font-size: 18px; cursor: pointer;
      touch-action: manipulation; transition: transform .15s ease;
    }
    .wp-mob-fab:active { transform: scale(0.95); }
    .wp-mob-backdrop {
      display: none; position: fixed; inset: 0; z-index: 85;
      background: rgba(15, 23, 42, .45); backdrop-filter: blur(2px); -webkit-backdrop-filter: blur(2px);
      opacity: 0; transition: opacity .2s ease;
    }
    @media (max-width: 900px) {
      body.wp-sb-ready .app:not(.emp-mode),
      body.wp-sb-ready .layout:not(.emp-mode),
      body.wp-sb-ready.wp-sb-collapsed .app:not(.emp-mode),
      body.wp-sb-ready.wp-sb-collapsed .layout:not(.emp-mode) {
        grid-template-columns: 1fr !important;
      }
      .wp-side-unified {
        position: fixed !important; left: 0; top: 0; bottom: 0; width: 256px !important;
        max-width: 82vw; transform: translateX(-104%); will-change: transform;
        transition: transform .24s cubic-bezier(.16, 1, .3, 1); z-index: 90 !important;
        box-shadow: 14px 0 36px rgba(15, 23, 42, .22);
      }
      body.wp-mob-open .wp-side-unified { transform: translateX(0); }
      body.wp-mob-open .wp-mob-backdrop { display: block; opacity: 1; }
      body.wp-mob-open { overflow: hidden; }
      .wp-sb-item { padding: 11px 13px; min-height: 42px; font-size: 12px; }
      .wp-sb-collapse-btn { display: none !important; }
      .wp-mob-fab { display: none !important; }
    }
    .wp-content-col {
      display: flex; flex-direction: column; min-width: 0; min-height: 100vh; min-height: 100dvh;
      background: var(--bg, #f4f6f9);
    }
    .wp-topbar {
      height: 60px; flex-shrink: 0; background: var(--panel, #ffffff);
      border-bottom: 1px solid var(--line, #e6eaf0);
      padding: 0 22px; display: flex; align-items: center; justify-content: space-between; gap: 12px;
      position: sticky; top: 0; z-index: 32;
      font-family: 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
    }
    .wp-tb-left { display: flex; align-items: center; gap: 10px; min-width: 0; }
    .wp-top-mob-btn {
      display: none; border: 1px solid var(--line, #e6eaf0); background: var(--panel, #ffffff);
      width: 36px; height: 36px; border-radius: 9px; font-size: 18px; color: var(--text, #1e293b);
      cursor: pointer; place-items: center; flex-shrink: 0;
    }
    .wp-top-title {
      font-size: 17px; font-weight: 700; color: var(--text, #1e293b);
      white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
    }
    .wp-top-code {
      font-family: 'JetBrains Mono', ui-monospace, monospace; font-size: 11px; font-weight: 700;
      padding: 3px 9px; border-radius: 6px; background: var(--soft, #f1f5f9);
      color: var(--muted, #64748b); border: 1px solid var(--line, #e6eaf0);
      cursor: pointer; white-space: nowrap;
    }
    .wp-top-code:hover { color: var(--primary, #2563eb); border-color: var(--primary, #2563eb); }
    .wp-tb-right { display: flex; align-items: center; gap: 12px; flex-shrink: 0; }
    .wp-top-icon-btn {
      position: relative; border: none; background: none; width: 36px; height: 36px;
      border-radius: 50%; display: grid; place-items: center; color: var(--text, #1e293b);
      cursor: pointer; transition: .15s;
    }
    .wp-top-icon-btn:hover { background: var(--soft, #f1f5f9); }
    .wp-top-dot {
      position: absolute; top: 4px; right: 4px; min-width: 16px; height: 16px;
      border-radius: 999px; background: var(--red, #ef4444); color: #fff;
      font-size: 10px; font-weight: 800; display: none; align-items: center; justify-content: center; padding: 0 4px;
    }
    .wp-top-dot.show { display: flex; }
    .wp-top-prof { position: relative; }
    .wp-top-prof-btn {
      display: inline-flex; align-items: center; gap: 5px; border: none; background: none;
      padding: 4px 6px; border-radius: 999px; color: var(--primary, #2563eb); cursor: pointer;
    }
    .wp-top-prof-btn:hover { background: var(--soft, #f1f5f9); }
    .wp-top-prof-pop {
      position: absolute; right: 0; top: 46px; width: 224px;
      background: var(--panel, #ffffff); border: 1px solid var(--line, #e6eaf0);
      border-radius: 12px; box-shadow: 0 18px 42px rgba(15,23,42,.18);
      padding: 8px 0; display: none; z-index: 120;
    }
    .wp-top-prof-pop.open { display: block; }
    .wp-top-prof-pop a {
      width: 100%; display: flex; align-items: center; gap: 11px; padding: 10px 16px;
      text-decoration: none; font-size: 13px; font-weight: 500; color: var(--text, #1e293b);
      box-sizing: border-box;
    }
    .wp-top-prof-pop a:hover { background: var(--soft, #f1f5f9); color: var(--primary, #2563eb); }
    .wp-top-prof-pop svg { width: 16px; height: 16px; color: var(--muted, #64748b); flex-shrink: 0; }
    @media (max-width: 900px) {
      .wp-topbar { padding: 0 12px; height: 56px; }
      .wp-top-mob-btn { display: grid; }
      .wp-top-title { font-size: 15px; }
    }
    @media (max-width: 480px) {
      .wp-top-code { font-size: 10px; padding: 2px 6px; }
    }
    .wp-sb-badge {
      margin-left: auto; min-width: 18px; height: 18px; padding: 0 5px;
      border-radius: 999px; background: var(--red, #ef4444); color: #fff;
      font-size: 10px; font-weight: 800; display: none; align-items: center; justify-content: center;
    }
    .wp-sb-badge.show { display: inline-flex; }
    body.wp-sb-collapsed .wp-sb-badge.show {
      position: absolute; top: 6px; right: 6px; min-width: 15px; height: 15px; font-size: 9px;
    }
    .wp-notif-drawer {
      position: fixed; top: 14px; left: 242px; width: 360px; max-width: calc(100vw - 24px);
      max-height: min(520px, calc(100dvh - 30px)); background: var(--panel, #fff);
      color: var(--text, #0f172a); border: 1px solid var(--line, #e2e8f0); border-radius: 14px;
      box-shadow: 0 22px 52px rgba(15, 23, 42, .25); display: none; flex-direction: column;
      z-index: 95; overflow: hidden; font-family: inherit;
    }
    body.wp-sb-collapsed .wp-notif-drawer { left: 82px; }
    .wp-notif-drawer.open { display: flex; }
    @media (max-width: 900px) {
      .wp-notif-drawer, body.wp-sb-collapsed .wp-notif-drawer { left: 10px; right: 10px; top: 60px; width: auto; }
    }
    body.wp-sb-ready .wp-notif-drawer { top: 64px; left: auto; right: 20px; }
    .wp-nd-head {
      padding: 12px 15px; border-bottom: 1px solid var(--line, #e2e8f0);
      display: flex; align-items: center; justify-content: space-between; gap: 8px;
    }
    .wp-nd-list { flex: 1; overflow-y: auto; -webkit-overflow-scrolling: touch; padding: 6px; }
    .wp-nd-item {
      display: flex; align-items: flex-start; gap: 10px; padding: 9px 10px;
      border-radius: 9px; text-decoration: none; color: inherit; transition: .12s;
    }
    .wp-nd-item:hover { background: var(--soft, #f1f5f9); }
    .wp-nd-item.unread { background: var(--primary-soft, #eff6ff); }
  `;

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[m]);
  }

  function applyTheme(t) {
    document.documentElement.dataset.theme = t;
    document.documentElement.setAttribute('data-theme', t);
    try {
      localStorage.setItem('theme', t);
      localStorage.setItem('edm_theme', t);
    } catch (_) { }
  }

  function initUnifiedSidebar() {
    const shell = document.querySelector('.app, .layout');
    const oldAside = shell ? shell.querySelector('aside.side') : null;
    if (!shell || !oldAside) return;

    // Preserve Employee Self-Service mode cleanly if user is regular employee
    let cur = {};
    try { cur = JSON.parse(localStorage.getItem('current_user') || '{}'); } catch (_) { }
    if (shell.classList.contains('emp-mode') || cur.role === 'employee') return;

    if (!document.getElementById('wpUnifiedSidebarStyle')) {
      const st = document.createElement('style');
      st.id = 'wpUnifiedSidebarStyle';
      st.textContent = SIDEBAR_CSS;
      document.head.appendChild(st);
    }

    document.body.classList.add('wp-sb-ready');
    try {
      if (localStorage.getItem('wp_sb_collapsed') === '1') {
        document.body.classList.add('wp-sb-collapsed');
      }
    } catch (_) { }

    const path = location.pathname.toLowerCase();
    const isAdminOrSaas = ['admin', 'super_admin'].includes(cur.role);
    const isSuper = cur.role === 'super_admin';
    const compCode = cur.company_code || 'COMP01';
    const displayName = cur.full_name || cur.company_name || 'Workspace';
    const roleLabel = (cur.role || 'admin').replace('_', ' ');
    const avatarHtml = cur.company_logo
      ? `<img src="${esc(cur.company_logo)}" alt="Logo" />`
      : esc(displayName.charAt(0).toUpperCase());

    const links = [
      { key: 'dashboard', href: '/dashboard', label: 'Dashboard', tip: 'Dashboard', icon: '<circle cx="12" cy="12" r="9"/><polygon points="10 14 14 10 15.5 8.5 14 14 8.5 15.5 10 14"/>' },
      { key: 'employees', href: '/dashboard?mode=employees', label: 'Employees', tip: 'Employees Directory', caret: true, icon: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>' },
      { key: 'attendance', href: '/attendance', label: 'Attendance', tip: 'Attendance', icon: '<rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/><path d="M9 16l2 2 4-4"/>' },
      { key: 'leaves', href: '/leaves', label: 'Leaves', tip: 'Leaves', icon: '<path d="M8 2v4M16 2v4M3 10h18M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z"/>' },
      { key: 'payroll', href: '/payroll', label: 'Payroll', tip: 'Payroll', icon: '<rect x="2" y="5" width="20" height="14" rx="2"/><line x1="2" y1="10" x2="22" y2="10"/>' },
      { key: 'operations', href: '/operations', label: 'Operations', tip: 'Operations (Tasks, Expenses, Assets)', caret: true, icon: '<path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>' },
      { key: 'hr-suite', href: '/hr-suite', label: 'HR Suite', tip: 'HR Suite (ATS, Letters, Audit)', caret: true, icon: '<rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/>' },
      { key: 'org-chart', href: '/org-chart', label: 'Org Chart', tip: 'Org Chart', icon: '<circle cx="12" cy="5" r="2"/><circle cx="5" cy="19" r="2"/><circle cx="19" cy="19" r="2"/><path d="M12 7v5M5 17v-2a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v2"/>' },
      { key: 'engage', href: '/engage', label: 'Team Hub', tip: 'Team Hub (Chat & Meetings)', icon: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>' },
      { key: 'careers', href: `/careers/${encodeURIComponent(compCode)}`, label: 'Careers Portal', tip: 'Public Careers Portal', target: '_blank', icon: '<circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>' },
      { key: 'report', href: '/report', label: 'Reports', tip: 'Reports', icon: '<path d="M3 3v18h18"/><path d="m19 9-5 5-4-4-3 3"/>' },
      { key: 'company-profile', href: '/company-profile', label: 'Company Profile', tip: 'Company Profile & Branding', icon: '<path d="M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18Z"/><path d="M6 12H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2"/><path d="M18 9h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-2"/>' },
      { key: 'portal', href: '/portal', label: 'ESS Portal', tip: 'Employee Self-Service Portal', icon: '<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>' }
    ];
    if (isSuper) {
      links.push({ key: 'saas-admin', href: '/saas-admin', label: 'SaaS Admin', tip: 'SaaS Super Admin', icon: '<path d="M12 2L2 7l10 5 10-5-10-5z"/><path d="M2 17l10 5 10-5"/><path d="M2 12l10 5 10-5"/>' });
    }

    const navHtml = links.map(item => {
      if (item.key === 'employees') {
        const isAddEmp = path === '/employees/add';
        const isEmpSection = isAddEmp;
        return `<div class="wp-sb-group ${isEmpSection ? 'open' : ''}" id="wpEmpGroup">
          <button type="button" class="wp-sb-item ${isEmpSection ? 'active' : ''}" id="wpEmpToggleBtn" data-tip="Employees Menu">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">${item.icon}</svg>
            <span class="wp-sb-txt">${esc(item.label)}</span>
            <span class="wp-sb-caret">▾</span>
          </button>
          <div class="wp-sb-sub">
            <a class="wp-sb-sub-item" href="/dashboard?mode=employees">All Employees</a>
            <a class="wp-sb-sub-item ${isAddEmp ? 'active' : ''}" href="/employees/add">Add Employee</a>
          </div>
        </div>`;
      }
      const isActive = path === `/${item.key}` || (item.key === 'dashboard' && path === '/');
      return `<a class="wp-sb-item ${isActive ? 'active' : ''}" href="${item.href}" ${item.target ? 'target="_blank" rel="noopener"' : ''} data-tip="${esc(item.tip)}">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">${item.icon}</svg>
        <span class="wp-sb-txt">${esc(item.label)}</span>
        ${item.caret ? '<span class="wp-sb-caret">▾</span>' : ''}
      </a>`;
    }).join('');

    const newAside = document.createElement('aside');
    newAside.className = 'side wp-side-unified';
    newAside.id = 'mainSidebar';
    newAside.innerHTML = `
      <div class="wp-sb-profile">
        <div class="wp-sb-avatar" id="sideBrand">${avatarHtml}</div>
        <div class="wp-sb-user-meta">
          <div class="wp-sb-user-name" id="wpSbUserName">${esc(displayName)}</div>
          <div class="wp-sb-user-role" id="wpSbRoleLabel">${esc(roleLabel)}</div>
        </div>
        <button type="button" class="wp-sb-collapse-btn" id="wpSbCollapseBtn" title="Collapse / Expand Sidebar">‹</button>
      </div>
      <nav class="wp-sb-nav">${navHtml}</nav>
      <div class="wp-sb-foot">
        <button type="button" class="wp-sb-item" id="wpSbNotifBtn" data-tip="Activity Notifications">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>
          <span class="wp-sb-txt">Notifications</span>
          <span class="wp-sb-badge" id="wpSbNotifBadge">0</span>
        </button>
        ${isAdminOrSaas ? `<a class="wp-sb-item ${path === '/auth-settings' ? 'active' : ''}" href="/auth-settings" data-tip="Auth & Settings">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>
          <span class="wp-sb-txt">Settings</span>
        </a>` : ''}
        <button type="button" class="wp-sb-item" id="wpUnifiedThemeBtn" data-tip="Dark / Light Mode">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>
          <span class="wp-sb-txt">Theme</span>
        </button>
        <a class="wp-sb-item" href="/logout" data-tip="Sign Out" style="color:var(--red,#ef4444)">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>
          <span class="wp-sb-txt">Logout</span>
        </a>
      </div>
    `;

    oldAside.replaceWith(newAside);

    // Wrap page main content inside .wp-content-col + inject Propjini sticky white .wp-topbar
    const contentTarget = shell.querySelector('.main, main, .container');
    if (contentTarget && !document.getElementById('wpModuleTopbar')) {
      const col = document.createElement('div');
      col.className = 'wp-content-col';
      contentTarget.parentNode.insertBefore(col, contentTarget);

      const topbar = document.createElement('header');
      topbar.id = 'wpModuleTopbar';
      topbar.className = 'wp-topbar';
      const compTitle = cur.company_name || 'WorkPulse Workspace';
      topbar.innerHTML = `
        <div class="wp-tb-left">
          <button type="button" class="wp-top-mob-btn" id="wpTopMobBtn" aria-label="Open menu">☰</button>
          <div class="wp-top-title" id="wpTopWsName">${esc(compTitle)}</div>
          <span class="wp-top-code" id="wpTopWsCode" title="Click to copy Company Code">${esc(compCode)}</span>
        </div>
        <div class="wp-tb-right">
          <button type="button" class="wp-top-icon-btn" id="wpTopBellBtn" title="Activity &amp; Approval Notifications">
            <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>
            <span class="wp-top-dot" id="wpTopBellBadge">0</span>
          </button>
          <div class="wp-top-prof">
            <button type="button" class="wp-top-prof-btn" id="wpTopProfBtn" title="Account Menu">
              <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="10" r="3"/><path d="M7 20.662V19a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v1.662"/></svg>
              <span style="font-size:10px;color:var(--text,#1e293b)">▾</span>
            </button>
            <div class="wp-top-prof-pop" id="wpTopProfPop">
              <a href="/portal"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="10" r="3"/><path d="M7 20.662V19a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v1.662"/></svg><span>My Profile</span></a>
              <a href="/company-profile"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18Z"/><path d="M6 12H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2"/><path d="M18 9h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-2"/></svg><span>Company Profile</span></a>
              <a href="/auth-settings"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg><span>Auth &amp; Settings</span></a>
              <a href="/careers/${encodeURIComponent(compCode)}" id="wpTopCareersLink" target="_blank" rel="noopener"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="m3 11 18-5v12L3 14v-3z"/><path d="M11.6 16.8a3 3 0 1 1-5.8-1.6"/></svg><span>Careers Portal</span></a>
              <a href="/logout" style="color:var(--red,#ef4444)"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg><span>Logout</span></a>
            </div>
          </div>
        </div>
      `;
      col.appendChild(topbar);
      col.appendChild(contentTarget);

      document.getElementById('wpTopMobBtn').addEventListener('click', () => document.body.classList.toggle('wp-mob-open'));
      document.getElementById('wpTopWsCode').addEventListener('click', () => {
        const code = document.getElementById('wpTopWsCode')?.textContent?.trim();
        if (code) navigator.clipboard?.writeText(code);
      });
      document.getElementById('wpTopProfBtn').addEventListener('click', (e) => {
        e.stopPropagation();
        document.getElementById('wpNotifDrawer')?.classList.remove('open');
        document.getElementById('wpTopProfPop')?.classList.toggle('open');
      });
      document.addEventListener('click', (e) => {
        if (!e.target.closest('.wp-top-prof')) document.getElementById('wpTopProfPop')?.classList.remove('open');
      });
    }

    document.getElementById('wpSbCollapseBtn').addEventListener('click', () => {
      const collapsed = document.body.classList.toggle('wp-sb-collapsed');
      try { localStorage.setItem('wp_sb_collapsed', collapsed ? '1' : '0'); } catch (_) { }
    });

    const empToggleBtn = document.getElementById('wpEmpToggleBtn');
    const empGroup = document.getElementById('wpEmpGroup');
    if (empToggleBtn && empGroup) {
      empToggleBtn.addEventListener('click', () => {
        if (document.body.classList.contains('wp-sb-collapsed')) {
          document.body.classList.remove('wp-sb-collapsed');
          try { localStorage.setItem('wp_sb_collapsed', '0'); } catch (_) { }
          empGroup.classList.add('open');
        } else {
          empGroup.classList.toggle('open');
        }
      });
    }

    document.getElementById('wpUnifiedThemeBtn').addEventListener('click', () => {
      const curTheme = document.documentElement.dataset.theme || document.documentElement.getAttribute('data-theme') || 'light';
      applyTheme(curTheme === 'dark' ? 'light' : 'dark');
    });

    if (!document.getElementById('wpMobBackdrop')) {
      const backdrop = document.createElement('div');
      backdrop.id = 'wpMobBackdrop';
      backdrop.className = 'wp-mob-backdrop';
      backdrop.addEventListener('click', () => document.body.classList.remove('wp-mob-open'));
      document.body.appendChild(backdrop);
    }

    if (!document.getElementById('wpMobFab')) {
      const mobBtn = document.createElement('button');
      mobBtn.id = 'wpMobFab';
      mobBtn.type = 'button';
      mobBtn.className = 'wp-mob-fab';
      mobBtn.textContent = '☰';
      mobBtn.title = 'Menu';
      mobBtn.setAttribute('aria-label', 'Toggle navigation menu');
      mobBtn.addEventListener('click', () => document.body.classList.toggle('wp-mob-open'));
      document.body.appendChild(mobBtn);
    }

    // Close mobile drawer on link tap or Escape, and prefetch hovered internal routes for instant navigation
    const prefetched = new Set();
    newAside.querySelectorAll('a.wp-sb-item').forEach(a => {
      a.addEventListener('click', () => document.body.classList.remove('wp-mob-open'));
      const href = a.getAttribute('href') || '';
      if (href.startsWith('/') && !href.startsWith('/logout') && !href.startsWith('/careers')) {
        const doPrefetch = () => {
          const clean = href.split('?')[0];
          if (prefetched.has(clean)) return;
          prefetched.add(clean);
          const l = document.createElement('link');
          l.rel = 'prefetch';
          l.href = clean;
          document.head.appendChild(l);
        };
        a.addEventListener('pointerenter', doPrefetch, { passive: true, once: true });
        a.addEventListener('touchstart', doPrefetch, { passive: true, once: true });
      }
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        document.body.classList.remove('wp-mob-open');
        document.getElementById('wpNotifDrawer')?.classList.remove('open');
      }
    });

    const nd = document.createElement('div');
    nd.id = 'wpNotifDrawer';
    nd.className = 'wp-notif-drawer';
    nd.innerHTML = `
      <div class="wp-nd-head">
        <strong style="font-size:13.5px">🔔 Activity &amp; Approvals</strong>
        <div style="display:flex;gap:6px">
          <button type="button" id="wpNdMarkAll" style="border:1px solid var(--line,#e2e8f0);background:var(--soft,#f1f5f9);color:var(--text,#0f172a);font-size:11px;font-weight:700;padding:4px 8px;border-radius:7px;cursor:pointer">Mark read</button>
          <button type="button" id="wpNdClose" style="border:none;background:none;font-size:18px;color:var(--muted,#64748b);cursor:pointer;line-height:1">×</button>
        </div>
      </div>
      <div class="wp-nd-list" id="wpNdList"><div style="text-align:center;padding:24px;color:var(--muted,#64748b);font-size:12px">Loading notifications...</div></div>
    `;
    document.body.appendChild(nd);

    function renderSbNotifs(items) {
      const listEl = document.getElementById('wpNdList');
      if (!listEl) return;
      if (!items.length) {
        listEl.innerHTML = '<div style="text-align:center;padding:24px;color:var(--muted,#64748b);font-size:12px">No activity notifications yet.</div>';
        return;
      }
      listEl.innerHTML = items.slice(0, 30).map(n => `
        <a class="wp-nd-item ${n.is_read ? '' : 'unread'}" href="${esc(n.link_url || '/dashboard')}">
          <span style="font-size:16px;line-height:1.2">${esc(n.icon || '🔔')}</span>
          <div style="flex:1;min-width:0">
            <div style="font-size:12.5px;font-weight:700">${esc(n.title)}</div>
            <div style="font-size:11.5px;color:var(--muted,#64748b);margin-top:2px;word-break:break-word">${esc(n.message)}</div>
          </div>
        </a>
      `).join('');
    }

    function fetchSbNotifs() {
      fetch('/api/notifications', { credentials: 'same-origin' })
        .then(r => r.ok ? r.json() : null)
        .then(d => {
          if (!d) return;
          const cnt = Number(d.unreadCount || 0);
          const b = document.getElementById('wpSbNotifBadge');
          if (b) {
            b.textContent = cnt > 99 ? '99+' : cnt;
            b.classList.toggle('show', cnt > 0);
          }
          const tb = document.getElementById('wpTopBellBadge');
          if (tb) {
            tb.textContent = cnt > 99 ? '99+' : cnt;
            tb.classList.toggle('show', cnt > 0);
          }
          renderSbNotifs(d.notifications || []);
        })
        .catch(() => { });
    }

    document.getElementById('wpSbNotifBtn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      document.body.classList.remove('wp-mob-open');
      document.getElementById('wpTopProfPop')?.classList.remove('open');
      nd.classList.toggle('open');
      if (nd.classList.contains('open')) fetchSbNotifs();
    });
    document.getElementById('wpTopBellBtn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      document.getElementById('wpTopProfPop')?.classList.remove('open');
      nd.classList.toggle('open');
      if (nd.classList.contains('open')) fetchSbNotifs();
    });
    document.getElementById('wpNdClose')?.addEventListener('click', () => nd.classList.remove('open'));
    document.getElementById('wpNdMarkAll')?.addEventListener('click', () => {
      fetch('/api/notifications/read-all', { method: 'PUT', credentials: 'same-origin' })
        .then(() => fetchSbNotifs())
        .catch(() => { });
    });
    document.addEventListener('click', (e) => {
      if (nd.classList.contains('open') && !e.target.closest('#wpNotifDrawer') && !e.target.closest('#wpSbNotifBtn') && !e.target.closest('#wpTopBellBtn')) {
        nd.classList.remove('open');
      }
    });
    fetchSbNotifs();
    setInterval(() => { if (!document.hidden) fetchSbNotifs(); }, 20000);

    // Refresh user/company info cleanly in background
    fetch('/api/auth/me', { credentials: 'same-origin' })
      .then(r => r.ok ? r.json() : null)
      .then(d => {
        if (!d || !d.user) return;
        const u = d.user;
        if (u.role === 'employee') {
          document.body.classList.remove('wp-sb-ready', 'wp-sb-collapsed');
          shell.classList.add('emp-mode');
          newAside.style.display = 'none';
          return;
        }
        try { localStorage.setItem('current_user', JSON.stringify(u)); } catch (_) { }
        const nEl = document.getElementById('wpSbUserName');
        const rEl = document.getElementById('wpSbRoleLabel');
        const avEl = document.getElementById('sideBrand');
        const twEl = document.getElementById('wpTopWsName');
        const tcEl = document.getElementById('wpTopWsCode');
        const tclEl = document.getElementById('wpTopCareersLink');
        const nameTxt = u.full_name || u.company_name || 'Workspace';
        if (nEl) nEl.textContent = nameTxt;
        if (rEl) rEl.textContent = (u.role || 'admin').replace('_', ' ');
        if (twEl) twEl.textContent = u.company_name || nameTxt;
        if (tcEl) tcEl.textContent = u.company_code || 'COMP01';
        if (tclEl) tclEl.href = `/careers/${encodeURIComponent(u.company_code || 'COMP01')}`;
        if (avEl) {
          avEl.innerHTML = u.company_logo
            ? `<img src="${esc(u.company_logo)}" alt="Logo" />`
            : esc(nameTxt.charAt(0).toUpperCase());
        }
      })
      .catch(() => { });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initUnifiedSidebar);
  } else {
    initUnifiedSidebar();
  }
})();
