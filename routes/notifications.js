const express = require('express');
const { getPool } = require('../config/db');
const { requireAuth } = require('../utils/auth');

const router = express.Router();
router.use(requireAuth(['super_admin', 'admin', 'hr', 'employee']));

let tableReady = false;
async function ensureReadsTable(pool) {
    if (tableReady) return;
    await pool.query(`
    CREATE TABLE IF NOT EXISTS user_activity_reads (
      user_id INT PRIMARY KEY,
      last_read_audit_id INT NOT NULL DEFAULT 0,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    )
  `);
    tableReady = true;
}

const ACTION_META = {
    SELF_CHECK_IN: { cat: 'attendance', icon: '🟢', title: 'Employee Clocked In', link: '/attendance' },
    SELF_CHECK_OUT: { cat: 'attendance', icon: '🏁', title: 'Employee Clocked Out', link: '/attendance' },
    MARK_ATTENDANCE: { cat: 'attendance', icon: '🕒', title: 'Attendance Marked', link: '/attendance' },
    BULK_ATTENDANCE: { cat: 'attendance', icon: '📋', title: 'Bulk Attendance Updated', link: '/attendance' },
    SUBMIT_LEAVE: { cat: 'approvals', icon: '🌴', title: 'New Leave Request', link: '/leaves' },
    APPLY_LEAVE: { cat: 'approvals', icon: '🌴', title: 'Leave Application Logged', link: '/leaves' },
    LEAVE_APPROVED: { cat: 'approvals', icon: '✅', title: 'Leave Approved', link: '/leaves' },
    LEAVE_REJECTED: { cat: 'approvals', icon: '❌', title: 'Leave Rejected', link: '/leaves' },
    PAYROLL_MARK_PAID: { cat: 'payroll', icon: '💰', title: 'Salary Disbursed', link: '/payroll' },
    PAYROLL_MARK_ALL_PAID: { cat: 'payroll', icon: '💸', title: 'Monthly Payroll Paid', link: '/payroll' },
    SUBMIT_EXPENSE: { cat: 'approvals', icon: '🧾', title: 'New Expense Claim', link: '/operations' },
    UPDATE_EXPENSE_STATUS: { cat: 'approvals', icon: '💳', title: 'Expense Status Updated', link: '/operations' },
    QUEUE_EXPENSE_PAYROLL: { cat: 'payroll', icon: '💳', title: 'Expense Queued for Payroll', link: '/operations' },
    REQUEST_ADVANCE: { cat: 'approvals', icon: '💵', title: 'Salary Advance Requested', link: '/operations' },
    UPDATE_ADVANCE_STATUS: { cat: 'approvals', icon: '💵', title: 'Advance Status Updated', link: '/operations' },
    CREATE_TASK: { cat: 'operations', icon: '📌', title: 'Task Assigned', link: '/operations' },
    UPDATE_TASK_STATUS: { cat: 'operations', icon: '✅', title: 'Task Progress Updated', link: '/operations' },
    CREATE_REVIEW: { cat: 'operations', icon: '⭐', title: 'Performance Review Created', link: '/operations' },
    COMPLETE_REVIEW: { cat: 'operations', icon: '🏆', title: 'Performance Review Completed', link: '/operations' },
    ASSIGN_SHIFT: { cat: 'attendance', icon: '⏰', title: 'Shift Assigned', link: '/operations' },
    CREATE_ASSET: { cat: 'operations', icon: '💻', title: 'Asset Added', link: '/operations' },
    UPDATE_ASSET: { cat: 'operations', icon: '💻', title: 'Asset Updated', link: '/operations' },
    CREATE_TICKET: { cat: 'approvals', icon: '🎫', title: 'New Helpdesk Ticket', link: '/hr-suite' },
    REPLY_TICKET: { cat: 'hr', icon: '💬', title: 'Ticket Updated / Replied', link: '/hr-suite' },
    CREATE_JOB: { cat: 'hr', icon: '📢', title: 'Job Opening Posted', link: '/hr-suite' },
    CANDIDATE_APPLY: { cat: 'hr', icon: '📥', title: 'New Job Application', link: '/hr-suite' },
    CAREER_APPLY: { cat: 'hr', icon: '📥', title: 'Careers Portal Application', link: '/hr-suite' },
    HIRE_CANDIDATE: { cat: 'hr', icon: '🎉', title: 'Candidate Hired', link: '/hr-suite' },
    ISSUE_HR_LETTER: { cat: 'hr', icon: '📜', title: 'Digital Letter Issued', link: '/hr-suite' },
    SIGN_HR_LETTER: { cat: 'approvals', icon: '✍️', title: 'Letter Digitally Signed', link: '/hr-suite' },
    APPLY_CHECKLIST_TEMPLATE: { cat: 'hr', icon: '📋', title: 'Onboarding Checklist Assigned', link: '/hr-suite' },
    PUBLISH_POLICY: { cat: 'hr', icon: '📘', title: 'Company Policy Published', link: '/hr-suite' },
    CREATE_EMPLOYEE: { cat: 'hr', icon: '👤', title: 'New Employee Added', link: '/dashboard?mode=employees' },
    UPDATE_EMPLOYEE: { cat: 'hr', icon: '✏️', title: 'Employee Profile Updated', link: '/dashboard?mode=employees' },
    DELETE_EMPLOYEE: { cat: 'hr', icon: '🗑️', title: 'Employee Removed', link: '/dashboard?mode=employees' },
    UPDATE_COMPANY_SETTINGS: { cat: 'hr', icon: '⚙️', title: 'Workspace Settings Updated', link: '/dashboard?settings=1' }
};

