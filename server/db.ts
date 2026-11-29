import crypto from 'crypto';
import fs from 'fs';
import { DatabaseSync } from 'node:sqlite';
import path from 'path';
import { loadActiveModel } from './mlEngine';

const DB_PATH = path.resolve(process.cwd(), 'gpa_predictor.db');
const db = new DatabaseSync(DB_PATH);

db.exec('PRAGMA foreign_keys = ON;');

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, key] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(key, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

export function initDatabase(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      user_id INTEGER PRIMARY KEY AUTOINCREMENT,
      full_name TEXT NOT NULL,
      username TEXT NOT NULL UNIQUE,
      email TEXT NOT NULL UNIQUE,
      phone TEXT DEFAULT '',
      address TEXT DEFAULT '',
      department TEXT DEFAULT 'Computer Science',
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('Student', 'Advisor', 'Admin')),
      account_status TEXT NOT NULL DEFAULT 'OTP_PENDING'
        CHECK(account_status IN ('OTP_PENDING', 'PENDING_ADMIN_VERIFICATION', 'ACTIVE', 'REJECTED', 'BANNED', 'SUSPENDED')),
      status INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS otp_verifications (
      otp_id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      purpose TEXT NOT NULL DEFAULT 'REGISTRATION',
      otp_hash TEXT NOT NULL,
      attempts INTEGER NOT NULL DEFAULT 0,
      resend_count INTEGER NOT NULL DEFAULT 0,
      expires_at TEXT NOT NULL,
      used INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS advisor_assignments (
      assignment_id INTEGER PRIMARY KEY AUTOINCREMENT,
      advisor_id INTEGER NOT NULL,
      student_id INTEGER NOT NULL,
      assigned_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(advisor_id, student_id),
      FOREIGN KEY (advisor_id) REFERENCES users(user_id) ON DELETE CASCADE,
      FOREIGN KEY (student_id) REFERENCES users(user_id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS academic_records (
      record_id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL,
      semester TEXT NOT NULL DEFAULT 'Fall 2026',
      study_hours REAL NOT NULL,
      previous_gpa REAL NOT NULL,
      attendance REAL NOT NULL,
      assignment_scores REAL NOT NULL,
      recorded_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (student_id) REFERENCES users(user_id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS model_metadata (
      model_id INTEGER PRIMARY KEY AUTOINCREMENT,
      version TEXT NOT NULL UNIQUE,
      algorithm_name TEXT NOT NULL,
      mae REAL NOT NULL,
      rmse REAL NOT NULL,
      r2_score REAL NOT NULL,
      accuracy_pct REAL NOT NULL,
      training_records INTEGER NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 0,
      trained_by INTEGER DEFAULT NULL,
      trained_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS prediction_logs (
      prediction_id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL,
      record_id INTEGER DEFAULT NULL,
      model_version TEXT NOT NULL,
      predicted_gpa REAL NOT NULL,
      accuracy_score REAL NOT NULL,
      risk_level TEXT NOT NULL CHECK(risk_level IN ('Low', 'Medium', 'High')),
      flagged_for_review INTEGER NOT NULL DEFAULT 0,
      recommendations_json TEXT DEFAULT '[]',
      date TEXT NOT NULL DEFAULT (date('now')),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (student_id) REFERENCES users(user_id) ON DELETE CASCADE,
      FOREIGN KEY (record_id) REFERENCES academic_records(record_id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS system_logs (
      log_id INTEGER PRIMARY KEY AUTOINCREMENT,
      admin_id INTEGER DEFAULT NULL,
      action_performed TEXT NOT NULL,
      details TEXT DEFAULT '',
      timestamp TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (admin_id) REFERENCES users(user_id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS messages (
      message_id INTEGER PRIMARY KEY AUTOINCREMENT,
      sender_id INTEGER NOT NULL,
      receiver_id INTEGER NOT NULL,
      subject TEXT NOT NULL DEFAULT 'Academic Advising Note',
      body TEXT NOT NULL,
      is_read INTEGER NOT NULL DEFAULT 0,
      sent_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (sender_id) REFERENCES users(user_id) ON DELETE CASCADE,
      FOREIGN KEY (receiver_id) REFERENCES users(user_id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS notifications (
      notification_id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      category TEXT NOT NULL DEFAULT 'PREDICTION',
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS counselling_sessions (
      session_id INTEGER PRIMARY KEY AUTOINCREMENT,
      advisor_id INTEGER NOT NULL,
      student_id INTEGER NOT NULL,
      scheduled_for TEXT NOT NULL,
      topic TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'SCHEDULED',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (advisor_id) REFERENCES users(user_id) ON DELETE CASCADE,
      FOREIGN KEY (student_id) REFERENCES users(user_id) ON DELETE CASCADE
    );
  `);

  // Sync model metadata from trained Python ML artifacts
  try {
    const bundle = loadActiveModel();
    const activeRow = db
      .prepare('SELECT version, training_records FROM model_metadata WHERE is_active = 1 ORDER BY model_id DESC LIMIT 1')
      .get() as { version: string; training_records: number } | undefined;
    const expectedPrefix = `${bundle.version}_0`;
    if (
      !activeRow ||
      (activeRow.version !== bundle.version && activeRow.version !== expectedPrefix) ||
      activeRow.training_records !== bundle.evaluation.dataset_records
    ) {
      db.prepare('UPDATE model_metadata SET is_active = 0').run();
      const insertModel = db.prepare(`
        INSERT OR REPLACE INTO model_metadata (version, algorithm_name, mae, rmse, r2_score, accuracy_pct, training_records, is_active)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `);
      bundle.evaluation.models.forEach((m, idx) => {
        insertModel.run(
          `${bundle.version}_${idx}`,
          m.algorithm,
          m.mae,
          m.rmse,
          m.r2,
          m.accuracy_pct,
          bundle.evaluation.dataset_records,
          idx === 0 ? 1 : 0
        );
      });
    }
  } catch {
    // Fallback if artifact missing
  }

  // Seed sample Students & Academic Advisor (non-privileged demo profiles; Admin is claimed securely on first run)
  const userCount = (db.prepare('SELECT COUNT(*) as cnt FROM users').get() as { cnt: number }).cnt;
  if (userCount === 0) {
    const demoPassHash = hashPassword('DemoPass@2026'); // Demo non-admin workspace accounts only
    const insertUser = db.prepare(`
      INSERT INTO users (full_name, username, email, phone, address, department, password_hash, role, account_status, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
    `);

    const advisorId = Number(
      insertUser.run('Yasmeen Jana', 'yasmeen.jana', 'advisor@comsats.edu.pk', '+92-300-5550101', 'COMSATS Vehari Campus', 'Computer Science', demoPassHash, 'Advisor', 'ACTIVE').lastInsertRowid
    );

    const students = [
      { name: 'Rabia Zafar', user: 'rabia.zafar', email: 'rabiazafar.web@gmail.com', dept: 'Computer Science', sh: 22, att: 94, prev: 3.68, core: 91, pred: 3.85, risk: 'Low', status: 'ACTIVE' },
      { name: 'Maya Patel', user: 'maya.patel', email: 'maya.patel@comsats.edu.pk', dept: 'Computer Science', sh: 19, att: 91, prev: 3.42, core: 86, pred: 3.58, risk: 'Low', status: 'ACTIVE' },
      { name: 'Ethan Brooks', user: 'ethan.brooks', email: 'ethan.brooks@comsats.edu.pk', dept: 'Data Science', sh: 13, att: 76, prev: 2.88, core: 74, pred: 2.84, risk: 'Medium', status: 'ACTIVE' },
      { name: 'Sofia Nguyen', user: 'sofia.nguyen', email: 'sofia.nguyen@comsats.edu.pk', dept: 'Software Engineering', sh: 24, att: 96, prev: 3.76, core: 93, pred: 3.89, risk: 'Low', status: 'ACTIVE' },
      { name: 'Jordan Lee', user: 'jordan.lee', email: 'jordan.lee@comsats.edu.pk', dept: 'Information Systems', sh: 8, att: 62, prev: 2.25, core: 59, pred: 2.18, risk: 'High', status: 'ACTIVE' },
      { name: 'Zainab Tariq', user: 'zainab.tariq', email: 'zainab.tariq@comsats.edu.pk', dept: 'Computer Science', sh: 16, att: 85, prev: 3.10, core: 80, pred: 3.16, risk: 'Low', status: 'PENDING_ADMIN_VERIFICATION' },
    ];

    const insertAssign = db.prepare('INSERT INTO advisor_assignments (advisor_id, student_id) VALUES (?, ?)');
    const insertRec = db.prepare('INSERT INTO academic_records (student_id, semester, study_hours, previous_gpa, attendance, assignment_scores) VALUES (?, ?, ?, ?, ?, ?)');
    const insertPred = db.prepare(`
      INSERT INTO prediction_logs (student_id, record_id, model_version, predicted_gpa, accuracy_score, risk_level, flagged_for_review, recommendations_json, date)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insertMsg = db.prepare('INSERT INTO messages (sender_id, receiver_id, subject, body) VALUES (?, ?, ?, ?)');
    const insertNotif = db.prepare('INSERT INTO notifications (user_id, category, title, message) VALUES (?, ?, ?, ?)');

    students.forEach((s, i) => {
      const sid = Number(
        insertUser.run(s.name, s.user, s.email, `+92-300-555020${i}`, 'Vehari Campus', s.dept, demoPassHash, 'Student', s.status).lastInsertRowid
      );
      if (s.status === 'ACTIVE') {
        insertAssign.run(advisorId, sid);
        const recId = Number(insertRec.run(sid, 'Fall 2026', s.sh, s.prev, s.att, s.core).lastInsertRowid);
        insertPred.run(
          sid,
          recId,
          'v2026_neural_net',
          s.pred,
          99.27,
          s.risk,
          s.risk === 'High' ? 1 : 0,
          JSON.stringify([
            s.risk === 'High'
              ? 'Immediate advisor consultation recommended; raise attendance above 80%.'
              : 'Maintain weekly spaced recall and core assignment consistency.',
          ]),
          '2026-11-28'
        );

        // Add historical semesters for Rabia Zafar so trend chart starts with authentic DB records
        if (s.user === 'rabia.zafar') {
          const hist = [
            { sem: 'Spring 2025', sh: 16, att: 84, prev: 3.25, core: 81, pred: 3.38, date: '2025-05-15' },
            { sem: 'Fall 2025', sh: 18, att: 88, prev: 3.38, core: 85, pred: 3.52, date: '2025-12-10' },
            { sem: 'Spring 2026', sh: 20, att: 91, prev: 3.52, core: 88, pred: 3.68, date: '2026-05-18' },
          ];
          for (const h of hist) {
            const hRecId = Number(insertRec.run(sid, h.sem, h.sh, h.prev, h.att, h.core).lastInsertRowid);
            insertPred.run(sid, hRecId, 'v2026_neural_net', h.pred, 99.1, 'Low', 0, '["Consistent upward academic trajectory."]', h.date);
          }
          insertMsg.run(
            advisorId,
            sid,
            'Mid-Semester Check-In',
            'Great momentum this term, Rabia! Keep your study hours steady around 20-22 hrs/week to secure your 3.85 target.'
          );
          insertNotif.run(sid, 'PREDICTION', 'GPA Forecast Updated', 'Your Fall 2026 forecast is 3.85 / 4.00 (Low Risk).');
        }
        if (s.risk === 'High') {
          insertNotif.run(advisorId, 'RISK_ALERT', `High Risk Alert: ${s.name}`, `${s.name} is projected at ${s.pred} GPA (${s.att}% attendance).`);
        }
      }
    });

    db.prepare('INSERT INTO system_logs (admin_id, action_performed, details) VALUES (NULL, ?, ?)').run(
      'SYSTEM_INITIALIZED',
      'Initialized 3NF schema and trained Neural Network / XGBoost GPA models on 1,500 records.'
    );
  }

  // Idempotent migration so any prior seeded Alex Johnson record becomes Rabia Zafar
  const legacyStudent = db
    .prepare("SELECT user_id FROM users WHERE email = 'alex.johnson@comsats.edu.pk'")
    .get() as { user_id: number } | undefined;
  const rabiaStudent = db
    .prepare("SELECT user_id FROM users WHERE email = 'rabiazafar.web@gmail.com'")
    .get() as { user_id: number } | undefined;
  if (legacyStudent && !rabiaStudent) {
    db.prepare(
      "UPDATE users SET full_name = 'Rabia Zafar', username = 'rabia.zafar', email = 'rabiazafar.web@gmail.com' WHERE user_id = ?"
    ).run(legacyStudent.user_id);
    db.prepare("UPDATE messages SET body = replace(body, 'Alex', 'Rabia') WHERE receiver_id = ?").run(
      legacyStudent.user_id
    );
  }
}

export function getDb(): DatabaseSync {
  return db;
}

export function hasAdminUser(): boolean {
  const row = db.prepare("SELECT COUNT(*) as cnt FROM users WHERE role = 'Admin' AND account_status = 'ACTIVE'").get() as { cnt: number };
  return row.cnt > 0;
}

export function resolveSafeUploadPath(filename: string): string {
  const uploadDir = path.resolve(process.cwd(), 'uploads');
  fs.mkdirSync(uploadDir, { recursive: true });
  const safeName = path.basename(filename).replace(/[^a-zA-Z0-9._-]/g, '_');
  const resolved = path.resolve(uploadDir, safeName);
  if (!resolved.startsWith(uploadDir + path.sep)) {
    throw new Error('Invalid file path');
  }
  return resolved;
}
