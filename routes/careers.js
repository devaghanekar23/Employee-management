const express = require('express');
const path = require('path');
const fs = require('fs');
const { getPool } = require('../config/db');
const { sendEmail } = require('../utils/mailer');

const router = express.Router();
const RESUME_DIR = path.join(__dirname, '..', 'public', 'uploads', 'resumes');
const ALLOWED_EXT = new Set(['.pdf', '.doc', '.docx', '.png', '.jpg', '.jpeg']);

async function resolvePublicCompany(pool, rawCode) {
  const code = String(rawCode || '').trim().toUpperCase();
  if (code) {
    const [[comp]] = await pool.query(
      'SELECT id, company_code, name, slug, industry, status, logo_url, whatsapp_number FROM companies WHERE UPPER(company_code) = ? OR UPPER(slug) = ? LIMIT 1',
      [code, code]
    );
    return comp || null;
  }
  const [[defComp]] = await pool.query(
    'SELECT id, company_code, name, slug, industry, status, logo_url, whatsapp_number FROM companies WHERE id = 1 LIMIT 1'
  );
  return defComp || null;
}

async function saveResumeFile(resumeObj) {
  if (!resumeObj || !resumeObj.base64) return { url: null, name: null };
  const origName = path.basename(String(resumeObj.name || 'resume.pdf')).replace(/[^a-zA-Z0-9._-]/g, '_');
  const parsedExt = path.extname(origName).toLowerCase();
  const ext = ALLOWED_EXT.has(parsedExt) ? parsedExt : '.pdf';
  const match = String(resumeObj.base64).match(/^data:([^;]+);base64,(.+)$/);
  const buffer = Buffer.from(match ? match[2] : resumeObj.base64, 'base64');
  if (buffer.length > 5 * 1024 * 1024) {
    throw new Error('Resume file exceeds 5MB limit.');
  }
  await fs.promises.mkdir(RESUME_DIR, { recursive: true });
  const fileName = `res_${Date.now()}_${Math.random().toString(36).slice(2, 7)}${ext}`;
  await fs.promises.writeFile(path.join(RESUME_DIR, fileName), buffer);
  return { url: `/uploads/resumes/${fileName}`, name: origName };
}

// GET /api/careers/jobs?company=CODE
router.get('/jobs', async (req, res) => {
  try {
    const pool = getPool();
    const company = await resolvePublicCompany(pool, req.query.company || '');
    if (!company) {
      return res.status(404).json({ message: 'Company careers page not found. Check the company code.' });
    }
    if (company.status === 'Suspended') {
      return res.status(403).json({ message: 'This company careers portal is currently paused.' });
    }

    const [jobs] = await pool.query(
      `SELECT id, title, department, employment_type, location, openings, description, created_at
       FROM job_openings
       WHERE company_id = ? AND status = 'Open'
       ORDER BY id DESC`,
      [company.id]
    );

    res.json({
      company: {
        id: company.id,
        company_code: company.company_code,
        name: company.name,
        industry: company.industry,
        logo_url: company.logo_url || null,
        has_whatsapp: Boolean(company.whatsapp_number)
      },
      jobs
    });
  } catch (err) {
    console.error('Careers jobs error:', err);
    res.status(500).json({ message: 'Could not load open positions.' });
  }
});

// POST /api/careers/apply (Public Candidate Self-Apply with Resume Upload)
router.post('/apply', async (req, res) => {
  try {
    const {
      company_code = '',
      job_id,
      full_name = '',
      email = '',
      phone = '',
      experience = '1-3 yrs',
      portfolio_url = '',
      cover_note = '',
      resume = null
    } = req.body;

    const cleanName = String(full_name).trim();
    const cleanEmail = String(email).trim().toLowerCase();
    if (!job_id || cleanName.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return res.status(400).json({ message: 'Job selection, full name, and valid email are required.' });
    }

    const pool = getPool();
    const company = await resolvePublicCompany(pool, company_code);
    if (!company) return res.status(404).json({ message: 'Company workspace not found.' });
    if (company.status === 'Suspended') return res.status(403).json({ message: 'This company is not accepting applications right now.' });

    const [[job]] = await pool.query(
      "SELECT id, title, department FROM job_openings WHERE id = ? AND company_id = ? AND status = 'Open'",
      [job_id, company.id]
    );
    if (!job) {
      return res.status(404).json({ message: 'This job opening is closed or unavailable.' });
    }

    const [dup] = await pool.query(
      'SELECT id FROM candidates WHERE company_id = ? AND job_id = ? AND LOWER(email) = ? LIMIT 1',
      [company.id, job.id, cleanEmail]
    );
    if (dup.length) {
      return res.status(409).json({ message: 'You have already applied for this role with this email address.' });
    }

    const savedResume = await saveResumeFile(resume);
    const safePortfolio = /^https?:\/\//i.test(String(portfolio_url).trim()) ? String(portfolio_url).trim().slice(0, 290) : null;

    const [ins] = await pool.query(
      `INSERT INTO candidates (company_id, job_id, full_name, email, phone, experience, resume_url, resume_name, portfolio_url, source, stage, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Careers Portal', 'Applied', ?)`,
      [
        company.id,
        job.id,
        cleanName,
        cleanEmail,
        String(phone || '').trim() || null,
        String(experience || '1-3 yrs').trim(),
        savedResume.url,
        savedResume.name,
        safePortfolio,
        String(cover_note || '').trim() || null
      ]
    );

    // Notify Admin/HR in audit log + send confirmation email
    await pool.query(
      `INSERT INTO audit_logs (company_id, actor_user_id, actor_name, actor_role, action, entity_type, entity_id, details)
       VALUES (?, NULL, ?, 'candidate', 'CAREERS_APPLY', 'candidate', ?, ?)`,
      [company.id, cleanName, String(ins.insertId), `Applied via Careers Portal for ${job.title} (${job.department})`]
    ).catch(() => {});

    await sendEmail({
      to: cleanEmail,
      subject: `Application Received — ${job.title} at ${company.name}`,
      text: `Hi ${cleanName},\n\nThank you for applying for "${job.title}" (${job.department}) at ${company.name}.\nOur HR team has received your application (Ref #${ins.insertId}) and will review it shortly.\n\nBest regards,\nHiring Team — ${company.name}`
    }).catch(() => {});

    res.status(201).json({
      message: `Application submitted for "${job.title}" at ${company.name}!`,
      application_id: ins.insertId
    });
  } catch (err) {
    console.error('Careers apply error:', err);
    res.status(500).json({ message: err.message || 'Could not submit application.' });
  }
});

module.exports = router;
