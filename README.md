# AI Based GPA Prediction System (PWA + ML Pipeline)

An installable Progressive Web App (Chrome Desktop, Android, iOS) and full-stack predictive academic analytics platform built to fulfill the Software Design Document (SDD).

## Folder Structure

- `ml_model/` — Python data preprocessing (`preprocess.py`) and 6-algorithm supervised ML training pipeline (`train_models.py`, `generate_and_train.py`) supporting Linear Regression, Decision Tree, Random Forest, SVM, Neural Network (MLP), and XGBoost.
- `database/` — MySQL 8.x normalized 3NF schema (`schema.sql`) and seed metadata (`seed.sql`).
- `backend/` — Python Flask 2.x REST API (`app.py`, `db.py`, `auth_utils.py`) with `bcrypt`, JWT RBAC, 5-min OTP verification, MySQL connection pooling, and CSV/PDF reporting.
- `frontend/` — React + Tailwind CSS + Vite PWA frontend (`src/App.tsx`, components, hooks).
- `server.ts` — Integrated Node.js + Express + SQLite preview runtime serving the app on port 3000.

## VS Code Terminal Commands (Step-by-Step)

### Phase 1: Train ML Models (Python)
```bash
cd ml_model
python -m venv venv
# Windows: venv\Scripts\activate | macOS/Linux: source venv/bin/activate
pip install -r requirements.txt
python generate_and_train.py
# Or train on your own Kaggle CSV with Scikit-learn & XGBoost:
python train_models.py
```

### Phase 2: Initialize MySQL 8.x Database
```bash
mysql -u root -p < database/schema.sql
mysql -u root -p < database/seed.sql
```

### Phase 3: Run Python Flask Backend (Port 5000)
```bash
cd backend
cp .env.example .env
pip install -r requirements.txt
python app.py
```

### Phase 4: Run Frontend PWA (Port 3000)
```bash
cd frontend
npm install
npm run dev
```

Or run the all-in-one integrated full-stack server from the project root:
```bash
npm install
npm run dev
```
