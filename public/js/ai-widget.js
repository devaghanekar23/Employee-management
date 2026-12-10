(function () {
  if (document.getElementById('wpAiWidgetRoot')) return;

  const style = document.createElement('style');
  style.textContent = `
    .wp-ai-fab {
      position: fixed; right: 20px; bottom: 20px; z-index: 95;
      height: 48px; padding: 0 18px; border-radius: 999px; border: none;
      background: linear-gradient(135deg, #2563eb, #7c3aed); color: #fff;
      font-family: inherit; font-size: 13.5px; font-weight: 700;
      display: inline-flex; align-items: center; gap: 8px; cursor: pointer;
      box-shadow: 0 10px 26px rgba(37, 99, 235, 0.35);
      transition: transform .18s ease, box-shadow .18s ease;
    }
    .wp-ai-fab:hover { transform: translateY(-2px) scale(1.03); box-shadow: 0 14px 32px rgba(37, 99, 235, 0.45); }
    .wp-ai-drawer {
      position: fixed; right: 20px; bottom: 78px; z-index: 96;
      width: 420px; max-width: calc(100vw - 24px);
      height: 560px; max-height: calc(100vh - 102px);
      background: var(--panel, #ffffff); color: var(--text, #0f172a);
      border: 1px solid var(--line, #e2e8f0); border-radius: 18px;
      box-shadow: 0 24px 64px rgba(15, 23, 42, 0.28);
      display: none; flex-direction: column; overflow: hidden;
      transition: width .22s ease, height .22s ease, right .22s ease, bottom .22s ease;
      animation: wpAiIn .22s cubic-bezier(.16,1,.3,1);
    }
    .wp-ai-drawer.open { display: flex; }
    .wp-ai-drawer.max {
      width: min(860px, calc(100vw - 28px));
      height: min(84vh, calc(100vh - 96px));
      right: 14px; bottom: 76px;
    }
    @keyframes wpAiIn { from { opacity: 0; transform: translateY(12px) scale(.97); } to { opacity: 1; transform: translateY(0) scale(1); } }
    .wp-ai-head {
      padding: 13px 16px;
      background: linear-gradient(135deg, #1d4ed8, #6d28d9); color: #fff;
      display: flex; align-items: center; justify-content: space-between; gap: 8px;
    }
    .wp-ai-head-title { font-size: 14.5px; font-weight: 800; display: flex; align-items: center; gap: 8px; }
    .wp-ai-subbadge {
      font-size: 10px; font-weight: 700; padding: 2px 7px; border-radius: 999px;
      background: rgba(255,255,255,.22); letter-spacing: .03em;
    }
    .wp-ai-head-actions { display: flex; gap: 6px; }
    .wp-ai-icon-btn {
      background: rgba(255,255,255,.16); border: none; color: #fff;
      width: 28px; height: 28px; border-radius: 8px; cursor: pointer;
      display: grid; place-items: center; font-size: 13px;
    }
    .wp-ai-icon-btn:hover { background: rgba(255,255,255,.28); }
    .wp-ai-body {
      flex: 1; overflow-y: auto; -webkit-overflow-scrolling: touch; padding: 14px; display: flex; flex-direction: column; gap: 11px;
      background: var(--bg, #f4f7fb);
    }
    .wp-ai-msg-wrap { display: flex; flex-direction: column; gap: 4px; max-width: 90%; }
    .wp-ai-msg-wrap.user { align-self: flex-end; align-items: flex-end; }
    .wp-ai-msg-wrap.bot { align-self: flex-start; align-items: flex-start; }
    .wp-ai-msg {
      padding: 10px 14px; border-radius: 14px;
      font-size: 13px; line-height: 1.52; word-break: break-word;
    }
    .wp-ai-msg.user {
      background: var(--primary, #2563eb); color: #fff;
      border-bottom-right-radius: 4px;
    }
    .wp-ai-msg.bot {
      background: var(--panel, #fff); color: var(--text, #0f172a);
      border: 1px solid var(--line, #e2e8f0); border-bottom-left-radius: 4px;
    }
    .wp-ai-msg.bot h4 { font-size: 14px; font-weight: 800; margin: 4px 0 6px; color: var(--primary, #2563eb); }
    .wp-ai-msg.bot pre {
      background: #0b1120; color: #e2e8f0; border: 1px solid rgba(148,163,184,.2);
      border-radius: 10px; padding: 10px 12px; margin: 8px 0; overflow-x: auto;
      font-family: ui-monospace, Consolas, monospace; font-size: 12px; line-height: 1.5; white-space: pre;
    }
    .wp-ai-msg.bot pre code { background: none; padding: 0; color: inherit; font-size: inherit; }
    .wp-ai-msg.bot a { color: var(--primary, #3b82f6); text-decoration: underline; }
    .wp-ai-msg.bot code {
      background: var(--soft, #eef2f7); padding: 1px 5px; border-radius: 5px;
      font-family: ui-monospace, Consolas, monospace; font-size: 12px;
    }
    .wp-ai-meta-bar {
      display: flex; align-items: center; gap: 6px; flex-wrap: wrap;
    }
    .wp-ai-action-pill {
      display: inline-flex; align-items: center; gap: 5px;
      font-size: 11px; font-weight: 700; padding: 3px 9px; border-radius: 999px;
      background: rgba(22, 163, 74, .14); color: #16a34a; border: 1px solid rgba(22, 163, 74, .25);
    }
    .wp-ai-link-btn {
      font-size: 11px; font-weight: 700; padding: 3px 9px; border-radius: 999px;
      background: var(--primary-soft, #eff6ff); color: var(--primary, #2563eb);
      text-decoration: none; border: 1px solid rgba(37, 99, 235, .25);
    }
    .wp-ai-copy-btn {
      background: none; border: 1px solid var(--line, #e2e8f0); color: var(--muted, #64748b);
      font-size: 11px; font-weight: 600; padding: 2px 7px; border-radius: 6px;
      cursor: pointer; font-family: inherit;
    }
    .wp-ai-copy-btn:hover { color: var(--text, #0f172a); border-color: var(--primary, #2563eb); }
    .wp-ai-chips {
      padding: 8px 12px 6px; display: flex; gap: 6px; overflow-x: auto;
      background: var(--panel, #fff); border-top: 1px solid var(--line, #e2e8f0);
      scrollbar-width: none;
    }
    .wp-ai-chips::-webkit-scrollbar { display: none; }
    .wp-ai-chip {
      padding: 5px 10px; border-radius: 999px; border: 1px solid var(--line, #e2e8f0);
      background: var(--soft, #eef2f7); color: var(--text, #0f172a);
      font-size: 11.5px; font-weight: 600; white-space: nowrap; cursor: pointer;
      font-family: inherit; transition: .15s;
    }
    .wp-ai-chip:hover { border-color: var(--primary, #2563eb); color: var(--primary, #2563eb); }
    .wp-ai-form {
      display: flex; align-items: flex-end; gap: 8px; padding: 10px 12px;
      background: var(--panel, #fff); border-top: 1px solid var(--line, #e2e8f0);
    }
    .wp-ai-input {
      flex: 1; padding: 9px 12px; border-radius: 10px;
      border: 1px solid var(--line, #e2e8f0); background: var(--bg, #f4f7fb);
      color: var(--text, #0f172a); font-size: 13px; font-family: inherit;
      resize: none; min-height: 38px; max-height: 110px; line-height: 1.4;
    }
    .wp-ai-input:focus { outline: none; border-color: var(--primary, #2563eb); }
    .wp-ai-send {
      height: 38px; padding: 0 15px; border-radius: 10px; border: none;
      background: var(--primary, #2563eb); color: #fff; font-weight: 700;
      font-size: 13px; cursor: pointer; font-family: inherit; flex-shrink: 0;
    }
    .wp-ai-send:disabled { opacity: .6; cursor: not-allowed; }
    @media(max-width: 520px) {
      .wp-ai-fab { right: 12px; bottom: calc(14px + env(safe-area-inset-bottom, 0px)); height: 42px; padding: 0 14px; font-size: 12.5px; }
      .wp-ai-drawer, .wp-ai-drawer.max { right: 8px; left: 8px; width: auto; max-width: none; bottom: calc(64px + env(safe-area-inset-bottom, 0px)); height: 72vh; height: 72dvh; max-height: calc(100dvh - 80px); border-radius: 16px; }
      .wp-ai-input { font-size: 16px; }
    }
  `;
  document.head.appendChild(style);

  const root = document.createElement('div');
  root.id = 'wpAiWidgetRoot';
  root.innerHTML = `
    <button type="button" class="wp-ai-fab" id="wpAiFab" aria-label="Open WorkPulse AI Agent">
      <span>✨</span><span>WorkPulse AI</span>
    </button>
    <div class="wp-ai-drawer" id="wpAiDrawer" role="dialog" aria-label="WorkPulse AI Copilot">
      <div class="wp-ai-head">
        <div class="wp-ai-head-title">
          <span>✨</span>
          <span>WorkPulse AI</span>
          <span class="wp-ai-subbadge">AGENT</span>
        </div>
        <div class="wp-ai-head-actions">
          <button type="button" class="wp-ai-icon-btn" id="wpAiMaxBtn" title="Expand / Compact">⛶</button>
          <button type="button" class="wp-ai-icon-btn" id="wpAiClearBtn" title="New Chat / Clear">🗑️</button>
          <button type="button" class="wp-ai-icon-btn" id="wpAiCloseBtn" title="Close">×</button>
        </div>
      </div>
      <div class="wp-ai-body" id="wpAiBody">
        <div class="wp-ai-msg-wrap bot"><div class="wp-ai-msg bot">Loading AI Agent...</div></div>
      </div>
      <div class="wp-ai-chips" id="wpAiChips"></div>
      <form class="wp-ai-form" id="wpAiForm">
        <textarea rows="1" class="wp-ai-input" id="wpAiInput" placeholder="Send mail, issue Offer Letter, assign task, ask anything..."></textarea>
        <button type="submit" class="wp-ai-send" id="wpAiSend">Send</button>
      </form>
    </div>
  `;
  document.body.appendChild(root);

  const fab = document.getElementById('wpAiFab');
  const drawer = document.getElementById('wpAiDrawer');
  const bodyEl = document.getElementById('wpAiBody');
  const chipsEl = document.getElementById('wpAiChips');
  const formEl = document.getElementById('wpAiForm');
  const inputEl = document.getElementById('wpAiInput');
  const sendBtn = document.getElementById('wpAiSend');
  let loadedOnce = false;

  function escHtml(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function formatReply(text) {
    const blocks = [];
    let src = String(text == null ? '' : text).replace(/```([a-zA-Z0-9_-]*)\n([\s\S]*?)```/g, (_, lang, code) => {
      const idx = blocks.length;
      blocks.push(`<pre><code>${escHtml(code.replace(/\n$/, ''))}</code></pre>`);
      return `__WP_CODE_BLOCK_${idx}__`;
    });
    let html = escHtml(src);
    html = html.replace(/^#{1,3}\s+(.+)$/gm, '<h4>$1</h4>');
    html = html.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
    html = html.replace(/(^|\s)_([^_]+)_/g, '$1<em>$2</em>');
    html = html.replace(/`([^`]+)`/g, '<code>$1</code>');
    html = html.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
    html = html.replace(/\n/g, '<br/>');
    blocks.forEach((b, i) => {
      html = html.replace(`__WP_CODE_BLOCK_${i}__`, b);
    });
    return html;
  }

  async function aiFetch(url, opts = {}) {
    const token = localStorage.getItem('auth_token');
    const headers = { 'Content-Type': 'application/json', ...(opts.headers || {}) };
    if (token) headers['Authorization'] = 'Bearer ' + token;
    let res;
    try {
      res = await fetch(url, { ...opts, headers, credentials: 'same-origin' });
    } catch (netErr) {
      throw new Error(`⚠️ Server connect nahi ho paya (${netErr.message}). Please check karein ki 'node server.js' chal raha hai aur page refresh karein.`);
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.message || 'AI request failed.');
    return data;
  }

  function scrollToBottom() {
    bodyEl.scrollTop = bodyEl.scrollHeight;
  }

  function appendMsg(text, isUser, actionMeta = null) {
    const wrap = document.createElement('div');
    wrap.className = 'wp-ai-msg-wrap ' + (isUser ? 'user' : 'bot');

    const bubble = document.createElement('div');
    bubble.className = 'wp-ai-msg ' + (isUser ? 'user' : 'bot');
    bubble.innerHTML = isUser ? escHtml(text).replace(/\n/g, '<br/>') : formatReply(text);
    wrap.appendChild(bubble);

    if (!isUser && text !== 'Thinking...') {
      const meta = document.createElement('div');
      meta.className = 'wp-ai-meta-bar';
      if (actionMeta && actionMeta.tag) {
        const badge = document.createElement('span');
        badge.className = 'wp-ai-action-pill';
        badge.textContent = actionMeta.tag;
        meta.appendChild(badge);
      }
      if (actionMeta && actionMeta.link && actionMeta.link.url) {
        const a = document.createElement('a');
        a.className = 'wp-ai-link-btn';
        a.href = actionMeta.link.url;
        if (/^https?:\/\//i.test(actionMeta.link.url)) {
          a.target = '_blank';
          a.rel = 'noopener noreferrer';
        }
        a.textContent = (actionMeta.link.label || 'Open') + ' →';
        meta.appendChild(a);
      }
      const copyBtn = document.createElement('button');
      copyBtn.type = 'button';
      copyBtn.className = 'wp-ai-copy-btn';
      copyBtn.textContent = '📋 Copy';
      copyBtn.onclick = () => {
        navigator.clipboard?.writeText(text);
        copyBtn.textContent = '✓ Copied';
        setTimeout(() => { copyBtn.textContent = '📋 Copy'; }, 1500);
      };
      meta.appendChild(copyBtn);
      wrap.appendChild(meta);
    }

    bodyEl.appendChild(wrap);
    scrollToBottom();
    return { wrap, bubble };
  }

  async function loadHistory() {
    try {
      const data = await aiFetch('/api/ai/history');
      const rows = data.history || [];
      bodyEl.innerHTML = '';
      if (!rows.length) {
        appendMsg('👋 Hi! Main **WorkPulse AI Agent** hoon. Mujhse ChatGPT ki tarah kuch bhi poochein ya seedha tasks perform karwayein:\n• **💬 WhatsApp:** _"Ankur ko WhatsApp par meeting reminder bhejo"_\n• **✉️ Send Email:** _"rahul@company.com ko meeting reminder mail bhejo"_\n• **📜 Issue Letters:** _"Issue Offer Letter to Ankur salary 60000"_\n• **✅ Tasks & Leaves:** _"Assign task Q4 Audit to Ankur"_ / _"Approve all pending leaves"_\n• **🗓️ Meetings & Punch:** _"Schedule Sprint Sync tomorrow at 3 PM"_ / _"Check me in"_', false);
      } else {
        rows.forEach(r => {
          appendMsg(r.prompt, true);
          appendMsg(r.reply, false);
        });
      }
      const suggs = data.suggestions || [];
      chipsEl.innerHTML = '';
      suggs.forEach(item => {
        const obj = typeof item === 'string' ? { label: item, text: item, send: true } : item;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'wp-ai-chip';
        btn.textContent = obj.label;
        btn.addEventListener('click', () => {
          if (obj.send) {
            askQuestion(obj.text);
          } else {
            inputEl.value = obj.text;
            autoResize();
            inputEl.focus();
          }
        });
        chipsEl.appendChild(btn);
      });
    } catch (err) {
      loadedOnce = false;
      bodyEl.innerHTML = `<div class="wp-ai-msg-wrap bot"><div class="wp-ai-msg bot">${escHtml(err.message)}</div></div>`;
    }
  }

  function autoResize() {
    inputEl.style.height = 'auto';
    inputEl.style.height = Math.min(110, inputEl.scrollHeight) + 'px';
  }

  async function askQuestion(text) {
    const q = String(text || '').trim();
    if (!q) return;
    appendMsg(q, true);
    inputEl.value = '';
    autoResize();
    sendBtn.disabled = true;
    const typingObj = appendMsg('Thinking...', false);

    try {
      const res = await aiFetch('/api/ai/ask', {
        method: 'POST',
        body: JSON.stringify({ question: q })
      });
      typingObj.wrap.remove();
      appendMsg(res.reply || 'Done!', false, res.actionMeta || null);
    } catch (err) {
      typingObj.wrap.remove();
      appendMsg(err.message, false);
    } finally {
      sendBtn.disabled = false;
      inputEl.focus();
    }
  }

  fab.addEventListener('click', () => {
    const opening = !drawer.classList.contains('open');
    drawer.classList.toggle('open', opening);
    if (opening) {
      if (!loadedOnce) { loadedOnce = true; loadHistory(); }
      setTimeout(() => inputEl.focus(), 120);
    }
  });
  document.getElementById('wpAiMaxBtn').addEventListener('click', () => {
    drawer.classList.toggle('max');
  });
  document.getElementById('wpAiCloseBtn').addEventListener('click', () => drawer.classList.remove('open'));
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && drawer.classList.contains('open')) drawer.classList.remove('open');
  });
  document.getElementById('wpAiClearBtn').addEventListener('click', async () => {
    try {
      await aiFetch('/api/ai/history', { method: 'DELETE' });
      loadHistory();
    } catch (_) {}
  });
  inputEl.addEventListener('input', autoResize);
  inputEl.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      askQuestion(inputEl.value);
    }
  });
  formEl.addEventListener('submit', (e) => {
    e.preventDefault();
    askQuestion(inputEl.value);
  });
})();