function mapAuditItem(row, lastReadId) {
    const action = String(row.action || '').toUpperCase();
    let meta = ACTION_META[action];
    if (!meta) {
        if (action.includes('LEAVE')) meta = { cat: 'approvals', icon: '🌴', title: action.replace(/_/g, ' '), link: '/leaves' };
        else if (action.includes('ATTENDANCE') || action.includes('CHECK')) meta = { cat: 'attendance', icon: '🕒', title: action.replace(/_/g, ' '), link: '/attendance' };
        else if (action.includes('PAYROLL')) meta = { cat: 'payroll', icon: '💰', title: action.replace(/_/g, ' '), link: '/payroll' };
        else if (action.includes('LETTER') || action.includes('CANDIDATE') || action.includes('TICKET')) meta = { cat: 'hr', icon: '💼', title: action.replace(/_/g, ' '), link: '/hr-suite' };
        else meta = { cat: 'operations', icon: '🔔', title: action.replace(/_/g, ' '), link: '/dashboard' };
    }
    return {
        id: `a_${row.id}`,
        raw_id: row.id,
        source: 'audit',
        category: meta.cat,
        icon: meta.icon,
        title: meta.title,
        message: row.details || `${row.actor_name} updated ${row.entity_type}`,
        actor_name: row.actor_name,
        actor_role: row.actor_role,
        link_url: meta.link,
        is_read: Number(row.id) <= Number(lastReadId || 0),
        created_at: row.created_at
    };
}

