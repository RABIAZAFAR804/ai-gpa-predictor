-- Seed data for MySQL 8.x (AI Based GPA Prediction System)
-- Run after schema.sql. Admin accounts should be created via the first-run setup UI or environment config.

USE ai_gpa_predictor;

INSERT INTO model_metadata (version, algorithm_name, mae, rmse, r2_score, accuracy_pct, training_records, is_active)
VALUES
  ('v20261129_linear', 'Linear Regression', 0.0417, 0.0658, 0.9852, 98.96, 4000, TRUE),
  ('v20261129_neural_net', 'Neural Network (MLP)', 0.0438, 0.0672, 0.9845, 98.90, 4000, FALSE),
  ('v20261129_svm', 'Support Vector Machine (SVM)', 0.0398, 0.0691, 0.9836, 99.00, 4000, FALSE),
  ('v20261129_random_forest', 'Random Forest', 0.0558, 0.0792, 0.9785, 98.60, 4000, FALSE),
  ('v20261129_xgboost', 'XGBoost', 0.0588, 0.0807, 0.9777, 98.53, 4000, FALSE),
  ('v20261129_decision_tree', 'Decision Tree', 0.1045, 0.1333, 0.9390, 97.39, 4000, FALSE)
ON DUPLICATE KEY UPDATE is_active = VALUES(is_active);

