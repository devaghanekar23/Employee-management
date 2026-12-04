const express = require('express');
const { getPool } = require('../config/db');
const { requireAuth } = require('../utils/auth');
const { sendEmail } = require('../utils/mailer');
const { logAudit } = require('../utils/audit');
const chatRealtime = require('../utils/chatRealtime');

const router = express.Router();
router.use(requireAuth());

const isPriv = (req) => ['admin', 'hr', 'super_admin'].includes(req.user.role);

function localDateStr(offsetDays = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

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

async function gatherCompanyContext(pool, req) {
  const cid = req.user.company_id || 1;
  const companyName = req.user.company_name || 'Your Company';
  const companyCode = req.user.company_code || 'COMP01';
  const myEmpId = await resolveMyEmpId(pool, req);

  const [employees] = await pool.query(
    "SELECT id, emp_code, full_name, email, department, designation, salary, joining_date, status FROM employees WHERE company_id = ? AND status IN ('Active', 'Probation') ORDER BY full_name ASC",
    [cid]
  );
  const [holidays] = await pool.query(
    'SELECT title, holiday_date, holiday_type FROM company_holidays WHERE company_id = ? AND holiday_date >= CURDATE() ORDER BY holiday_date ASC LIMIT 6',
    [cid]
  );
  const [policies] = await pool.query(
    'SELECT title, category, summary FROM company_policies WHERE company_id = ? ORDER BY id DESC LIMIT 6',
    [cid]
  );

  const base = { cid, companyName, companyCode, employees, holidays, policies, myEmpId, isPrivileged: isPriv(req) };

  if (!isPriv(req) && myEmpId) {
    const emp = employees.find(e => e.id === myEmpId) || { id: myEmpId, full_name: req.user.full_name || 'Employee' };
    const [[leaveRow]] = await pool.query(
      `SELECT COALESCE(SUM(CASE WHEN status = 'Approved' THEN days ELSE 0 END), 0) AS used_days,
              COALESCE(SUM(CASE WHEN status = 'Pending' THEN days ELSE 0 END), 0) AS pending_days
       FROM leaves WHERE company_id = ? AND employee_id = ? AND YEAR(start_date) = YEAR(CURDATE())`,
      [cid, myEmpId]
    );
    const [[payslip]] = await pool.query(
      'SELECT month, gross_salary, net_salary, status FROM payroll WHERE company_id = ? AND employee_id = ? ORDER BY month DESC LIMIT 1',
      [cid, myEmpId]
    );
    const [[attToday]] = await pool.query(
      'SELECT status, check_in_time, check_out_time, work_hours FROM attendance WHERE company_id = ? AND employee_id = ? AND date = CURDATE()',
      [cid, myEmpId]
    );
    const [myTasks] = await pool.query(
      "SELECT title, priority, status, due_date FROM tasks WHERE company_id = ? AND assigned_to_emp_id = ? AND status != 'Done' ORDER BY due_date ASC LIMIT 6",
      [cid, myEmpId]
    );
    const [[letterStats]] = await pool.query(
      "SELECT COUNT(*) AS total, COALESCE(SUM(CASE WHEN status = 'Issued' THEN 1 ELSE 0 END), 0) AS unsigned_cnt FROM hr_letters WHERE company_id = ? AND employee_id = ?",
      [cid, myEmpId]
    );
    const used = Number(leaveRow?.used_days || 0);
    return {
      ...base,
      mode: 'employee',
      employee: emp,
      leaves: { allowance: 18, used, remaining: Math.max(0, 18 - used), pending: Number(leaveRow?.pending_days || 0) },
      payslip: payslip || null,
      attendanceToday: attToday || null,
      tasks: myTasks,
      letters: { total: Number(letterStats?.total || 0), unsigned: Number(letterStats?.unsigned_cnt || 0) }
    };
  }

  const [[empAgg]] = await pool.query(
    `SELECT COUNT(*) AS total,
            COALESCE(SUM(CASE WHEN status = 'Active' THEN 1 ELSE 0 END), 0) AS active_cnt,
            COALESCE(SUM(salary), 0) AS monthly_gross
     FROM employees WHERE company_id = ?`,
    [cid]
  );
  const [[pendingLeaves]] = await pool.query("SELECT COUNT(*) AS cnt FROM leaves WHERE company_id = ? AND status = 'Pending'", [cid]);
  const [[pendingExpenses]] = await pool.query("SELECT COUNT(*) AS cnt, COALESCE(SUM(amount),0) AS amt FROM expenses WHERE company_id = ? AND status = 'Pending'", [cid]);
  const [[openTickets]] = await pool.query("SELECT COUNT(*) AS cnt FROM support_tickets WHERE company_id = ? AND status IN ('Open','In Progress')", [cid]);
  const [[todayPresent]] = await pool.query("SELECT COUNT(*) AS cnt FROM attendance WHERE company_id = ? AND date = CURDATE() AND status IN ('Present','Half Day')", [cid]);
  const [deptRows] = await pool.query(
    "SELECT department, COUNT(*) AS cnt FROM employees WHERE company_id = ? AND status IN ('Active','Probation') GROUP BY department ORDER BY cnt DESC LIMIT 6",
    [cid]
  );

  return {
    ...base,
    mode: 'admin',
    headcount: Number(empAgg?.total || 0),
    activeCount: Number(empAgg?.active_cnt || 0),
    monthlyGross: Number(empAgg?.monthly_gross || 0),
    todayPresent: Number(todayPresent?.cnt || 0),
    pendingLeaves: Number(pendingLeaves?.cnt || 0),
    pendingExpenses: { count: Number(pendingExpenses?.cnt || 0), amount: Number(pendingExpenses?.amt || 0) },
    openTickets: Number(openTickets?.cnt || 0),
    departments: deptRows
  };
}

function findEmployeeInText(text, employees) {
  const low = String(text || '').toLowerCase();
  const emailMatch = low.match(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/);
  if (emailMatch) {
    const byEmail = employees.find(e => String(e.email || '').toLowerCase() === emailMatch[0]);
    if (byEmail) return byEmail;
  }
  const codeMatch = low.match(/\b(emp\d+)\b/i);
  if (codeMatch) {
    const byCode = employees.find(e => String(e.emp_code || '').toLowerCase() === codeMatch[1].toLowerCase());
    if (byCode) return byCode;
  }
  // Exact full_name match first, then first/last name token match
  for (const e of employees) {
    if (e.full_name && low.includes(e.full_name.toLowerCase())) return e;
  }
  for (const e of employees) {
    const parts = String(e.full_name || '').toLowerCase().split(/\s+/).filter(p => p.length >= 3);
    if (parts.some(p => new RegExp(`\\b${p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(low))) return e;
  }
  return null;
}

function extractDateFromText(text, fallbackDays = 0) {
  const iso = String(text || '').match(/\b(20\d{2}-\d{2}-\d{2})\b/);
  if (iso) return iso[1];
  const low = String(text || '').toLowerCase();
  if (/\b(tomorrow|kal)\b/.test(low)) return localDateStr(1);
  if (/\b(today|aaj)\b/.test(low)) return localDateStr(0);
  return localDateStr(fallbackDays);
}

function extractTimeRange(text) {
  const tMatches = [...String(text || '').matchAll(/\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\b/gi)];
  const times = [];
  for (const m of tMatches) {
    let h = parseInt(m[1], 10);
    const min = m[2] ? parseInt(m[2], 10) : 0;
    const ap = (m[3] || '').toLowerCase();
    if (!m[2] && !ap) continue; // skip random numbers that aren't times
    if (ap === 'pm' && h < 12) h += 12;
    if (ap === 'am' && h === 12) h = 0;
    if (h >= 0 && h <= 23 && min >= 0 && min <= 59) {
      times.push(`${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`);
    }
  }
  if (times.length >= 2) return { start: times[0], end: times[1] };
  if (times.length === 1) {
    const startH = parseInt(times[0].slice(0, 2), 10);
    const endH = Math.min(23, startH + 1);
    return { start: times[0], end: `${String(endH).padStart(2, '0')}:${times[0].slice(3)}` };
  }
  return { start: '11:00', end: '12:00' };
}

function extractSalaryFromText(text) {
  const m = String(text || '').match(/(?:salary|ctc|package|pay|rupees|rs|₹)\s*(?:of|is|:|=|at)?\s*₹?\s*(\d[\d,]*)(k)?/i);
  if (!m) return null;
  let n = Number(m[1].replace(/,/g, ''));
  if (m[2] && m[2].toLowerCase() === 'k') n *= 1000;
  return n > 0 ? n : null;
}

function buildLetterBody(letterType, emp, companyName, salary, desig, effDate) {
  const role = desig || emp.designation || 'Software Engineer';
  const salStr = Number(salary || emp.salary || 0).toLocaleString('en-IN');
  const joinStr = emp.joining_date ? String(emp.joining_date).slice(0, 10) : effDate;
  if (letterType === 'Increment Letter') {
    return `Dear ${emp.full_name},\n\nWe are pleased to appreciate your dedication and contributions to ${companyName}. Effective ${effDate}, your revised compensation & role details are:\n\n• Designation: ${role} (${emp.department})\n• Revised Monthly Gross Compensation: ₹${salStr}\n\nWarm regards,\nHuman Resources — ${companyName}`;
  }
  if (letterType === 'Experience Letter' || letterType === 'Relieving Letter') {
    return `TO WHOMSOEVER IT MAY CONCERN\n\nThis certifies that ${emp.full_name} (${emp.emp_code}) worked with ${companyName} in ${emp.department} as ${emp.designation} from ${joinStr} to ${effDate}.\n\nWe wish them great success ahead.\n\nAuthorized Signatory,\n${companyName}`;
  }
  if (letterType === 'Bonafide Letter') {
    return `TO WHOMSOEVER IT MAY CONCERN\n\nThis certifies that ${emp.full_name} (${emp.emp_code}) is a bonafide employee of ${companyName} working as ${emp.designation} (${emp.department}) since ${joinStr}.\n\nAuthorized Signatory,\n${companyName}`;
  }
  return `Dear ${emp.full_name},\n\nWe are delighted to offer you the position of ${role} in the ${emp.department} department at ${companyName}, effective ${effDate}.\n\n• Employee Code: ${emp.emp_code}\n• Monthly Gross Compensation: ₹${salStr}\n\nPlease digitally sign below to accept this Offer Letter!\n\nSincerely,\nHuman Resources — ${companyName}`;
}

/* ==================== ACTION EXECUTOR ENGINE ==================== */
async function executeAiAction(action, params = {}, pool, req, ctx, history = []) {
  const cid = ctx.cid;
  const senderName = req.user.full_name || req.user.username || (req.user.role === 'admin' ? 'Company Admin' : 'Team Member');

  if (action === 'send_email') {
    let to = String(params.to || '').trim();
    if (!to && params.employee_name) {
      const match = findEmployeeInText(params.employee_name, ctx.employees);
      if (match) to = match.email;
    }
    if (!to || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) {
      return { ok: false, message: 'Email bhejne ke liye valid recipient email address chahiye (jaise: *"rahul@company.com ko meeting reminder mail bhejo"*).' };
    }
    let subject = String(params.subject || '').trim() || `Message from ${senderName} — ${ctx.companyName}`;
    let body = String(params.body || '').trim();
    if (!body && history.length) {
      const prevBot = [...history].reverse().find(h => h.reply && h.reply.length > 30);
      if (prevBot) body = prevBot.reply.replace(/\*\*/g, '');
    }
    if (!body) {
      body = `Hello,\n\nThis is a quick message sent via ${ctx.companyName} WorkPulse AI on behalf of ${senderName}.\n\nBest regards,\n${senderName}\n${ctx.companyName}`;
    }
    const mailRes = await sendEmail({
      to,
      subject,
      text: body,
      html: `<div style="font-family:Arial,sans-serif;line-height:1.6;color:#0f172a"><p>${body.replace(/\n/g, '<br/>')}</p><hr style="border:none;border-top:1px solid #e2e8f0;margin:16px 0"/><small style="color:#64748b">Sent via ${ctx.companyName} · WorkPulse SaaS</small></div>`
    });
    await logAudit(pool, req, { action: 'AI_SEND_EMAIL', entityType: 'email', entityId: to, details: subject });
    return {
      ok: true,
      actionTag: '✉️ Email Dispatched',
      link: null,
      message: mailRes.sentViaRealSmtp
        ? `✉️ **Email successfully sent via SMTP!**\n• **To:** ${to}\n• **Subject:** ${subject}`
        : `✉️ **Email dispatched & recorded locally!**\n• **To:** ${to}\n• **Subject:** ${subject}\n• **Status:** Saved in \`data/sent_emails.txt\` *(live inbox delivery ke liye \`.env\` mein SMTP credentials configure karein)*`
    };
  }

  if (action === 'issue_letter') {
    if (!ctx.isPrivileged) {
      return { ok: false, message: '🔒 Digital Offer/Increment/Experience Letters sirf **Admin ya HR** issue kar sakte hain.' };
    }
    const emp = params.employee_id
      ? ctx.employees.find(e => e.id === Number(params.employee_id))
      : findEmployeeInText(`${params.employee_name || ''} ${params.raw_prompt || ''}`, ctx.employees);
    if (!emp) {
      const names = ctx.employees.slice(0, 5).map(e => e.full_name).join(', ') || 'No active employees';
      return { ok: false, message: `Kis employee ke liye letter issue karna hai? Active employees: **${names}**` };
    }
    const validTypes = ['Offer Letter', 'Increment Letter', 'Experience Letter', 'Relieving Letter', 'Bonafide Letter'];
    const letterType = validTypes.find(t => t.toLowerCase() === String(params.letter_type || '').toLowerCase()) || 'Offer Letter';
    const effDate = params.effective_date || localDateStr(0);
    const newSalary = params.salary ? Number(params.salary) : null;
    const newDesig = params.designation ? String(params.designation).trim() : '';
    const refNo = `${ctx.companyCode}-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
    const title = `${letterType} — ${emp.full_name}`;
    const bodyText = String(params.body_text || '').trim() || buildLetterBody(letterType, emp, ctx.companyName, newSalary, newDesig, effDate);

    const [ins] = await pool.query(
      `INSERT INTO hr_letters (company_id, employee_id, letter_type, title, reference_no, effective_date, new_salary, new_designation, body_text, hr_signer_name, status, created_by_user_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Issued', ?)`,
      [cid, emp.id, letterType, title, refNo, effDate, newSalary, newDesig || null, bodyText, senderName, req.user.id]
    );
    if (params.apply_increment && (newSalary || newDesig)) {
      await pool.query(
        'UPDATE employees SET salary = COALESCE(?, salary), designation = COALESCE(?, designation) WHERE id = ? AND company_id = ?',
        [newSalary, newDesig || null, emp.id, cid]
      );
    }
    await pool.query(
      "INSERT INTO notifications (company_id, employee_id, title, message, type, link_url) VALUES (?, ?, ?, ?, 'info', '/hr-suite?tab=letters')",
      [cid, emp.id, `📜 New ${letterType} Issued`, `${senderName} issued "${title}" (${refNo}). View & E-Sign in HR Suite.`]
    ).catch(() => {});
    if (emp.email) {
      await sendEmail({
        to: emp.email,
        subject: `${letterType} Issued — ${ctx.companyName} (${refNo})`,
        text: bodyText
      }).catch(() => {});
    }
    await logAudit(pool, req, { action: 'AI_ISSUE_LETTER', entityType: 'hr_letter', entityId: ins.insertId, details: `${title} (${refNo})` });
    return {
      ok: true,
      actionTag: `📜 ${letterType} Issued`,
      link: { label: 'Open Digital Letters & PDF', url: '/hr-suite?tab=letters' },
      message: `📜 **${letterType} successfully generated & issued!**\n• **Employee:** ${emp.full_name} (${emp.emp_code})\n• **Ref No:** \`${refNo}\`${newSalary ? `\n• **Salary:** ₹${newSalary.toLocaleString('en-IN')}` : ''}\n• **Email & Notification:** Sent to ${emp.email}`
    };
  }

  if (action === 'create_task') {
    if (!ctx.isPrivileged) {
      return { ok: false, message: '🔒 Team tasks assign karne ka access sirf **Admin ya HR** ke paas hai.' };
    }
    const title = String(params.title || '').trim();
    if (!title) return { ok: false, message: 'Task title batayein (jaise: *"Assign task Q4 Report to Ankur"*).' };
    const emp = params.employee_id
      ? ctx.employees.find(e => e.id === Number(params.employee_id))
      : findEmployeeInText(`${params.employee_name || ''} ${params.raw_prompt || ''}`, ctx.employees);
    const priority = ['Low', 'Medium', 'High', 'Urgent'].includes(params.priority) ? params.priority : 'Medium';
    const dueDate = params.due_date || null;
    const [ins] = await pool.query(
      "INSERT INTO tasks (company_id, title, project_name, assigned_to_emp_id, assigned_by_user_id, priority, status, due_date) VALUES (?, ?, ?, ?, ?, ?, 'Pending', ?)",
      [cid, title, params.project_name || 'General', emp ? emp.id : null, req.user.id, priority, dueDate]
    );
    if (emp) {
      await pool.query(
        "INSERT INTO notifications (company_id, employee_id, title, message, type, link_url) VALUES (?, ?, ?, ?, 'info', '/operations?tab=tasks')",
        [cid, emp.id, `📌 New Task: ${title}`, `${senderName} assigned you "${title}" (${priority}).`]
      ).catch(() => {});
    }
    await logAudit(pool, req, { action: 'AI_CREATE_TASK', entityType: 'task', entityId: ins.insertId, details: title });
    return {
      ok: true,
      actionTag: '✅ Task Created',
      link: { label: 'View Tasks Board', url: '/operations?tab=tasks' },
      message: `✅ **Task created!**\n• **Task:** ${title}\n• **Assigned To:** ${emp ? `${emp.full_name} (${emp.emp_code})` : 'Unassigned'}\n• **Priority:** ${priority}${dueDate ? `\n• **Due Date:** ${dueDate}` : ''}`
    };
  }

  if (action === 'apply_leave') {
    if (!ctx.myEmpId) return { ok: false, message: 'Leave apply karne ke liye aapka account employee profile se linked hona chahiye.' };
    const leaveType = ['Casual Leave', 'Sick Leave', 'Paid Leave', 'Unpaid Leave'].includes(params.leave_type) ? params.leave_type : 'Casual Leave';
    const startDate = params.start_date || localDateStr(1);
    const endDate = params.end_date || startDate;
    const days = Math.max(1, Math.round((new Date(endDate) - new Date(startDate)) / 86400000) + 1);
    const reason = String(params.reason || 'Personal leave via AI Copilot').trim();
    const [ins] = await pool.query(
      "INSERT INTO leaves (company_id, employee_id, leave_type, start_date, end_date, days, reason, status) VALUES (?, ?, ?, ?, ?, ?, ?, 'Pending')",
      [cid, ctx.myEmpId, leaveType, startDate, endDate, days, reason]
    );
    await logAudit(pool, req, { action: 'AI_APPLY_LEAVE', entityType: 'leave', entityId: ins.insertId, details: `${leaveType} (${days}d)` });
    return {
      ok: true,
      actionTag: '🌴 Leave Submitted',
      link: { label: 'Open Portal Leaves', url: '/portal' },
      message: `🌴 **Leave application submitted for approval!**\n• **Type:** ${leaveType}\n• **Dates:** ${startDate} to ${endDate} (**${days} day(s)**)\n• **Reason:** ${reason}\n• **Status:** Pending HR Approval`
    };
  }

  if (action === 'update_leave_status') {
    if (!ctx.isPrivileged) return { ok: false, message: '🔒 Leaves Approve/Reject sirf **Admin ya HR** kar sakte hain.' };
    const nextStatus = params.status === 'Rejected' ? 'Rejected' : 'Approved';
    if (params.approve_all) {
      const [resUp] = await pool.query("UPDATE leaves SET status = ?, admin_remark = 'Processed via WorkPulse AI' WHERE company_id = ? AND status = 'Pending'", [nextStatus, cid]);
      await logAudit(pool, req, { action: `AI_BULK_LEAVE_${nextStatus.toUpperCase()}`, entityType: 'leave', details: `${resUp.affectedRows} leaves` });
      return {
        ok: true,
        actionTag: `🌴 ${resUp.affectedRows} Leaves ${nextStatus}`,
        link: { label: 'Open Leave Management', url: '/leaves' },
        message: `🌴 **${resUp.affectedRows} pending leave request(s)** have been marked **${nextStatus}**!`
      };
    }
    const emp = params.employee_name ? findEmployeeInText(params.employee_name, ctx.employees) : null;
    const [pending] = await pool.query(
      emp
        ? "SELECT l.id, l.employee_id, l.leave_type, e.full_name FROM leaves l JOIN employees e ON l.employee_id=e.id WHERE l.company_id = ? AND l.employee_id = ? AND l.status = 'Pending' ORDER BY l.id DESC LIMIT 1"
        : "SELECT l.id, l.employee_id, l.leave_type, e.full_name FROM leaves l JOIN employees e ON l.employee_id=e.id WHERE l.company_id = ? AND l.status = 'Pending' ORDER BY l.id DESC LIMIT 1",
      emp ? [cid, emp.id] : [cid]
    );
    if (!pending.length) return { ok: false, message: 'Abhi koi matching **Pending Leave** nahi mili.' };
    const lv = pending[0];
    await pool.query("UPDATE leaves SET status = ?, admin_remark = 'Processed via WorkPulse AI' WHERE id = ? AND company_id = ?", [nextStatus, lv.id, cid]);
    await pool.query(
      "INSERT INTO notifications (company_id, employee_id, title, message, type) VALUES (?, ?, ?, ?, 'leave')",
      [cid, lv.employee_id, `Leave ${nextStatus}`, `Your ${lv.leave_type} request was ${nextStatus.toLowerCase()} by ${senderName}.`]
    ).catch(() => {});
    await logAudit(pool, req, { action: `AI_LEAVE_${nextStatus.toUpperCase()}`, entityType: 'leave', entityId: lv.id, details: `${lv.full_name} · ${lv.leave_type}` });
    return {
      ok: true,
      actionTag: `🌴 Leave ${nextStatus}`,
      link: { label: 'View Leaves', url: '/leaves' },
      message: `✅ **${lv.full_name}** ki **${lv.leave_type}** request **${nextStatus}** kar di gayi hai!`
    };
  }

  if (action === 'attendance_punch') {
    if (!ctx.myEmpId) return { ok: false, message: 'Attendance punch karne ke liye aapka account employee profile se linked hona chahiye.' };
    const today = localDateStr(0);
    const timeStr = new Date().toLocaleTimeString('en-US', { hour12: true, hour: '2-digit', minute: '2-digit', second: '2-digit' });
    const [[existing]] = await pool.query('SELECT id, check_in_time, check_out_time FROM attendance WHERE company_id = ? AND employee_id = ? AND date = ?', [cid, ctx.myEmpId, today]);

    if (params.mode === 'out') {
      if (!existing || !existing.check_in_time) return { ok: false, message: 'Aapne aaj check-in nahi kiya hai, pehle Check-In karein.' };
      if (existing.check_out_time) return { ok: false, message: `Aap already **${existing.check_out_time}** par Check-Out kar chuke hain.` };
      await pool.query('UPDATE attendance SET check_out_time = ?, work_hours = COALESCE(work_hours, 8.0) WHERE id = ? AND company_id = ?', [timeStr, existing.id, cid]);
      return { ok: true, actionTag: '⏱️ Checked Out', link: { label: 'Open Portal', url: '/portal' }, message: `⏱️ **Checked Out at ${timeStr}!** Have a great evening!` };
    }
    if (existing && existing.check_in_time) {
      return { ok: false, message: `Aap aaj already **${existing.check_in_time}** par Check-In kar chuke hain.` };
    }
    if (existing) {
      await pool.query("UPDATE attendance SET status = 'Present', check_in_time = ?, notes = 'AI Copilot Punch' WHERE id = ? AND company_id = ?", [timeStr, existing.id, cid]);
    } else {
      await pool.query("INSERT INTO attendance (company_id, employee_id, date, status, check_in_time, notes) VALUES (?, ?, ?, 'Present', ?, 'AI Copilot Punch')", [cid, ctx.myEmpId, today, timeStr]);
    }
    return { ok: true, actionTag: '⏱️ Checked In', link: { label: 'Open Portal', url: '/portal' }, message: `⏱️ **Attendance Checked In at ${timeStr}!** Status: Present.` };
  }

  if (action === 'schedule_meeting') {
    const title = String(params.title || 'Team Sync').trim();
    const mDate = params.meeting_date || localDateStr(1);
    const sTime = params.start_time || '11:00';
    const eTime = params.end_time || '12:00';
    const [ins] = await pool.query(
      `INSERT INTO meetings (company_id, title, meeting_date, start_time, end_time, meeting_type, organizer_user_id, organizer_name)
       VALUES (?, ?, ?, ?, ?, 'Team Sync', ?, ?)`,
      [cid, title, mDate, sTime, eTime, req.user.id, senderName]
    );
    const meetId = ins.insertId;
    const matched = [];
    if (Array.isArray(params.invitees) && params.invitees.length) {
      for (const name of params.invitees) {
        const emp = findEmployeeInText(name, ctx.employees);
        if (emp && !matched.some(x => x.id === emp.id)) matched.push(emp);
      }
    } else if (params.raw_prompt) {
      for (const emp of ctx.employees) {
        if (findEmployeeInText(params.raw_prompt, [emp])) matched.push(emp);
      }
    }
    for (const emp of matched) {
      await pool.query('INSERT IGNORE INTO meeting_participants (meeting_id, employee_id, rsvp_status) VALUES (?, ?, ?)', [meetId, emp.id, 'Pending']);
      await pool.query(
        "INSERT INTO notifications (company_id, employee_id, title, message, type, link_url) VALUES (?, ?, ?, ?, 'meeting', '/engage?tab=meetings')",
        [cid, emp.id, `📅 Meeting Invite: ${title}`, `${senderName} invited you on ${mDate} (${sTime}–${eTime}).`]
      ).catch(() => {});
    }
    await logAudit(pool, req, { action: 'AI_SCHEDULE_MEETING', entityType: 'meeting', entityId: meetId, details: `${title} on ${mDate}` });
    return {
      ok: true,
      actionTag: '🗓️ Meeting Scheduled',
      link: { label: 'Open Meeting Scheduler', url: '/engage?tab=meetings' },
      message: `🗓️ **Meeting "${title}" scheduled!**\n• **Date & Time:** ${mDate} · ${sTime} – ${eTime}\n• **Invited:** ${matched.length ? matched.map(m => m.full_name).join(', ') : 'Open / Organizer'}`
    };
  }

  if (action === 'give_recognition') {
    const emp = params.employee_name ? findEmployeeInText(params.employee_name, ctx.employees) : findEmployeeInText(params.raw_prompt || '', ctx.employees);
    if (!emp) return { ok: false, message: 'Kis employee ko Kudos / Appreciation deni hai? Naam mention karein.' };
    const pts = Math.min(100, Math.max(10, Number(params.points) || 50));
    const msg = String(params.message || `Great work & dedication, ${emp.full_name}! Keep shining!`).trim();
    const [ins] = await pool.query(
      "INSERT INTO recognitions (company_id, recipient_id, sender_user_id, sender_name, sender_role, badge_type, badge_emoji, points, message) VALUES (?, ?, ?, ?, ?, 'Star Performer', '🌟', ?, ?)",
      [cid, emp.id, req.user.id, senderName, req.user.role, pts, msg]
    );
    await pool.query(
      "INSERT INTO notifications (company_id, employee_id, title, message, type, link_url) VALUES (?, ?, ?, ?, 'recognition', '/engage?tab=recognition')",
      [cid, emp.id, `🌟 Kudos from ${senderName}!`, `Awarded +${pts} pts: "${msg}"`]
    ).catch(() => {});
    return {
      ok: true,
      actionTag: '🏆 Kudos Sent',
      link: { label: 'View Recognition Wall', url: '/engage?tab=recognition' },
      message: `🏆 **Kudos (+${pts} pts 🌟) sent to ${emp.full_name}!**\n"${msg}"`
    };
  }

  if (action === 'create_ticket') {
    if (!ctx.myEmpId) return { ok: false, message: 'Ticket raise karne ke liye employee profile linked honi chahiye.' };
    const subject = String(params.subject || 'Support Request via AI').trim();
    const cat = ['HR', 'Payroll', 'IT', 'Facilities', 'Other'].includes(params.category) ? params.category : 'IT';
    const desc = String(params.description || subject).trim();
    const [ins] = await pool.query(
      "INSERT INTO support_tickets (company_id, employee_id, subject, category, priority, description, status) VALUES (?, ?, ?, ?, 'Medium', ?, 'Open')",
      [cid, ctx.myEmpId, subject, cat, desc]
    );
    return {
      ok: true,
      actionTag: '🎫 Ticket Raised',
      link: { label: 'Open HR Helpdesk', url: '/hr-suite?tab=tickets' },
      message: `🎫 **Helpdesk Ticket #${ins.insertId} raised!**\n• **Subject:** ${subject}\n• **Department:** ${cat}`
    };
  }

  if (action === 'add_holiday') {
    if (!ctx.isPrivileged) return { ok: false, message: '🔒 Holidays sirf **Admin ya HR** add kar sakte hain.' };
    const title = String(params.title || 'Company Holiday').trim();
    const hDate = params.holiday_date || localDateStr(7);
    await pool.query("INSERT INTO company_holidays (company_id, title, holiday_date, holiday_type) VALUES (?, ?, ?, 'Public')", [cid, title, hDate]);
    return { ok: true, actionTag: '📅 Holiday Added', link: { label: 'View Holidays', url: '/hr-suite?tab=holidays' }, message: `📅 **Holiday "${title}"** added for **${hDate}**!` };
  }

  if (action === 'post_chat') {
    const channel = params.channel === 'announcements' && ctx.isPrivileged ? 'announcements' : 'general';
    const text = String(params.message || '').trim();
    if (!text) return { ok: false, message: 'Team chat mein kya post karna hai?' };
    const [ins] = await pool.query(
      "INSERT INTO chat_messages (company_id, sender_user_id, sender_name, sender_role, sender_avatar, recipient_user_id, channel, message, delivery_status, delivered_at) VALUES (?, ?, ?, ?, ?, NULL, ?, ?, 'delivered', NOW())",
      [cid, req.user.id, senderName, req.user.role, req.user.avatar || null, channel, text]
    );
    const [[saved]] = await pool.query('SELECT * FROM chat_messages WHERE id = ?', [ins.insertId]);
    if (saved) chatRealtime.broadcastCompany(cid, 'new_message', { message: { ...saved, read_by: [] } });
    return { ok: true, actionTag: `💬 Posted in #${channel}`, link: { label: 'Open Team Chat', url: '/engage?tab=chat' }, message: `💬 **Posted in #${channel}:**\n"${text}"` };
  }

  return null;
}

/* ==================== DETERMINISTIC FALLBACK PLANNER (NO API KEY NEEDED) ==================== */
function localPlanAndReply(question, ctx, history) {
  const q = String(question || '').trim();
  const low = q.toLowerCase();

  // 1. Send Email Command
  if (/(send\s*(an?\s*)?(e?mail|mail)|mail\s*(bhejo|karo|kr|send)|email\s+to\b|\bmail\s+to\b)/i.test(q)) {
    const emailMatch = q.match(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i);
    const emp = findEmployeeInText(q, ctx.employees);
    const to = emailMatch ? emailMatch[0] : (emp ? emp.email : '');
    const aboutMatch = q.match(/(?:about|regarding|for|subject|msg|message)\s+(.+)$/i);
    const topic = aboutMatch ? aboutMatch[1].trim() : '';
    const subjMatch = q.match(/subject\s*[:=]\s*([^,;\n]+)/i);
    const subject = subjMatch ? subjMatch[1].trim() : (topic ? `${topic.slice(0, 60)}` : `Update from ${ctx.companyName}`);
    const body = topic ? `Hello${emp ? ' ' + emp.full_name : ''},\n\nRegarding ${topic}.\n\nBest regards,\n${ctx.companyName}` : '';
    return { action: 'send_email', params: { to, subject, body, employee_name: emp?.full_name } };
  }

  // 2. Issue Digital Letter Command
  if (/(offer\s*letter|increment\s*letter|appraisal\s*letter|experience\s*letter|relieving\s*letter|bonafide\s*letter|letter\s*(banao|issue|create|generate))/i.test(q)) {
    let letter_type = 'Offer Letter';
    if (/increment|appraisal/i.test(low)) letter_type = 'Increment Letter';
    else if (/experience/i.test(low)) letter_type = 'Experience Letter';
    else if (/relieving/i.test(low)) letter_type = 'Relieving Letter';
    else if (/bonafide/i.test(low)) letter_type = 'Bonafide Letter';
    const salary = extractSalaryFromText(q);
    return {
      action: 'issue_letter',
      params: {
        letter_type,
        salary,
        effective_date: extractDateFromText(q, 0),
        apply_increment: letter_type === 'Increment Letter' && !!salary,
        raw_prompt: q
      }
    };
  }

  // 3. Create / Assign Task
  if (/(assign\s*(a\s*)?task|create\s*(a\s*)?task|new\s*task|task\s*(assign|banao|do|create))/i.test(q)) {
    const quoted = q.match(/['"]([^'"]+)['"]/);
    let title = quoted ? quoted[1] : q.replace(/(?:assign|create|new|add)\s*(?:a\s*)?task/i, '').replace(/\b(to|for)\s+[a-z\s]+$/i, '').trim();
    const priority = /urgent/i.test(low) ? 'Urgent' : (/high/i.test(low) ? 'High' : (/low/i.test(low) ? 'Low' : 'Medium'));
    return { action: 'create_task', params: { title: title || 'New Action Item', priority, due_date: extractDateFromText(q, 2), raw_prompt: q } };
  }

  // 4. Approve / Reject Leave (Admin/HR)
  if (/(approve|reject)\s*(all\s*)?(pending\s*)?leaves?/i.test(q) || /leave\s*(approve|reject)/i.test(q)) {
    const status = /reject/i.test(low) ? 'Rejected' : 'Approved';
    return { action: 'update_leave_status', params: { status, approve_all: /\ball\b/i.test(low), employee_name: q } };
  }

  // 5. Apply Leave (Employee)
  if (/(apply|request)\s*(for\s*)?(sick|casual|paid|unpaid)?\s*leave|chutti\s*(chahiye|apply)/i.test(q)) {
    let leave_type = 'Casual Leave';
    if (/sick/i.test(low)) leave_type = 'Sick Leave';
    else if (/paid/i.test(low)) leave_type = 'Paid Leave';
    const d = extractDateFromText(q, 1);
    const reasonMatch = q.match(/(?:for|reason|because)\s+(.+)$/i);
    return { action: 'apply_leave', params: { leave_type, start_date: d, end_date: d, reason: reasonMatch ? reasonMatch[1] : 'Submitted via WorkPulse AI' } };
  }

  // 6. Check-in / Check-out
  if (/(check\s*-?\s*in|punch\s*in|clock\s*in|mark\s*attendance)/i.test(q)) return { action: 'attendance_punch', params: { mode: 'in' } };
  if (/(check\s*-?\s*out|punch\s*out|clock\s*out)/i.test(q)) return { action: 'attendance_punch', params: { mode: 'out' } };

  // 7. Schedule Meeting
  if (/(schedule|book|create|set\s*up)\s*(a\s*)?meeting|meeting\s*(rakh|schedule|fix)/i.test(q)) {
    const quoted = q.match(/['"]([^'"]+)['"]/);
    const tr = extractTimeRange(q);
    return {
      action: 'schedule_meeting',
      params: { title: quoted ? quoted[1] : 'Team Sync', meeting_date: extractDateFromText(q, 1), start_time: tr.start, end_time: tr.end, raw_prompt: q }
    };
  }

  // 8. Recognition / Kudos
  if (/(give|send)\s*(a\s*)?(kudos|recognition|award)|recognize\s+/i.test(q)) {
    const ptsM = q.match(/(\d+)\s*(?:pts|points)/i);
    return { action: 'give_recognition', params: { points: ptsM ? Number(ptsM[1]) : 50, raw_prompt: q } };
  }

  // 9. Support Ticket
  if (/(raise|create|open)\s*(an?\s*)?(it|hr|payroll|support|helpdesk)?\s*ticket/i.test(q)) {
    const cat = /\bit\b/i.test(low) ? 'IT' : (/payroll|salary/i.test(low) ? 'Payroll' : 'HR');
    const sub = q.replace(/^(raise|create|open)\s*(an?\s*)?(it|hr|payroll|support|helpdesk)?\s*ticket\s*[:\-]?\s*/i, '').trim() || 'Support Request';
    return { action: 'create_ticket', params: { subject: sub, category: cat, description: q } };
  }

  // 10. Holiday / Team Chat Post
  if (/add\s*(a\s*)?holiday/i.test(q)) {
    const title = q.replace(/add\s*(a\s*)?holiday\s*/i, '').replace(/\bon\s+20\d{2}-\d{2}-\d{2}/i, '').trim() || 'Company Holiday';
    return { action: 'add_holiday', params: { title, holiday_date: extractDateFromText(q, 7) } };
  }
  if (/(post|announce|send)\s*(in|to)?\s*(#?general|#?announcements|team\s*chat)/i.test(q)) {
    const msg = q.replace(/^.*?:\s*/, '').trim();
    return { action: 'post_chat', params: { channel: /announcement/i.test(low) ? 'announcements' : 'general', message: msg !== q ? msg : q } };
  }

  // 11. Creative ChatGPT-style Drafting / Writing (Mail draft, JD, Interview Qs, Policies)
  if (/(draft|write|likho|compose|create)\s*(an?\s*)?(email|mail|welcome|resignation|job\s*description|jd|policy|announcement|message)/i.test(q)) {
    if (/job|jd|hiring/i.test(low)) {
      return {
        action: 'none',
        reply: `### 💼 Draft Job Description — ${ctx.companyName}\n**Role:** ${q.replace(/.*for\s+/i, '').slice(0, 50) || 'Software Engineer'}\n**Employment:** Full-Time · Hybrid\n\n**Key Responsibilities:**\n• Design, build, and maintain scalable production features\n• Collaborate across product, QA, and engineering sprints\n• Write clean code and participate in peer reviews\n\n**Required Skills:**\n• 2+ years relevant experience & strong problem solving\n• Excellent communication and team ownership\n\n💡 _Aap chahein toh bol sakte hain: **"Post this job opening"** ya **HR Suite → Recruitment** mein publish kar sakte hain!_`
      };
    }
    return {
      action: 'none',
      reply: `### ✉️ Email Draft (${ctx.companyName})\n\n**Subject:** Update Regarding ${q.replace(/^(draft|write|compose|likho)\s*(an?\s*)?(email|mail)\s*(for|about|to)?\s*/i, '').slice(0, 60) || 'Team Communication'}\n\nHi Team,\n\nI hope this message finds you well. Following up on our discussion, please review the upcoming schedule and share any questions or updates by EOD.\n\nWarm regards,\n**${req.user.full_name || 'HR & Operations'}**\n${ctx.companyName}\n\n💡 _Tip: Isse seedha bhejne ke liye likhein: **"Send this to name@email.com"**!_`
    };
  }

  // 12. Conversational Q&A over live Company Data
  if (ctx.mode === 'employee') {
    if (/(leave|chutti|bache|balance)/.test(low)) {
      return { action: 'none', reply: `🌴 **Leave Summary (${ctx.companyName})**\n• Annual Allowance: **${ctx.leaves.allowance} days**\n• Used: **${ctx.leaves.used} days** · Pending: **${ctx.leaves.pending} days**\n• **Remaining Balance: ${ctx.leaves.remaining} days**\n\n💡 _Chutti apply karne ke liye likhein: **"Apply Casual Leave tomorrow for family event"**_` };
    }
    if (/(salary|payslip|pay|ctc|net|kitni|tankhwa)/.test(low)) {
      return { action: 'none', reply: ctx.payslip ? `💰 **Latest Payslip (${ctx.payslip.month})**: Gross **₹${Number(ctx.payslip.gross_salary).toLocaleString('en-IN')}** · Net **₹${Number(ctx.payslip.net_salary).toLocaleString('en-IN')}** (${ctx.payslip.status}).` : `💰 Abhi tak koi payslip generate nahi hua hai (${ctx.companyName}).` };
    }
    if (/(task|kaam|project|todo)/.test(low)) {
      return { action: 'none', reply: ctx.tasks.length ? `✅ **Your Tasks (${ctx.tasks.length})**:\n` + ctx.tasks.map(t => `• **${t.title}** (${t.priority}) — _${t.status}_`).join('\n') : '✅ Aapke paas abhi koi pending task nahi hai.' };
    }
  } else {
    if (/(pending|approval|leave|expense|ticket)/.test(low)) {
      return { action: 'none', reply: `📋 **Pending HR Actions (${ctx.companyName})**:\n• Pending Leaves: **${ctx.pendingLeaves}**\n• Pending Expenses: **${ctx.pendingExpenses.count}** (₹${ctx.pendingExpenses.amount.toLocaleString('en-IN')})\n• Open Tickets: **${ctx.openTickets}**\n\n💡 _Quick Action: **"Approve all pending leaves"**_` };
    }
    if (/(headcount|team|employee|department|summary|stats|kitne)/.test(low)) {
      const depts = ctx.departments.map(d => `• ${d.department}: **${d.cnt}**`).join('\n') || '• No active departments yet';
      return { action: 'none', reply: `📊 **${ctx.companyName} Live Snapshot**:\n• Total Headcount: **${ctx.headcount}** (Active: **${ctx.activeCount}**)\n• Present Today: **${ctx.todayPresent}**\n• Monthly Payroll Pool: **₹${ctx.monthlyGross.toLocaleString('en-IN')}**\n\n**Departments:**\n${depts}` };
    }
  }

  if (/(holiday|chhutti|calendar)/.test(low)) {
    return { action: 'none', reply: ctx.holidays.length ? `📅 **Upcoming Holidays**:\n` + ctx.holidays.map(h => `• **${h.title}** — ${String(h.holiday_date).slice(0, 10)}`).join('\n') : '📅 Koi upcoming holiday scheduled nahi hai.' };
  }
  if (/(policy|wfh|rule|handbook)/.test(low)) {
    return { action: 'none', reply: ctx.policies.length ? `📘 **Company Policies**:\n` + ctx.policies.map(p => `• **${p.title}**: ${p.summary.slice(0, 110)}`).join('\n') : '📘 Abhi koi company policy publish nahi hui hai.' };
  }

  const capabilities = ctx.isPrivileged
    ? `• ✉️ *"rahul@company.com ko meeting reminder mail bhejo"*\n• 📜 *"Issue Offer Letter to Ankur salary 65000"*\n• ✅ *"Assign task Q4 Audit to Ankur priority High"*\n• 🌴 *"Approve all pending leaves"*\n• 🗓️ *"Schedule Sprint Sync tomorrow at 3:00 PM"*\n• 🏆 *"Give Kudos to Ankur +50 pts"*\n• 📊 *"Company summary"* / *"Draft a welcome email"*`
    : `• 🌴 *"Apply Sick Leave tomorrow for fever"*\n• ⏱️ *"Check me in today"* / *"Check out now"*\n• 💰 *"Mere kitne leaves bache hai?"* / *"Latest salary payslip"*\n• 🎫 *"Raise IT ticket: laptop slow issue"*\n• 🗓️ *"Schedule meeting tomorrow at 11:00 AM"*`;

  return {
    action: 'none',
    reply: `🤖 Main **WorkPulse AI Copilot** hoon (**${ctx.companyName}**) — main real ChatGPT ki tarah answers bhi deta hoon aur workspace tasks bhi execute karta hoon!\n\nTry commands like:\n${capabilities}`
  };
}

async function tryGeminiAgent(question, ctx, history) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;
  try {
    const compactCtx = {
      companyName: ctx.companyName,
      companyCode: ctx.companyCode,
      userRole: reqRoleFromCtx(ctx),
      todayDate: localDateStr(0),
      tomorrowDate: localDateStr(1),
      employees: ctx.employees.slice(0, 40).map(e => ({ id: e.id, name: e.full_name, email: e.email, dept: e.department, role: e.designation, salary: e.salary })),
      summary: ctx.mode === 'employee'
        ? { leaves: ctx.leaves, payslip: ctx.payslip, attendanceToday: ctx.attendanceToday, tasks: ctx.tasks, letters: ctx.letters }
        : { headcount: ctx.headcount, active: ctx.activeCount, presentToday: ctx.todayPresent, pendingLeaves: ctx.pendingLeaves, pendingExpenses: ctx.pendingExpenses, openTickets: ctx.openTickets },
      holidays: ctx.holidays,
      policies: ctx.policies
    };
    const recentHist = history.slice(-6).map(h => `User: ${h.prompt}\nAssistant: ${h.reply}`).join('\n---\n');

    const prompt = `You are WorkPulse AI, an Agentic ChatGPT-like HRMS Copilot for company "${ctx.companyName}".
Respond strictly as a valid JSON object with fields:
{
  "action": "none" | "send_email" | "issue_letter" | "create_task" | "apply_leave" | "update_leave_status" | "attendance_punch" | "schedule_meeting" | "give_recognition" | "create_ticket" | "add_holiday" | "post_chat",
  "params": { ... },
  "reply": "helpful formatted markdown response in user's language (English/Hinglish)"
}
Tool parameter schemas:
- send_email: { "to": "email", "employee_name": "optional", "subject": "...", "body": "complete email body" }
- issue_letter: { "employee_name": "...", "letter_type": "Offer Letter|Increment Letter|Experience Letter|Relieving Letter|Bonafide Letter", "salary": number|null, "designation": "optional", "effective_date": "YYYY-MM-DD", "body_text": "full professional letter text", "apply_increment": boolean }
- create_task: { "title": "...", "employee_name": "optional", "priority": "Low|Medium|High|Urgent", "due_date": "YYYY-MM-DD" }
- apply_leave: { "leave_type": "Casual Leave|Sick Leave|Paid Leave|Unpaid Leave", "start_date": "YYYY-MM-DD", "end_date": "YYYY-MM-DD", "reason": "..." }
- update_leave_status: { "status": "Approved|Rejected", "approve_all": boolean, "employee_name": "optional" }
- attendance_punch: { "mode": "in|out" }
- schedule_meeting: { "title": "...", "meeting_date": "YYYY-MM-DD", "start_time": "HH:MM", "end_time": "HH:MM", "invitees": ["Name"] }
- give_recognition: { "employee_name": "...", "points": 50, "message": "..." }
- create_ticket: { "subject": "...", "category": "HR|Payroll|IT|Facilities|Other", "description": "..." }
- add_holiday: { "title": "...", "holiday_date": "YYYY-MM-DD" }
- post_chat: { "channel": "general|announcements", "message": "..." }
- none: use for Q&A, creative drafts, HR guidance, calculations, summaries.

LIVE CONTEXT:\n${JSON.stringify(compactCtx)}\n\nRECENT CONVERSATION:\n${recentHist}\n\nUSER MESSAGE:\n${question}`;

    const resp = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: { responseMimeType: 'application/json' }
        })
      }
    );
    if (!resp.ok) return null;
    const data = await resp.json();
    const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    return parsed;
  } catch (_) {
    return null;
  }
}

