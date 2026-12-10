const fs = require('fs');
const path = require('path');

const WA_LOG_FILE = path.join(__dirname, '..', 'data', 'sent_whatsapp.txt');

/**
 * Normalize a phone number into digits with country code (defaults 10-digit numbers to India 91).
 */
function normalizePhone(phone) {
  const digits = String(phone || '').replace(/[^\d]/g, '');
  if (!digits) return '';
  if (digits.length === 10) return '91' + digits;
  if (digits.length === 11 && digits.startsWith('0')) return '91' + digits.slice(1);
  return digits;
}

/**
 * Build a Click-to-Chat / Share wa.me URL (works even without phone number via wa.me/?text=...).
 */
function buildWhatsAppLink(phone, text = '') {
  const num = normalizePhone(phone);
  const encoded = encodeURIComponent(String(text || '').trim());
  if (num) return `https://wa.me/${num}${encoded ? `?text=${encoded}` : ''}`;
  return `https://wa.me/${encoded ? `?text=${encoded}` : ''}`;
}

/**
 * Send WhatsApp message via Meta WhatsApp Cloud API (if configured for company or .env)
 * and always log locally to data/sent_whatsapp.txt + return wa.me link.
 */
async function sendWhatsApp({ company = null, toPhone = '', text = '', context = 'notification' }) {
  const timestamp = new Date().toISOString();
  const cleanPhone = normalizePhone(toPhone);
  const waLink = buildWhatsAppLink(cleanPhone, text);
  const apiToken = (company && company.whatsapp_api_token) || process.env.WHATSAPP_TOKEN || '';
  const phoneId = (company && company.whatsapp_phone_id) || process.env.WHATSAPP_PHONE_ID || '';

  let sentViaCloudApi = false;
  let apiError = null;

  if (apiToken && phoneId && cleanPhone) {
    try {
      const resp = await fetch(`https://graph.facebook.com/v20.0/${encodeURIComponent(phoneId)}/messages`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${apiToken}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          to: cleanPhone,
          type: 'text',
          text: { body: String(text || '').slice(0, 4096) }
        })
      });
      if (resp.ok) {
        sentViaCloudApi = true;
      } else {
        const errData = await resp.json().catch(() => ({}));
        apiError = errData?.error?.message || `HTTP ${resp.status}`;
      }
    } catch (e) {
      apiError = e.message;
    }
  }

  try {
    await fs.promises.mkdir(path.dirname(WA_LOG_FILE), { recursive: true });
    const entry = [
      '==================================================',
      `DATE:    ${timestamp}`,
      `CONTEXT: ${context}`,
      `TO:      ${cleanPhone || 'UNSPECIFIED (Share Link)'}`,
      `STATUS:  ${sentViaCloudApi ? 'SENT_VIA_CLOUD_API' : 'LOGGED_FOR_WHATSAPP'}`,
      apiError ? `API_ERR: ${apiError}` : null,
      `WA_LINK: ${waLink}`,
      `TEXT:\n${text}`,
      '==================================================\n\n'
    ].filter(Boolean).join('\n');
    await fs.promises.appendFile(WA_LOG_FILE, entry, 'utf8');
  } catch (_) {}

  return {
    success: true,
    sentViaCloudApi,
    apiError,
    toPhone: cleanPhone || null,
    waLink,
    logFile: 'data/sent_whatsapp.txt',
    message: sentViaCloudApi
      ? `WhatsApp message sent via Cloud API to +${cleanPhone}.`
      : `WhatsApp message prepared${cleanPhone ? ` for +${cleanPhone}` : ''} (Logged in data/sent_whatsapp.txt).`
  };
}

/**
 * Helper to look up company WhatsApp config + employee phone and dispatch automated HR alert.
 */
async function dispatchEmployeeWhatsAppAlert(pool, companyId, employeeId, text, context = 'hr_alert') {
  try {
    const cid = companyId || 1;
    const [[comp]] = await pool.query(
      'SELECT id, name, whatsapp_number, whatsapp_api_token, whatsapp_phone_id, whatsapp_auto_alerts FROM companies WHERE id = ?',
      [cid]
    );
    if (comp && comp.whatsapp_auto_alerts === 0) return null;
    const [[emp]] = await pool.query(
      'SELECT id, full_name, phone FROM employees WHERE id = ? AND company_id = ?',
      [employeeId, cid]
    );
    if (!emp || !emp.phone) return null;
    return await sendWhatsApp({ company: comp || null, toPhone: emp.phone, text, context });
  } catch (_) {
    return null;
  }
}

module.exports = {
  normalizePhone,
  buildWhatsAppLink,
  sendWhatsApp,
  dispatchEmployeeWhatsAppAlert,
  WA_LOG_FILE
};
