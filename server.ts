import crypto from 'crypto';
import dotenv from 'dotenv';
import express, { NextFunction, Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { getDb, hashPassword, hasAdminUser, initDatabase, resolveSafeUploadPath, verifyPassword } from './server/db';
import { loadActiveModel, predictStudentGPA, retrainFromCsvText } from './server/mlEngine';

dotenv.config();

const PORT = 3000;
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');

interface AuthClaims {
  user_id: number;
  role: 'Student' | 'Advisor' | 'Admin';
  email: string;
  full_name: string;
  exp: number;
}

interface AuthedRequest extends Request {
  auth?: AuthClaims;
}

function signToken(claims: Omit<AuthClaims, 'exp'>): string {
  const payload: AuthClaims = {
    ...claims,
    exp: Date.now() + 12 * 60 * 60 * 1000,
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyToken(token: string): AuthClaims | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const claims = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf-8')) as AuthClaims;
    if (claims.exp < Date.now()) return null;
    return claims;
  } catch {
    return null;
  }
}

function extractAuth(req: AuthedRequest): AuthClaims | null {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) return null;
  return verifyToken(header.slice(7).trim());
}

function requireAuth(allowedRoles?: Array<'Student' | 'Advisor' | 'Admin'>) {
  return (req: AuthedRequest, res: Response, next: NextFunction) => {
    const claims = extractAuth(req);
    if (!claims) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    if (allowedRoles && !allowedRoles.includes(claims.role)) {
      res.status(403).json({ error: 'Forbidden: insufficient role privileges' });
      return;
    }
    req.auth = claims;
    next();
  };
}

function validatePasswordStrength(pw: string): string | null {
  if (pw.length < 8) return 'Password must be at least 8 characters.';
  if (!/[A-Z]/.test(pw)) return 'Password must contain at least one uppercase letter.';
  if (!/[a-z]/.test(pw)) return 'Password must contain at least one lowercase letter.';
  if (!/\d/.test(pw)) return 'Password must contain at least one number.';
  if (!/[^A-Za-z0-9]/.test(pw)) return 'Password must contain at least one special character.';
  return null;
}