function reqRoleFromCtx(ctx) {
  return ctx.mode === 'employee' ? 'employee' : 'admin/hr';
}

// GET /api/ai/history
router.get('/history', async (req, res) => {
  try {
    const pool = getPool();
    const [rows] = await pool.query(
      'SELECT id, prompt, reply, source, created_at FROM ai_chat_history WHERE company_id = ? AND user_id = ? ORDER BY id ASC LIMIT 40',
      [req.user.company_id || 1, req.user.id]
    );
    const suggestions = isPriv(req)
      ? [
          { label: '📊 Company summary', text: 'Company summary', send: true },
          { label: '✉️ Send Mail...', text: 'Send email to name@email.com about ', send: false },
          { label: '📜 Issue Offer Letter...', text: 'Issue Offer Letter to Ankur salary 60000', send: false },
          { label: '✅ Assign Task...', text: 'Assign task "Q4 Review" to Ankur priority High', send: false },
          { label: '🌴 Approve Leaves', text: 'Approve all pending leaves', send: true }
        ]
      : [
          { label: '🌴 My Leave Balance', text: 'Mere kitne leaves bache hai?', send: true },
          { label: '⏱️ Check Me In', text: 'Check me in today', send: true },
          { label: '🏖️ Apply Leave...', text: 'Apply Casual Leave tomorrow for personal work', send: false },
          { label: '💰 Latest Payslip', text: 'Latest salary payslip', send: true },
          { label: '🎫 Raise IT Ticket...', text: 'Raise IT ticket: ', send: false }
        ];
    res.json({ history: rows, suggestions });
  } catch (err) {
    res.status(500).json({ message: 'Could not load AI chat history.' });
  }
});

