export type UserRole = 'Student' | 'Advisor' | 'Admin';

export interface UserProfile {
  user_id: number;
  full_name: string;
  username?: string;
  email: string;
  phone?: string;
  address?: string;
  department?: string;
  role: UserRole;
  account_status?: string;
}

export interface ModelPredictionItem {
  algorithm: string;
  predicted_gpa: number;
  risk_level: 'Low' | 'Medium' | 'High';
  mae: number;
  rmse: number;
  r2: number;
  accuracy_pct: number;
  is_selected: boolean;
  is_best: boolean;
}

export interface PredictionOutput {
  predicted_gpa: number;
  risk_level: 'Low' | 'Medium' | 'High';
  accuracy_score: number;
  model_version: string;
  algorithm: string;
  model_predictions: ModelPredictionItem[];
  factor_impacts: {
    label: string;
    impact: string;
    delta: number;
    status: 'positive' | 'neutral' | 'attention';
  }[];
  recommendations: string[];
  study_plan: {
    day: string;
    focus: string;
    hours: number;
  }[];
  performance_boost: {
    action: string;
    estimated_gain: string;
    target_gpa: number;
  }[];
}

export interface StudentPredictionRow {
  prediction_id: number;
  predicted_gpa: number;
  accuracy_score: number;
  risk_level: 'Low' | 'Medium' | 'High';
  model_version: string;
  date: string;
  recommendations_json: string;
  semester: string;
  study_hours: number;
  previous_gpa: number;
  attendance: number;
  core_course_grades: number;
}

export interface MessageItem {
  message_id: number;
  sender_id: number;
  receiver_id: number;
  sender_name: string;
  sender_role: string;
  subject: string;
  body: string;
  sent_at: string;
}

export interface NotificationItem {
  notification_id: number;
  category: string;
  title: string;
  message: string;
  is_read: number;
  created_at: string;
}

export interface CounsellingSession {
  session_id: number;
  advisor_name?: string;
  student_name?: string;
  scheduled_for: string;
  topic: string;
  status: string;
}

export interface AdvisorStudentRow {
  user_id: number;
  full_name: string;
  email: string;
  department: string;
  semester: string | null;
  study_hours: number | null;
  previous_gpa: number | null;
  attendance: number | null;
  core_course_grades: number | null;
  prediction_id: number | null;
  predicted_gpa: number | null;
  risk_level: 'Low' | 'Medium' | 'High' | null;
  flagged_for_review: number | null;
  date: string | null;
}

export interface ModelMetric {
  algorithm: string;
  mae: number;
  rmse: number;
  r2: number;
  accuracy_pct: number;
}

export interface EvaluationReport {
  version: string;
  trained_at: string;
  dataset_records: number;
  train_records: number;
  test_records: number;
  best_algorithm: string;
  best_accuracy_pct: number;
  best_r2: number;
  models: ModelMetric[];
}

export interface SystemLogRow {
  log_id: number;
  admin_name: string | null;
  action_performed: string;
  details: string;
  timestamp: string;
}
