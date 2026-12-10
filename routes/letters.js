const express = require('express');
const { getPool } = require('../config/db');
const { requireAuth } = require('../utils/auth');
const { logAudit } = require('../utils/audit');
const { dispatchEmployeeWhatsAppAlert } = require('../utils/whatsapp');

const router = express.Router();
router.use(requireAuth());

const isPriv = (req) => ['admin', 'hr', 'super_admin'].includes(req.user.role);

async function resolveMyEmpId(pool, req) {
  const cid = req.user.company_id || 1;
  if (req.user.employee_id) return req.user.employee_id;
  if (req.user.email) {
    const [[row]] = await pool.query(
      'SELECT id FROM employees WHERE company_id = ? AND LOWER(email) = ? LIMIT 1',
      [cid, String(req.user.email).toLowerCase()]
    );
    if (row) return row.id;
  }
  return null;
}

function buildDefaultBody(letterType, emp, companyName, opts = {}) {
  const name = emp.full_name;
  const role = opts.new_designation || emp.designation || 'Software Engineer';
  const dept = emp.department || 'Operations';
  const salary = Number(opts.new_salary || emp.salary || 0).toLocaleString('en-IN');
  const effDate = opts.effective_date || new Date().toISOString().slice(0, 10);
  const joinDate = emp.joining_date ? String(emp.joining_date).slice(0, 10) : effDate;

  if (letterType === 'Increment Letter') {
    return `Dear ${name},\n\nWe are pleased to appreciate your dedication and valuable contributions to ${companyName}. In recognition of your performance, management is delighted to revise your compensation and role details effective ${effDate}:\n\n• Designation: ${role} (${dept})\n• Revised Monthly Gross Compensation: ₹${salary}\n\nAll other terms and conditions of your employment remain unchanged. We look forward to your continued success with us.\n\nWarm regards,\nHuman Resources — ${companyName}`;
  }
  if (letterType === 'Experience Letter' || letterType === 'Relieving Letter') {
    return `TO WHOMSOEVER IT MAY CONCERN\n\nThis is to certify that ${name} (Employee ID: ${emp.emp_code}) was employed with ${companyName} in the ${dept} department as ${emp.designation}, from ${joinDate} to ${effDate}.\n\nDuring this tenure, ${name} demonstrated strong professionalism, integrity, and dedication to assigned responsibilities. We wish them every success in future endeavors.\n\nAuthorized Signatory,\n${companyName}`;
  }
  if (letterType === 'Bonafide Letter') {
    return `TO WHOMSOEVER IT MAY CONCERN\n\nThis is to certify that ${name} (Employee ID: ${emp.emp_code}) is a bonafide full-time employee working with ${companyName} as ${emp.designation} in the ${dept} department since ${joinDate}.\n\nThis certificate is issued on request for official verification purposes.\n\nAuthorized Signatory,\n${companyName}`;
  }
  // Offer Letter default
  return `Dear ${name},\n\nWe are delighted to offer you the position of ${role} in the ${dept} department at ${companyName}, effective ${effDate}.\n\n• Employee Code: ${emp.emp_code}\n• Monthly Gross Compensation: ₹${salary}\n• Work Location / Mode: Full-Time Employment\n\nPlease sign digitally below to confirm acceptance of this Offer Letter and welcome to the ${companyName} team!\n\nSincerely,\nHuman Resources — ${companyName}`;
}

// GET /api/letters
router.get('/', async (req, res) => {
  try {
    const pool = getPool();
    const cid = req.user.company_id || 1;
    const myEmpId = await resolveMyEmpId(pool, req);

    let sql = `
      SELECT l.*, e.full_name AS employee_name, e.emp_code, e.department, e.designation, e.email AS employee_email, e.phone AS employee_phone,
             c.name AS company_name, c.company_code, c.logo_url AS company_logo
      FROM hr_letters l
      JOIN employees e ON l.employee_id = e.id AND e.company_id = l.company_id
      JOIN companies c ON l.company_id = c.id
      WHERE l.company_id = ?`;
    const params = [cid];
    if (!isPriv(req)) {
      if (!myEmpId) return res.json({ letters: [] });
      sql += ' AND l.employee_id = ?';
      params.push(myEmpId);
    }
    sql += ' ORDER BY l.id DESC';
    const [letters] = await pool.query(sql, params);
    res.json({ letters });
  } catch (err) {
    res.status(500).json({ message: 'Could not load HR letters.' });
  }
});