// POST /api/ai/ask
router.post('/ask', async (req, res) => {
  try {
    const question = String(req.body.question || '').trim().slice(0, 1200);
    if (!question) return res.status(400).json({ message: 'Please enter a prompt or command.' });

    const pool = getPool();
    const cid = req.user.company_id || 1;
    const ctx = await gatherCompanyContext(pool, req);
    const [histRows] = await pool.query(
      'SELECT prompt, reply FROM ai_chat_history WHERE company_id = ? AND user_id = ? ORDER BY id DESC LIMIT 6',
      [cid, req.user.id]
    );
    const history = histRows.reverse();

    let source = 'smart-agent';
    let plan = await tryGeminiAgent(question, ctx, history);
    if (plan) {
      source = 'gemini-agent';
    } else {
      plan = localPlanAndReply(question, ctx, history);
    }

    let finalReply = plan.reply || '';
    let actionMeta = null;

    if (plan.action && plan.action !== 'none') {
      const result = await executeAiAction(plan.action, { ...(plan.params || {}), raw_prompt: question }, pool, req, ctx, history);
      if (result) {
        finalReply = result.message;
        if (result.ok) {
          actionMeta = { tag: result.actionTag, link: result.link || null };
        }
      }
    }

    if (!finalReply) {
      finalReply = 'Done!';
    }

    await pool.query(
      'INSERT INTO ai_chat_history (company_id, user_id, prompt, reply, source) VALUES (?, ?, ?, ?, ?)',
      [cid, req.user.id, question, finalReply, source]
    );

    res.json({ reply: finalReply, source, actionMeta });
  } catch (err) {
    console.error('AI Copilot error:', err);
    res.status(500).json({ message: 'AI Assistant could not complete that action.' });
  }
});

// DELETE /api/ai/history
router.delete('/history', async (req, res) => {
  try {
    const pool = getPool();
    await pool.query('DELETE FROM ai_chat_history WHERE company_id = ? AND user_id = ?', [req.user.company_id || 1, req.user.id]);
    res.json({ message: 'AI chat history cleared.' });
  } catch (err) {
    res.status(500).json({ message: 'Could not clear history.' });
  }
});

module.exports = router;
