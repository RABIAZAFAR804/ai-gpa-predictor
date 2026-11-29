-- AI Based GPA Prediction System - MySQL 8.x Database Schema (SDD Section 4.7 - 4.9)
-- Normalized to Third Normal Form (3NF) with Primary Keys, Foreign Keys, CHECK constraints, and Indexes

CREATE DATABASE IF NOT EXISTS ai_gpa_predictor
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE ai_gpa_predictor;

-- 1. User Table (SDD Table 4.1 & Table 4.5)
CREATE TABLE IF NOT EXISTS users (
  user_id INT AUTO_INCREMENT PRIMARY KEY,
  full_name VARCHAR(100) NOT NULL,
  username VARCHAR(60) NOT NULL UNIQUE,
  email VARCHAR(150) NOT NULL UNIQUE,
  phone VARCHAR(30) DEFAULT NULL,
  address VARCHAR(255) DEFAULT NULL,
  department VARCHAR(100) DEFAULT 'Computer Science',
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('Student', 'Advisor', 'Admin') NOT NULL DEFAULT 'Student',
  account_status ENUM('OTP_PENDING', 'PENDING_ADMIN_VERIFICATION', 'ACTIVE', 'REJECTED', 'BANNED', 'SUSPENDED') NOT NULL DEFAULT 'OTP_PENDING',
  status BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_users_email (email),
  INDEX idx_users_role_status (role, account_status)
) ENGINE=InnoDB;

-- 2. OTP Verification Table (SDD FR-1.2 & Table 3.3)
CREATE TABLE IF NOT EXISTS otp_verifications (
  otp_id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  purpose ENUM('REGISTRATION', 'PASSWORD_RESET', 'CONTACT_CHANGE') NOT NULL DEFAULT 'REGISTRATION',
  otp_hash VARCHAR(255) NOT NULL,
  attempts INT NOT NULL DEFAULT 0,
  resend_count INT NOT NULL DEFAULT 0,
  expires_at DATETIME NOT NULL,
  used BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_otp_user FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE,
  INDEX idx_otp_user (user_id, purpose)
) ENGINE=InnoDB;