// GET /api/letters/template/:employee_id?type=Offer%20Letter
router.get('/template/:employee_id', requireAuth(['admin', 'hr', 'super_admin']), async (req, res) => {
  try {
    const pool = getPool();
    const cid = req.user.company_id || 1;
    const [[emp]] = await pool.query(
      'SELECT id, emp_code, full_name, department, designation, salary, joining_date FROM employees WHERE id = ? AND company_id = ?',
      [req.params.employee_id, cid]
    );
    if (!emp) return res.status(404).json({ message: 'Employee not found.' });

    const letterType = String(req.query.type || 'Offer Letter');
    const companyName = req.user.company_name || 'Organization';
    const refNo = `${req.user.company_code || 'COMP'}-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
    const bodyText = buildDefaultBody(letterType, emp, companyName, {});

    res.json({
      employee: emp,
      reference_no: refNo,
      title: `${letterType} — ${emp.full_name}`,
      body_text: bodyText,
      company: {
        name: companyName,
        code: req.user.company_code || 'COMP01',
        logo_url: req.user.company_logo || null
      }
    });
  } catch (err) {
    res.status(500).json({ message: 'Could not prepare letter template.' });
  }
});

// POST /api/letters (Issue a new Digital Letter with HR Signature)
router.post('/', requireAuth(['admin', 'hr', 'super_admin']), async (req, res) => {
  try {
    const {
      employee_id,
      letter_type = 'Offer Letter',
      title = '',
      reference_no = '',
      effective_date = null,
      new_salary = null,
      new_designation = '',
      body_text = '',
      hr_signature_data = null,
      apply_increment = false
    } = req.body;

    if (!employee_id || !body_text.trim()) {
      return res.status(400).json({ message: 'Employee and letter content are required.' });
    }
    const validTypes = ['Offer Letter', 'Increment Letter', 'Experience Letter', 'Relieving Letter', 'Bonafide Letter'];
    const cleanType = validTypes.includes(letter_type) ? letter_type : 'Offer Letter';

    const pool = getPool();
    const cid = req.user.company_id || 1;
    const [[emp]] = await pool.query('SELECT * FROM employees WHERE id = ? AND company_id = ?', [employee_id, cid]);
    if (!emp) return res.status(404).json({ message: 'Employee not found in company.' });

    const ref = (reference_no || '').trim() || `${req.user.company_code || 'COMP'}-${Date.now().toString().slice(-5)}`;
    const signerName = req.user.full_name || (req.user.role === 'admin' ? 'Company Admin' : 'HR Manager');
    const finalTitle = (title || '').trim() || `${cleanType} — ${emp.full_name}`;

    const [ins] = await pool.query(
      `INSERT INTO hr_letters
        (company_id, employee_id, letter_type, title, reference_no, effective_date, new_salary, new_designation,
         body_text, hr_signature_data, hr_signer_name, status, created_by_user_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Issued', ?)`,
      [
        cid, employee_id, cleanType, finalTitle, ref,
        effective_date || null,
        new_salary ? Number(new_salary) : null,
        (new_designation || '').trim() || null,
        body_text.trim(),
        hr_signature_data || null,
        signerName,
        req.user.id
      ]
    );

    // Optionally update employee's salary / designation on Increment / Offer Letter
    if (apply_increment && (new_salary || new_designation)) {
      await pool.query(
        'UPDATE employees SET salary = COALESCE(?, salary), designation = COALESCE(?, designation) WHERE id = ? AND company_id = ?',
        [new_salary ? Number(new_salary) : null, (new_designation || '').trim() || null, employee_id, cid]
      );
    }

    await pool.query(
      "INSERT INTO notifications (company_id, employee_id, title, message, type, link_url) VALUES (?, ?, ?, ?, 'info', '/hr-suite?tab=letters')",
      [cid, employee_id, `📜 New ${cleanType} Issued`, `${signerName} issued "${finalTitle}" (${ref}). Review and E-Sign in HR Suite → Digital Letters.`]
    ).catch(() => {});

    await dispatchEmployeeWhatsAppAlert(
      pool,
      cid,
      employee_id,
      `📜 *New ${cleanType} Issued*\nHi ${emp.full_name}, ${signerName} has issued "${finalTitle}" (Ref: ${ref}). Please review and E-Sign in WorkPulse → HR Suite → Digital Letters.`,
      'hr_letter_issued'
    ).catch(() => {});

    await logAudit(pool, req, { action: 'ISSUE_HR_LETTER', entityType: 'hr_letter', entityId: ins.insertId, details: `${cleanType} for ${emp.full_name} (${ref})` });
    res.status(201).json({ message: `${cleanType} issued to ${emp.full_name}!`, id: ins.insertId });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Could not issue letter.' });
  }
});

// PUT /api/letters/:id/sign (Employee E-Signature Acceptance)
router.put('/:id/sign', async (req, res) => {
  try {
    const { signature_data = '' } = req.body;
    if (!signature_data || !String(signature_data).startsWith('data:image/')) {
      return res.status(400).json({ message: 'Please draw your signature before submitting.' });
    }
    const pool = getPool();
    const cid = req.user.company_id || 1;
    const [[letter]] = await pool.query('SELECT * FROM hr_letters WHERE id = ? AND company_id = ?', [req.params.id, cid]);
    if (!letter) return res.status(404).json({ message: 'Letter not found.' });

    const myEmpId = await resolveMyEmpId(pool, req);
    if (!isPriv(req) && Number(letter.employee_id) !== Number(myEmpId)) {
      return res.status(403).json({ message: 'You can only sign letters issued to you.' });
    }

    await pool.query(
      "UPDATE hr_letters SET emp_signature_data = ?, emp_signed_at = NOW(), status = 'Signed' WHERE id = ? AND company_id = ?",
      [signature_data, letter.id, cid]
    );
    await logAudit(pool, req, { action: 'SIGN_HR_LETTER', entityType: 'hr_letter', entityId: letter.id, details: `Digitally signed ${letter.reference_no}` });
    res.json({ message: 'Letter digitally signed & recorded!' });
  } catch (err) {
    res.status(500).json({ message: 'Could not save signature.' });
  }
});

// DELETE /api/letters/:id
router.delete('/:id', requireAuth(['admin', 'hr', 'super_admin']), async (req, res) => {
  try {
    const pool = getPool();
    await pool.query('DELETE FROM hr_letters WHERE id = ? AND company_id = ?', [req.params.id, req.user.company_id || 1]);
    res.json({ message: 'Letter deleted.' });
  } catch (err) {
    res.status(500).json({ message: 'Could not delete letter.' });
  }
});

module.exports = router;