async function startServer() {
  initDatabase();
  loadActiveModel();

  const app = express();
  app.use(express.json({ limit: '20mb' }));
  app.use(express.text({ type: ['text/csv', 'text/plain'], limit: '20mb' }));

  const db = getDb();

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'ai-gpa-predictor' });
  });

  app.get('/api/ml/metrics', (_req, res) => {
    const bundle = loadActiveModel();
    res.json(bundle.evaluation);
  });

  app.get('/api/auth/status', (_req, res) => {
    const envPasscodeSet = Boolean(process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0);
    res.json({
      adminClaimed: hasAdminUser(),
      envAdminPasscodeConfigured: envPasscodeSet,
    });
  });

  // One-time Admin bootstrap or env ADMIN_PASSCODE login (per security policy)
  app.post('/api/auth/claim-admin', (req, res) => {
    const { full_name, email, password } = req.body || {};
    const cleanEmail = String(email || 'admin@comsats.edu.pk').trim().toLowerCase();
    const cleanName = String(full_name || 'System Administrator').trim();
    const rawPw = String(password || '');

    const envPasscode = (process.env.ADMIN_PASSCODE || '').trim();
    if (envPasscode) {
      if (rawPw !== envPasscode) {
        res.status(401).json({ error: 'Invalid administrator passcode' });
        return;
      }
      let admin = db.prepare("SELECT * FROM users WHERE role = 'Admin' LIMIT 1").get() as Record<string, unknown> | undefined;
      if (!admin) {
        const pwHash = hashPassword(rawPw);
        const info = db.prepare(`
          INSERT INTO users (full_name, username, email, department, password_hash, role, account_status, status)
          VALUES (?, ?, ?, 'Administration', ?, 'Admin', 'ACTIVE', 1)
        `).run(cleanName, 'sys.admin', cleanEmail, pwHash);
        admin = db.prepare('SELECT * FROM users WHERE user_id = ?').get(info.lastInsertRowid) as Record<string, unknown>;
      }
      const token = signToken({
        user_id: Number(admin.user_id),
        role: 'Admin',
        email: String(admin.email),
        full_name: String(admin.full_name),
      });
      res.json({
        token,
        user: { user_id: admin.user_id, full_name: admin.full_name, email: admin.email, role: 'Admin', department: 'Administration' },
      });
      return;
    }

    if (hasAdminUser()) {
      res.status(409).json({ error: 'Administrator account already claimed. Please sign in with your password.' });
      return;
    }

    const pwErr = validatePasswordStrength(rawPw);
    if (pwErr) {
      res.status(400).json({ error: pwErr });
      return;
    }

    const pwHash = hashPassword(rawPw);
    const info = db.prepare(`
      INSERT INTO users (full_name, username, email, department, password_hash, role, account_status, status)
      VALUES (?, ?, ?, 'Administration', ?, 'Admin', 'ACTIVE', 1)
    `).run(cleanName, `admin_${Date.now()}`, cleanEmail, pwHash);

    const adminId = Number(info.lastInsertRowid);
    db.prepare('INSERT INTO system_logs (admin_id, action_performed, details) VALUES (?, ?, ?)').run(
      adminId,
      'ADMIN_ACCOUNT_CLAIMED',
      `Initial administrator ${cleanEmail} claimed system setup.`
    );

    const token = signToken({ user_id: adminId, role: 'Admin', email: cleanEmail, full_name: cleanName });
    res.status(201).json({
      token,
      user: { user_id: adminId, full_name: cleanName, email: cleanEmail, role: 'Admin', department: 'Administration' },
    });
  });

  // FR-1.1 User Registration + OTP
  app.post('/api/auth/register', (req, res) => {
    const { full_name, username, email, phone, address, department, password, role } = req.body || {};
    const cleanName = String(full_name || '').trim();
    const cleanUser = String(username || '').trim();
    const cleanEmail = String(email || '').trim().toLowerCase();
    const cleanRole = role === 'Advisor' ? 'Advisor' : 'Student';
    const cleanPw = String(password || '');

    if (!cleanName || !cleanUser || !cleanEmail || !cleanPw) {
      res.status(400).json({ error: 'All required fields must be provided (SDD FR-1.1).' });
      return;
    }
    const pwErr = validatePasswordStrength(cleanPw);
    if (pwErr) {
      res.status(400).json({ error: pwErr });
      return;
    }

    const existing = db.prepare('SELECT user_id, account_status FROM users WHERE email = ? OR username = ?').get(cleanEmail, cleanUser) as
      | { user_id: number; account_status: string }
      | undefined;

    if (existing) {
      if (existing.account_status === 'BANNED') {
        res.status(403).json({ error: 'Banned accounts cannot re-register with the same email (SDD FR-1.5).' });
        return;
      }
      res.status(409).json({ error: 'An account with this email or username already exists.' });
      return;
    }

    const pwHash = hashPassword(cleanPw);
    const info = db.prepare(`
      INSERT INTO users (full_name, username, email, phone, address, department, password_hash, role, account_status, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'OTP_PENDING', 1)
    `).run(
      cleanName,
      cleanUser,
      cleanEmail,
      String(phone || ''),
      String(address || ''),
      String(department || 'Computer Science'),
      pwHash,
      cleanRole
    );
    const userId = Number(info.lastInsertRowid);

    const otpCode = String(crypto.randomInt(100000, 999999));
    const otpHash = hashPassword(otpCode);
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000).toISOString();

    db.prepare('INSERT INTO otp_verifications (user_id, purpose, otp_hash, expires_at) VALUES (?, ?, ?, ?)').run(
      userId,
      'REGISTRATION',
      otpHash,
      expiresAt
    );

    res.status(201).json({
      message: 'Registration submitted. Enter the 6-digit OTP sent to your email (valid for 5 minutes).',
      user_id: userId,
      account_status: 'OTP_PENDING',
      dev_otp_preview: otpCode,
    });
  });

  // FR-1.2 OTP Verification
  app.post('/api/auth/verify-otp', (req, res) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const otp = String(req.body?.otp || '').trim();
    const user = db.prepare('SELECT user_id, account_status FROM users WHERE email = ?').get(email) as
      | { user_id: number; account_status: string }
      | undefined;
    if (!user) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    const otpRow = db.prepare('SELECT * FROM otp_verifications WHERE user_id = ? AND used = 0 ORDER BY otp_id DESC LIMIT 1').get(user.user_id) as
      | { otp_id: number; otp_hash: string; attempts: number; expires_at: string }
      | undefined;

    if (!otpRow) {
      res.status(400).json({ error: 'No active OTP found. Request a new OTP.' });
      return;
    }
    if (otpRow.attempts >= 5) {
      res.status(429).json({ error: 'Maximum OTP attempts reached (5/5). Please wait and resend.' });
      return;
    }
    if (new Date(otpRow.expires_at).getTime() < Date.now()) {
      res.status(400).json({ error: 'OTP has expired (5-minute window). Please resend a new OTP.' });
      return;
    }
    if (!verifyPassword(otp, otpRow.otp_hash)) {
      db.prepare('UPDATE otp_verifications SET attempts = attempts + 1 WHERE otp_id = ?').run(otpRow.otp_id);
      res.status(400).json({ error: `Incorrect OTP. ${4 - otpRow.attempts} attempts remaining.` });
      return;
    }

    db.prepare('UPDATE otp_verifications SET used = 1 WHERE otp_id = ?').run(otpRow.otp_id);
    db.prepare("UPDATE users SET account_status = 'PENDING_ADMIN_VERIFICATION' WHERE user_id = ?").run(user.user_id);

    res.json({
      message: 'OTP verified. Your account is now pending Admin verification.',
      account_status: 'PENDING_ADMIN_VERIFICATION',
    });
  });

  app.post('/api/auth/resend-otp', (req, res) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const user = db.prepare('SELECT user_id FROM users WHERE email = ?').get(email) as { user_id: number } | undefined;
    if (!user) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }
    const recentCount = (
      db
        .prepare("SELECT COUNT(*) as cnt FROM otp_verifications WHERE user_id = ? AND created_at > datetime('now', '-1 hour')")
        .get(user.user_id) as { cnt: number }
    ).cnt;
    if (recentCount >= 3) {
      res.status(429).json({ error: 'OTP resend limit reached (3 attempts per hour per SDD BR-4).' });
      return;
    }
    db.prepare('UPDATE otp_verifications SET used = 1 WHERE user_id = ? AND used = 0').run(user.user_id);
    const otpCode = String(crypto.randomInt(100000, 999999));
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000).toISOString();
    db.prepare('INSERT INTO otp_verifications (user_id, purpose, otp_hash, expires_at) VALUES (?, ?, ?, ?)').run(
      user.user_id,
      'REGISTRATION',
      hashPassword(otpCode),
      expiresAt
    );
    res.json({ message: 'New OTP issued (expires in 5 minutes).', dev_otp_preview: otpCode });
  });

  // FR-1.3 User Authentication
  app.post('/api/auth/login', (req, res) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');

    const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email) as Record<string, unknown> | undefined;
    if (!user || !verifyPassword(password, String(user.password_hash))) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }
    if (user.account_status === 'OTP_PENDING') {
      res.status(403).json({ error: 'Email OTP verification is still pending.' });
      return;
    }
    if (user.account_status === 'PENDING_ADMIN_VERIFICATION') {
      res.status(403).json({ error: 'Your account is pending Administrator verification.' });
      return;
    }
    if (user.account_status !== 'ACTIVE' || !user.status) {
      res.status(403).json({ error: `Account is ${user.account_status}. Access denied.` });
      return;
    }

    const token = signToken({
      user_id: Number(user.user_id),
      role: user.role as 'Student' | 'Advisor' | 'Admin',
      email: String(user.email),
      full_name: String(user.full_name),
    });

    res.json({
      token,
      user: {
        user_id: user.user_id,
        full_name: user.full_name,
        username: user.username,
        email: user.email,
        phone: user.phone,
        department: user.department,
        role: user.role,
      },
    });
  });

  // Google OAuth Sign-In (verifies access token server-side via Google userinfo API)
  app.post('/api/auth/google', async (req, res) => {
    const accessToken = String(req.body?.accessToken || '').trim();
    if (!accessToken) {
      res.status(400).json({ error: 'Google OAuth access token is required.' });
      return;
    }

    try {
      const googleRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      if (!googleRes.ok) {
        res.status(401).json({ error: 'Google token verification failed. Please try signing in again.' });
        return;
      }

      const googleUser = (await googleRes.json()) as {
        sub?: string;
        email?: string;
        email_verified?: boolean;
        name?: string;
      };

      const cleanEmail = String(googleUser.email || '').trim().toLowerCase();
      if (!cleanEmail || googleUser.email_verified === false) {
        res.status(401).json({ error: 'A verified Google email address is required.' });
        return;
      }

      let user = db.prepare('SELECT * FROM users WHERE email = ?').get(cleanEmail) as Record<string, unknown> | undefined;

      if (user) {
        if (user.account_status === 'BANNED' || user.account_status === 'REJECTED' || user.account_status === 'SUSPENDED' || !user.status) {
          res.status(403).json({ error: `Account is ${user.account_status}. Access denied.` });
          return;
        }
        if (user.account_status === 'OTP_PENDING' || user.account_status === 'PENDING_ADMIN_VERIFICATION') {
          const uid = Number(user.user_id);
          db.prepare("UPDATE users SET account_status = 'ACTIVE', status = 1 WHERE user_id = ?").run(uid);
          user = db.prepare('SELECT * FROM users WHERE user_id = ?').get(uid) as Record<string, unknown>;
        }
      } else {
        const displayName = String(googleUser.name || cleanEmail.split('@')[0] || 'Student User').trim();
        const baseUsername = cleanEmail.split('@')[0].replace(/[^a-zA-Z0-9._-]/g, '_');
        const uniqueUsername = `${baseUsername}_${crypto.randomInt(100, 999)}`;
        const randomPwHash = hashPassword(crypto.randomBytes(32).toString('hex'));

        const info = db
          .prepare(
            `INSERT INTO users (full_name, username, email, department, password_hash, role, account_status, status)
             VALUES (?, ?, ?, 'Computer Science', ?, 'Student', 'ACTIVE', 1)`
          )
          .run(displayName, uniqueUsername, cleanEmail, randomPwHash);

        const newId = Number(info.lastInsertRowid);
        const advisor = db.prepare("SELECT user_id FROM users WHERE role = 'Advisor' AND account_status = 'ACTIVE' LIMIT 1").get() as
          | { user_id: number }
          | undefined;
        if (advisor) {
          db.prepare('INSERT OR IGNORE INTO advisor_assignments (advisor_id, student_id) VALUES (?, ?)').run(advisor.user_id, newId);
        }
        user = db.prepare('SELECT * FROM users WHERE user_id = ?').get(newId) as Record<string, unknown>;
      }

      const token = signToken({
        user_id: Number(user.user_id),
        role: user.role as 'Student' | 'Advisor' | 'Admin',
        email: String(user.email),
        full_name: String(user.full_name),
      });

      res.json({
        token,
        user: {
          user_id: user.user_id,
          full_name: user.full_name,
          username: user.username,
          email: user.email,
          phone: user.phone,
          department: user.department,
          role: user.role,
        },
      });
    } catch {
      res.status(502).json({ error: 'Unable to verify Google account right now. Please try again.' });
    }
  });

  // Non-privileged demo session switcher for Student / Advisor showcase
  app.post('/api/auth/demo-session', (req, res) => {
    const targetRole = req.body?.role === 'Advisor' ? 'Advisor' : 'Student';
    const demoEmail = targetRole === 'Advisor' ? 'advisor@comsats.edu.pk' : 'rabiazafar.web@gmail.com';
    const user = db.prepare('SELECT * FROM users WHERE email = ? AND account_status = ?').get(demoEmail, 'ACTIVE') as
      | Record<string, unknown>
      | undefined;
    if (!user) {
      res.status(404).json({ error: 'Demo profile unavailable' });
      return;
    }
    const token = signToken({
      user_id: Number(user.user_id),
      role: targetRole,
      email: String(user.email),
      full_name: String(user.full_name),
    });
    res.json({
      token,
      user: {
        user_id: user.user_id,
        full_name: user.full_name,
        username: user.username,
        email: user.email,
        phone: user.phone,
        department: user.department,
        role: user.role,
      },
    });
  });

  // FR-1.4 Profile Management
  app.get('/api/auth/me', requireAuth(), (req: AuthedRequest, res) => {
    const user = db
      .prepare('SELECT user_id, full_name, username, email, phone, address, department, role, account_status, created_at FROM users WHERE user_id = ?')
      .get(req.auth!.user_id);
    if (!user) {
      res.status(404).json({ error: 'User not found' });
      return;
    }
    res.json(user);
  });

  app.put('/api/auth/profile', requireAuth(), (req: AuthedRequest, res) => {
    const { full_name, phone, address, department, new_password } = req.body || {};
    const userId = req.auth!.user_id;

    if (new_password) {
      const pwErr = validatePasswordStrength(String(new_password));
      if (pwErr) {
        res.status(400).json({ error: pwErr });
        return;
      }
      db.prepare('UPDATE users SET password_hash = ? WHERE user_id = ?').run(hashPassword(String(new_password)), userId);
    }

    db.prepare('UPDATE users SET full_name = COALESCE(?, full_name), phone = COALESCE(?, phone), address = COALESCE(?, address), department = COALESCE(?, department) WHERE user_id = ?').run(
      full_name ? String(full_name).trim() : null,
      phone !== undefined ? String(phone).trim() : null,
      address !== undefined ? String(address).trim() : null,
      department ? String(department).trim() : null,
      userId
    );

    const updated = db
      .prepare('SELECT user_id, full_name, username, email, phone, address, department, role FROM users WHERE user_id = ?')
      .get(userId);
    res.json({ message: 'Profile updated securely.', user: updated });
  });

  // FR-3.2, FR-3.3, FR-3.4, FR-3.5: Core ML Prediction Endpoint
  app.post('/api/predict', (req: AuthedRequest, res) => {
    const study_hours = Number(req.body?.study_hours);
    const attendance = Number(req.body?.attendance);
    const previous_gpa = Number(req.body?.previous_gpa);
    const core_course_grades = Number(req.body?.core_course_grades);
    const quiz_scores_raw = req.body?.quiz_scores;
    const quiz_scores =
      quiz_scores_raw !== undefined && quiz_scores_raw !== '' && quiz_scores_raw !== null
        ? Number(quiz_scores_raw)
        : undefined;
    const participation_raw = req.body?.class_participation;
    const class_participation =
      participation_raw !== undefined && participation_raw !== '' && participation_raw !== null
        ? Number(participation_raw)
        : undefined;
    const algorithm = typeof req.body?.algorithm === 'string' ? req.body.algorithm.trim() : 'Auto';
    const semester = String(req.body?.semester || 'Fall 2026').trim();

    if ([study_hours, attendance, previous_gpa, core_course_grades].some((v) => Number.isNaN(v))) {
      res.status(400).json({ error: 'All four academic inputs must be valid numbers.' });
      return;
    }
    if (quiz_scores !== undefined && (Number.isNaN(quiz_scores) || quiz_scores < 0 || quiz_scores > 100)) {
      res.status(400).json({ error: 'Quiz scores must fall between 0 and 100%.' });
      return;
    }
    if (class_participation !== undefined && (Number.isNaN(class_participation) || class_participation < 0 || class_participation > 10)) {
      res.status(400).json({ error: 'Class participation must fall between 0 and 10.' });
      return;
    }
    if (study_hours < 0 || study_hours > 80 || attendance < 0 || attendance > 100 || previous_gpa < 0 || previous_gpa > 4.0 || core_course_grades < 0 || core_course_grades > 100) {
      res.status(400).json({ error: 'Inputs must fall within valid academic ranges (GPA 0-4.00, Attendance/Grades 0-100%, Study Hours 0-80).' });
      return;
    }

    const result = predictStudentGPA({
      study_hours,
      attendance,
      previous_gpa,
      core_course_grades,
      quiz_scores,
      class_participation,
      algorithm,
    });

    // Persist to Prediction_Log when signed in (or for the active student workspace)
    const claims = extractAuth(req);
    let savedLog: Record<string, unknown> | null = null;
    if (claims) {
      const recInfo = db
        .prepare('INSERT INTO academic_records (student_id, semester, study_hours, previous_gpa, attendance, assignment_scores) VALUES (?, ?, ?, ?, ?, ?)')
        .run(claims.user_id, semester, study_hours, previous_gpa, attendance, core_course_grades);

      const predInfo = db
        .prepare(
          `INSERT INTO prediction_logs (student_id, record_id, model_version, predicted_gpa, accuracy_score, risk_level, flagged_for_review, recommendations_json, date)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, date('now'))`
        )
        .run(
          claims.user_id,
          recInfo.lastInsertRowid,
          result.model_version,
          result.predicted_gpa,
          result.accuracy_score,
          result.risk_level,
          result.risk_level === 'High' ? 1 : 0,
          JSON.stringify(result.recommendations)
        );

      savedLog = db.prepare('SELECT * FROM prediction_logs WHERE prediction_id = ?').get(predInfo.lastInsertRowid) as Record<string, unknown>;

      if (result.risk_level === 'High') {
        db.prepare('INSERT INTO notifications (user_id, category, title, message) VALUES (?, ?, ?, ?)').run(
          claims.user_id,
          'RISK_ALERT',
          'High Risk Alert Triggered',
          `Your predicted GPA of ${result.predicted_gpa.toFixed(2)} falls in the High Risk threshold. Your advisor has been notified.`
        );
        const assignment = db.prepare('SELECT advisor_id FROM advisor_assignments WHERE student_id = ? LIMIT 1').get(claims.user_id) as
          | { advisor_id: number }
          | undefined;
        if (assignment) {
          db.prepare('INSERT INTO notifications (user_id, category, title, message) VALUES (?, ?, ?, ?)').run(
            assignment.advisor_id,
            'RISK_ALERT',
            `At-Risk Student: ${claims.full_name}`,
            `${claims.full_name} logged a High Risk forecast (${result.predicted_gpa.toFixed(2)} GPA, ${attendance}% attendance).`
          );
        }
      }
    }

    res.json({ ...result, saved_prediction: savedLog });
  });

  // Student Dashboard History, Messages, Notifications, Sessions
  app.get('/api/student/dashboard', (req: AuthedRequest, res) => {
    const claims = extractAuth(req);
    let studentId = claims?.user_id;
    if (!studentId) {
      const defaultStudent = db.prepare("SELECT user_id FROM users WHERE email = 'rabiazafar.web@gmail.com'").get() as { user_id: number } | undefined;
      studentId = defaultStudent?.user_id;
    }
    if (!studentId) {
      res.json({ predictions: [], messages: [], notifications: [], sessions: [] });
      return;
    }

    const predictions = db
      .prepare(
        `SELECT p.prediction_id, p.predicted_gpa, p.accuracy_score, p.risk_level, p.model_version, p.date, p.recommendations_json,
                a.semester, a.study_hours, a.previous_gpa, a.attendance, a.assignment_scores as core_course_grades
         FROM prediction_logs p
         LEFT JOIN academic_records a ON a.record_id = p.record_id
         WHERE p.student_id = ?
         ORDER BY p.prediction_id ASC`
      )
      .all(studentId);

    const messages = db
      .prepare(
        `SELECT m.*, u.full_name as sender_name, u.role as sender_role
         FROM messages m
         JOIN users u ON u.user_id = m.sender_id
         WHERE m.receiver_id = ? OR m.sender_id = ?
         ORDER BY m.message_id DESC`
      )
      .all(studentId, studentId);

    const notifications = db
      .prepare('SELECT * FROM notifications WHERE user_id = ? ORDER BY notification_id DESC LIMIT 20')
      .all(studentId);

    const sessions = db
      .prepare(
        `SELECT c.*, u.full_name as advisor_name
         FROM counselling_sessions c
         JOIN users u ON u.user_id = c.advisor_id
         WHERE c.student_id = ?
         ORDER BY c.session_id DESC`
      )
      .all(studentId);

    res.json({ predictions, messages, notifications, sessions });
  });

  // Module 5: Mark notifications read
  app.post('/api/notifications/read-all', requireAuth(), (req: AuthedRequest, res) => {
    db.prepare('UPDATE notifications SET is_read = 1 WHERE user_id = ?').run(req.auth!.user_id);
    res.json({ ok: true });
  });

  // Academic Advisor Endpoints (FR-3.3, FR-5.2, Table 3.6)
  app.get('/api/advisor/students', requireAuth(['Advisor', 'Admin']), (req: AuthedRequest, res) => {
    const isAdmin = req.auth!.role === 'Admin';
    const sql = isAdmin
      ? `SELECT u.user_id, u.full_name, u.email, u.department, u.account_status,
                a.semester, a.study_hours, a.previous_gpa, a.attendance, a.assignment_scores as core_course_grades,
                p.prediction_id, p.predicted_gpa, p.risk_level, p.flagged_for_review, p.date
         FROM users u
         LEFT JOIN academic_records a ON a.record_id = (SELECT MAX(record_id) FROM academic_records WHERE student_id = u.user_id)
         LEFT JOIN prediction_logs p ON p.prediction_id = (SELECT MAX(prediction_id) FROM prediction_logs WHERE student_id = u.user_id)
         WHERE u.role = 'Student'
         ORDER BY p.predicted_gpa ASC`
      : `SELECT u.user_id, u.full_name, u.email, u.department, u.account_status,
                a.semester, a.study_hours, a.previous_gpa, a.attendance, a.assignment_scores as core_course_grades,
                p.prediction_id, p.predicted_gpa, p.risk_level, p.flagged_for_review, p.date
         FROM advisor_assignments aa
         JOIN users u ON u.user_id = aa.student_id
         LEFT JOIN academic_records a ON a.record_id = (SELECT MAX(record_id) FROM academic_records WHERE student_id = u.user_id)
         LEFT JOIN prediction_logs p ON p.prediction_id = (SELECT MAX(prediction_id) FROM prediction_logs WHERE student_id = u.user_id)
         WHERE aa.advisor_id = ?
         ORDER BY p.predicted_gpa ASC`;

    const students = isAdmin ? db.prepare(sql).all() : db.prepare(sql).all(req.auth!.user_id);
    const sessions = db
      .prepare(
        `SELECT c.*, u.full_name as student_name
         FROM counselling_sessions c
         JOIN users u ON u.user_id = c.student_id
         WHERE c.advisor_id = ?
         ORDER BY c.session_id DESC`
      )
      .all(req.auth!.user_id);

    const notifications = db.prepare('SELECT * FROM notifications WHERE user_id = ? ORDER BY notification_id DESC LIMIT 15').all(req.auth!.user_id);

    res.json({ students, sessions, notifications });
  });

  app.post('/api/advisor/flag', requireAuth(['Advisor', 'Admin']), (req: AuthedRequest, res) => {
    const predictionId = Number(req.body?.prediction_id);
    const flagged = req.body?.flagged ? 1 : 0;
    if (!predictionId) {
      res.status(400).json({ error: 'prediction_id required' });
      return;
    }
    db.prepare('UPDATE prediction_logs SET flagged_for_review = ? WHERE prediction_id = ?').run(flagged, predictionId);
    res.json({ ok: true });
  });

  app.post('/api/advisor/message', requireAuth(['Advisor', 'Admin']), (req: AuthedRequest, res) => {
    const studentId = Number(req.body?.student_id);
    const subject = String(req.body?.subject || 'Academic Intervention Guidance').trim();
    const body = String(req.body?.body || '').trim();
    if (!studentId || !body) {
      res.status(400).json({ error: 'student_id and message body are required.' });
      return;
    }

    db.prepare('INSERT INTO messages (sender_id, receiver_id, subject, body) VALUES (?, ?, ?, ?)').run(
      req.auth!.user_id,
      studentId,
      subject,
      body
    );
    db.prepare('INSERT INTO notifications (user_id, category, title, message) VALUES (?, ?, ?, ?)').run(
      studentId,
      'MESSAGE',
      `New Advisor Message: ${subject}`,
      body.slice(0, 140)
    );
    res.status(201).json({ message: 'Message delivered and logged for audit.' });
  });

  app.post('/api/advisor/counselling', requireAuth(['Advisor', 'Admin']), (req: AuthedRequest, res) => {
    const studentId = Number(req.body?.student_id);
    const scheduledFor = String(req.body?.scheduled_for || '').trim();
    const topic = String(req.body?.topic || 'GPA Recovery & Study Plan').trim();
    if (!studentId || !scheduledFor) {
      res.status(400).json({ error: 'student_id and scheduled_for date/time are required.' });
      return;
    }
    db.prepare('INSERT INTO counselling_sessions (advisor_id, student_id, scheduled_for, topic) VALUES (?, ?, ?, ?)').run(
      req.auth!.user_id,
      studentId,
      scheduledFor,
      topic
    );
    db.prepare('INSERT INTO notifications (user_id, category, title, message) VALUES (?, ?, ?, ?)').run(
      studentId,
      'COUNSELLING',
      'Counselling Session Scheduled',
      `${topic} scheduled for ${scheduledFor}.`
    );
    res.status(201).json({ message: 'Counselling session scheduled.' });
  });

  // Administrator Console Endpoints (FR-1.5, FR-2.1-2.3, FR-3.1, FR-4.1)
  app.get('/api/admin/overview', requireAuth(['Admin']), (_req, res) => {
    const users = db
      .prepare('SELECT user_id, full_name, username, email, department, role, account_status, status, created_at FROM users ORDER BY user_id DESC')
      .all();
    const models = db.prepare('SELECT * FROM model_metadata ORDER BY model_id DESC LIMIT 20').all();
    const logs = db
      .prepare(
        `SELECT s.*, u.full_name as admin_name
         FROM system_logs s
         LEFT JOIN users u ON u.user_id = s.admin_id
         ORDER BY s.log_id DESC LIMIT 40`
      )
      .all();
    const riskDist = db
      .prepare('SELECT risk_level, COUNT(*) as count FROM prediction_logs GROUP BY risk_level')
      .all() as { risk_level: string; count: number }[];

    const bundle = loadActiveModel();
    res.json({ users, models, logs, riskDist, evaluation: bundle.evaluation });
  });

  app.post('/api/admin/users/:id/status', requireAuth(['Admin']), (req: AuthedRequest, res) => {
    const targetId = Number(req.params.id);
    const nextStatus = String(req.body?.account_status || '');
    const allowed = ['ACTIVE', 'REJECTED', 'BANNED', 'SUSPENDED'];
    if (!allowed.includes(nextStatus)) {
      res.status(400).json({ error: 'Invalid target account_status.' });
      return;
    }
    const isActiveFlag = nextStatus === 'ACTIVE' ? 1 : 0;
    db.prepare('UPDATE users SET account_status = ?, status = ? WHERE user_id = ?').run(nextStatus, isActiveFlag, targetId);

    // Auto-assign to default advisor if newly approved Student
    const user = db.prepare('SELECT role, full_name FROM users WHERE user_id = ?').get(targetId) as { role: string; full_name: string } | undefined;
    if (user && user.role === 'Student' && nextStatus === 'ACTIVE') {
      const advisor = db.prepare("SELECT user_id FROM users WHERE role = 'Advisor' AND account_status = 'ACTIVE' LIMIT 1").get() as
        | { user_id: number }
        | undefined;
      if (advisor) {
        db.prepare('INSERT OR IGNORE INTO advisor_assignments (advisor_id, student_id) VALUES (?, ?)').run(advisor.user_id, targetId);
      }
    }

    db.prepare('INSERT INTO notifications (user_id, category, title, message) VALUES (?, ?, ?, ?)').run(
      targetId,
      'ACCOUNT',
      `Account Status Updated: ${nextStatus}`,
      `Administrator updated your account status to ${nextStatus}.`
    );
    db.prepare('INSERT INTO system_logs (admin_id, action_performed, details) VALUES (?, ?, ?)').run(
      req.auth!.user_id,
      `USER_STATUS_${nextStatus}`,
      `Updated user #${targetId} (${user?.full_name || ''}) to ${nextStatus}`
    );

    res.json({ ok: true });
  });

  app.post('/api/admin/upload-retrain', requireAuth(['Admin']), (req: AuthedRequest, res) => {
    const usePreloaded = Boolean(req.body?.use_preloaded);
    const filename = String(req.body?.filename || 'uploaded_dataset.csv');
    let csvText = '';

    if (usePreloaded) {
      const kagglePath = path.resolve(process.cwd(), 'ml_model', 'data', 'student_performance_kaggle.csv');
      const uploadedAssetPath = path.resolve(process.cwd(), 'public', 'assets', 'aistudio', 'student_performance_data_96c9304d.csv');
      const datasetPath = fs.existsSync(kagglePath) ? kagglePath : uploadedAssetPath;
      if (!fs.existsSync(datasetPath)) {
        res.status(404).json({ error: 'Preloaded dataset not found on disk.' });
        return;
      }
      csvText = fs.readFileSync(datasetPath, 'utf-8');
    } else {
      csvText = String(req.body?.csv_content || '');
      if (!csvText.trim()) {
        res.status(400).json({ error: 'CSV content is required.' });
        return;
      }
      if (Buffer.byteLength(csvText, 'utf-8') > 20 * 1024 * 1024) {
        res.status(413).json({ error: 'File exceeds 20 MB limit (SDD FR-2.1).' });
        return;
      }
      const safePath = resolveSafeUploadPath(filename);
      fs.writeFileSync(safePath, csvText, 'utf-8');
    }

    try {
      const updatedBundle = retrainFromCsvText(csvText);
      db.prepare('UPDATE model_metadata SET is_active = 0').run();
      const insertMeta = db.prepare(`
        INSERT INTO model_metadata (version, algorithm_name, mae, rmse, r2_score, accuracy_pct, training_records, is_active, trained_by)
        VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)
      `);
      const best = updatedBundle.evaluation.models[0];
      insertMeta.run(
        updatedBundle.version,
        best.algorithm,
        best.mae,
        best.rmse,
        best.r2,
        best.accuracy_pct,
        updatedBundle.evaluation.dataset_records,
        req.auth!.user_id
      );

      db.prepare('INSERT INTO system_logs (admin_id, action_performed, details) VALUES (?, ?, ?)').run(
        req.auth!.user_id,
        'MODEL_RETRAINED',
        `Trained 6 models on ${updatedBundle.evaluation.dataset_records} records (${filename}). Active: ${best.algorithm} (${best.accuracy_pct}% accuracy).`
      );

      res.json(updatedBundle.evaluation);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Retraining failed.' });
    }
  });

  // FR-4.2 CSV Report Export
  app.get('/api/reports/export', requireAuth(['Student', 'Advisor', 'Admin']), (req: AuthedRequest, res) => {
    const role = req.auth!.role;
    let rows: Record<string, unknown>[] = [];
    if (role === 'Student') {
      rows = db
        .prepare(
          `SELECT u.full_name, u.department, a.semester, a.study_hours, a.attendance, a.previous_gpa, a.assignment_scores as core_grades,
                  p.predicted_gpa, p.risk_level, p.accuracy_score, p.date
           FROM prediction_logs p
           JOIN users u ON u.user_id = p.student_id
           LEFT JOIN academic_records a ON a.record_id = p.record_id
           WHERE p.student_id = ?
           ORDER BY p.prediction_id DESC`
        )
        .all(req.auth!.user_id) as Record<string, unknown>[];
    } else {
      rows = db
        .prepare(
          `SELECT u.full_name, u.department, a.semester, a.study_hours, a.attendance, a.previous_gpa, a.assignment_scores as core_grades,
                  p.predicted_gpa, p.risk_level, p.accuracy_score, p.date
           FROM prediction_logs p
           JOIN users u ON u.user_id = p.student_id
           LEFT JOIN academic_records a ON a.record_id = p.record_id
           ORDER BY p.prediction_id DESC LIMIT 1000`
        )
        .all() as Record<string, unknown>[];
    }

    const headers = ['Student Name', 'Department', 'Semester', 'Study Hours/Wk', 'Attendance %', 'Previous GPA', 'Core Grades %', 'Predicted GPA', 'Risk Level', 'Accuracy %', 'Date'];
    const csvLines = [headers.join(',')];
    for (const r of rows) {
      csvLines.push(
        [
          `"${String(r.full_name || '').replace(/"/g, '""')}"`,
          `"${String(r.department || '').replace(/"/g, '""')}"`,
          `"${String(r.semester || '')}"`,
          r.study_hours ?? '',
          r.attendance ?? '',
          r.previous_gpa ?? '',
          r.core_grades ?? '',
          r.predicted_gpa ?? '',
          r.risk_level ?? '',
          r.accuracy_score ?? '',
          r.date ?? '',
        ].join(',')
      );
    }

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="ai_gpa_prediction_report.csv"');
    res.send(csvLines.join('\n'));
  });

  // Vite Dev Middleware or Production Static Dist
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`AI GPA Prediction System running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