-- 3. Advisor-Student Assignment Mapping (SDD Table 3.6 & Class Diagram)
CREATE TABLE IF NOT EXISTS advisor_assignments (
  assignment_id INT AUTO_INCREMENT PRIMARY KEY,
  advisor_id INT NOT NULL,
  student_id INT NOT NULL,
  assigned_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_advisor_student (advisor_id, student_id),
  CONSTRAINT fk_assign_advisor FOREIGN KEY (advisor_id) REFERENCES users(user_id) ON DELETE CASCADE,
  CONSTRAINT fk_assign_student FOREIGN KEY (student_id) REFERENCES users(user_id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- 4. Academic Record Table (SDD Table 4.2 & Table 4.6)
CREATE TABLE IF NOT EXISTS academic_records (
  record_id INT AUTO_INCREMENT PRIMARY KEY,
  student_id INT NOT NULL,
  semester VARCHAR(40) NOT NULL DEFAULT 'Fall 2026',
  study_hours DECIMAL(5,2) NOT NULL DEFAULT 15.00,
  previous_gpa DECIMAL(3,2) NOT NULL,
  attendance DECIMAL(5,2) NOT NULL,
  assignment_scores DECIMAL(5,2) NOT NULL,
  quiz_scores DECIMAL(5,2) DEFAULT NULL,
  recorded_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_academic_student FOREIGN KEY (student_id) REFERENCES users(user_id) ON DELETE CASCADE,
  CONSTRAINT chk_attendance_range CHECK (attendance >= 0 AND attendance <= 100),
  CONSTRAINT chk_prev_gpa_range CHECK (previous_gpa >= 0 AND previous_gpa <= 4.00),
  CONSTRAINT chk_assignment_range CHECK (assignment_scores >= 0 AND assignment_scores <= 100),
  INDEX idx_academic_student (student_id, semester)
) ENGINE=InnoDB;

-- 5. Model Metadata Table (SDD Section 4.9.2 & FR-3.1)
CREATE TABLE IF NOT EXISTS model_metadata (
  model_id INT AUTO_INCREMENT PRIMARY KEY,
  version VARCHAR(50) NOT NULL UNIQUE,
  algorithm_name VARCHAR(80) NOT NULL,
  mae DECIMAL(6,4) NOT NULL,
  rmse DECIMAL(6,4) NOT NULL,
  r2_score DECIMAL(6,4) NOT NULL,
  accuracy_pct DECIMAL(5,2) NOT NULL,
  training_records INT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT FALSE,
  trained_by INT DEFAULT NULL,
  trained_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_model_admin FOREIGN KEY (trained_by) REFERENCES users(user_id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- 6. Prediction Log Table (SDD Table 4.3 & Table 4.7)
CREATE TABLE IF NOT EXISTS prediction_logs (
  prediction_id INT AUTO_INCREMENT PRIMARY KEY,
  student_id INT NOT NULL,
  record_id INT DEFAULT NULL,
  model_version VARCHAR(50) NOT NULL DEFAULT 'v1.0',
  predicted_gpa DECIMAL(3,2) NOT NULL,
  accuracy_score DECIMAL(5,2) NOT NULL,
  risk_level ENUM('Low', 'Medium', 'High') NOT NULL DEFAULT 'Low',
  flagged_for_review BOOLEAN NOT NULL DEFAULT FALSE,
  recommendations_json JSON DEFAULT NULL,
  date DATE NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_pred_student FOREIGN KEY (student_id) REFERENCES users(user_id) ON DELETE CASCADE,
  CONSTRAINT fk_pred_record FOREIGN KEY (record_id) REFERENCES academic_records(record_id) ON DELETE SET NULL,
  CONSTRAINT chk_pred_gpa CHECK (predicted_gpa >= 0 AND predicted_gpa <= 4.00),
  CONSTRAINT chk_accuracy_score CHECK (accuracy_score >= 0 AND accuracy_score <= 100),
  INDEX idx_pred_student_date (student_id, date),
  INDEX idx_pred_risk (risk_level)
) ENGINE=InnoDB;

-- 7. System Log Table (SDD Table 4.4 & Table 4.8)
CREATE TABLE IF NOT EXISTS system_logs (
  log_id INT AUTO_INCREMENT PRIMARY KEY,
  admin_id INT DEFAULT NULL,
  action_performed VARCHAR(255) NOT NULL,
  details TEXT DEFAULT NULL,
  timestamp TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_syslog_admin FOREIGN KEY (admin_id) REFERENCES users(user_id) ON DELETE SET NULL,
  INDEX idx_syslog_time (timestamp)
) ENGINE=InnoDB;

-- 8. Advisor-to-Student Messages (SDD FR-5.2)
CREATE TABLE IF NOT EXISTS messages (
  message_id INT AUTO_INCREMENT PRIMARY KEY,
  sender_id INT NOT NULL,
  receiver_id INT NOT NULL,
  subject VARCHAR(150) NOT NULL DEFAULT 'Academic Advising Note',
  body TEXT NOT NULL,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  sent_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_msg_sender FOREIGN KEY (sender_id) REFERENCES users(user_id) ON DELETE CASCADE,
  CONSTRAINT fk_msg_receiver FOREIGN KEY (receiver_id) REFERENCES users(user_id) ON DELETE CASCADE,
  INDEX idx_msg_receiver (receiver_id, sent_at)
) ENGINE=InnoDB;

-- 9. Notifications Table (SDD FR-5.1)
CREATE TABLE IF NOT EXISTS notifications (
  notification_id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  category ENUM('PREDICTION', 'RISK_ALERT', 'MESSAGE', 'ACCOUNT', 'COUNSELLING') NOT NULL DEFAULT 'PREDICTION',
  title VARCHAR(150) NOT NULL,
  message TEXT NOT NULL,
  channel ENUM('IN_APP', 'EMAIL', 'SMS') NOT NULL DEFAULT 'IN_APP',
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_notif_user FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE,
  INDEX idx_notif_user (user_id, is_read)
) ENGINE=InnoDB;

-- 10. Counselling Sessions Table (SDD Section 2.5.2 & Figure 3.4)
CREATE TABLE IF NOT EXISTS counselling_sessions (
  session_id INT AUTO_INCREMENT PRIMARY KEY,
  advisor_id INT NOT NULL,
  student_id INT NOT NULL,
  scheduled_for DATETIME NOT NULL,
  topic VARCHAR(200) NOT NULL,
  status ENUM('SCHEDULED', 'COMPLETED', 'CANCELLED') NOT NULL DEFAULT 'SCHEDULED',
  notes TEXT DEFAULT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_cs_advisor FOREIGN KEY (advisor_id) REFERENCES users(user_id) ON DELETE CASCADE,
  CONSTRAINT fk_cs_student FOREIGN KEY (student_id) REFERENCES users(user_id) ON DELETE CASCADE
) ENGINE=InnoDB;