// GET /api/notifications - Unified activity & personal notifications feed
router.get('/', async (req, res) => {
    try {
        const pool = getPool();
        await ensureReadsTable(pool);
        const cid = req.user.company_id || 1;
        const isAdminOrHr = ['super_admin', 'admin', 'hr'].includes(req.user.role);

        const [[readRow]] = await pool.query(
            'SELECT last_read_audit_id FROM user_activity_reads WHERE user_id = ?',
            [req.user.id]
        );
        const lastReadAuditId = readRow ? Number(readRow.last_read_audit_id || 0) : 0;

        let personal = [];
        if (req.user.employee_id) {
            const [pRows] = await pool.query(
                'SELECT id, title, message, type, is_read, link_url, created_at FROM notifications WHERE company_id = ? AND employee_id = ? ORDER BY id DESC LIMIT 25',
                [cid, req.user.employee_id]
            );
            personal = pRows.map(n => ({
                id: `p_${n.id}`,
                raw_id: n.id,
                source: 'personal',
                category: n.type === 'attendance' ? 'attendance' : ['leave', 'expense', 'advance'].includes(n.type) ? 'approvals' : 'operations',
                icon: n.type === 'attendance' ? '🕒' : n.type === 'leave' ? '🌴' : n.type === 'payroll' ? '💰' : '🔔',
                title: n.title,
                message: n.message,
                actor_name: 'WorkPulse',
                actor_role: 'system',
                link_url: n.link_url || '/portal',
                is_read: Boolean(n.is_read),
                created_at: n.created_at
            }));
        }

        let items = personal;
        let latestAuditId = lastReadAuditId;
        let pendingCounts = { leaves: 0, expenses: 0, advances: 0, tickets: 0 };

        if (isAdminOrHr) {
            const [auditRows] = await pool.query(
                `SELECT id, actor_name, actor_role, action, entity_type, entity_id, details, created_at
         FROM audit_logs
         WHERE company_id = ?
         ORDER BY id DESC
         LIMIT 45`,
                [cid]
            );
            if (auditRows.length) latestAuditId = Math.max(latestAuditId, Number(auditRows[0].id));
            const auditItems = auditRows.map(r => mapAuditItem(r, lastReadAuditId));

            items = [...auditItems, ...personal]
                .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
                .slice(0, 50);

            const [[pending]] = await pool.query(
                `SELECT
          (SELECT COUNT(*) FROM leaves WHERE company_id = ? AND status = 'Pending') AS leaves,
          (SELECT COUNT(*) FROM expenses WHERE company_id = ? AND status = 'Pending') AS expenses,
          (SELECT COUNT(*) FROM salary_advances WHERE company_id = ? AND status = 'Pending') AS advances,
          (SELECT COUNT(*) FROM support_tickets WHERE company_id = ? AND status IN ('Open', 'In Progress')) AS tickets`,
                [cid, cid, cid, cid]
            );
            pendingCounts = {
                leaves: Number(pending?.leaves || 0),
                expenses: Number(pending?.expenses || 0),
                advances: Number(pending?.advances || 0),
                tickets: Number(pending?.tickets || 0)
            };
        }

        const unreadCount = items.filter(i => !i.is_read).length;
        res.json({
            notifications: items,
            unreadCount,
            latestAuditId,
            pendingCounts
        });
    } catch (err) {
        console.error('[Notifications GET Error]:', err);
        res.status(500).json({ message: 'Could not load notifications.' });
    }
});

// PUT /api/notifications/read-all
router.put('/read-all', async (req, res) => {
    try {
        const pool = getPool();
        await ensureReadsTable(pool);
        const cid = req.user.company_id || 1;

        if (req.user.employee_id) {
            await pool.query(
                'UPDATE notifications SET is_read = TRUE WHERE company_id = ? AND employee_id = ?',
                [cid, req.user.employee_id]
            );
        }
        const [[maxRow]] = await pool.query(
            'SELECT COALESCE(MAX(id), 0) AS maxId FROM audit_logs WHERE company_id = ?',
            [cid]
        );
        const maxId = Number(maxRow?.maxId || 0);
        await pool.query(
            `INSERT INTO user_activity_reads (user_id, last_read_audit_id)
       VALUES (?, ?)
       ON DUPLICATE KEY UPDATE last_read_audit_id = GREATEST(last_read_audit_id, VALUES(last_read_audit_id))`,
            [req.user.id, maxId]
        );
        res.json({ message: 'All notifications marked as read.', lastReadAuditId: maxId });
    } catch (err) {
        console.error('[Notifications Read-All Error]:', err);
        res.status(500).json({ message: 'Could not mark notifications read.' });
    }
});

module.exports = router;

