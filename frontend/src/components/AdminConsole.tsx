import React, { useEffect, useState } from 'react';
import {
  Ban,
  Check,
  Database,
  FileSpreadsheet,
  Printer,
  RefreshCw,
  ShieldCheck,
  Upload,
  X,
} from 'lucide-react';
import { EvaluationReport, SystemLogRow, UserProfile } from '../types';

interface AdminConsoleProps {
  token: string | null;
  onOpenAdminAuth: () => void;
}

export const AdminConsole: React.FC<AdminConsoleProps> = ({ token, onOpenAdminAuth }) => {
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [logs, setLogs] = useState<SystemLogRow[]>([]);
  const [riskDist, setRiskDist] = useState<{ risk_level: string; count: number }[]>([]);
  const [evaluation, setEvaluation] = useState<EvaluationReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [retraining, setRetraining] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadOverview = async () => {
    setLoading(true);
    setError(null);
    try {
      // Public model metrics always load
      const metricsRes = await fetch('/api/ml/metrics');
      if (metricsRes.ok) {
        setEvaluation(await metricsRes.json());
      }

      if (!token) {
        setLoading(false);
        return;
      }

      const res = await fetch('/api/admin/overview', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        setLoading(false);
        return;
      }
      const data = await res.json();
      setUsers(data.users || []);
      setLogs(data.logs || []);
      setRiskDist(data.riskDist || []);
      if (data.evaluation) setEvaluation(data.evaluation);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOverview();
  }, [token]);

  const handleUserStatus = async (userId: number, accountStatus: 'ACTIVE' | 'REJECTED' | 'BANNED') => {
    if (!token) return;
    setError(null);
    const res = await fetch(`/api/admin/users/${userId}/status`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ account_status: accountStatus }),
    });
    if (res.ok) {
      setNotice(`Account #${userId} updated to ${accountStatus}.`);
      await loadOverview();
    }
  };

  const handleRetrainPreloaded = async () => {
    if (!token) return;
    setRetraining(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch('/api/admin/upload-retrain', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ use_preloaded: true, filename: 'student_performance_kaggle.csv' }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Retraining failed');
      setEvaluation(data);
      setNotice(`Retrained all 6 ML models on ${data.dataset_records} records. Active model: ${data.best_algorithm} (${data.best_accuracy_pct}% accuracy).`);
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Retraining failed');
    } finally {
      setRetraining(false);
    }
  };

  const handleCsvUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !token) return;
    if (!file.name.toLowerCase().endsWith('.csv')) {
      setError('Please upload a CSV file with at least 1,000 records (SDD FR-2.1 & FR-2.2).');
      return;
    }
    setRetraining(true);
    setError(null);
    setNotice(null);
    try {
      const csvText = await file.text();
      const res = await fetch('/api/admin/upload-retrain', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ use_preloaded: false, filename: file.name, csv_content: csvText }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Dataset validation or training failed');
      setEvaluation(data);
      setNotice(`Uploaded ${file.name} (${data.dataset_records} records) and deployed ${data.best_algorithm} (${data.best_accuracy_pct}% accuracy).`);
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setRetraining(false);
      e.target.value = '';
    }
  };

  const handleExportCsv = async () => {
    if (!token) return;
    const res = await fetch('/api/reports/export', {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'institutional_gpa_report.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-7">
      {!token && (
        <div className="rounded-3xl bg-[#F5EFE6] border border-[#E9DFD1] p-7 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <ShieldCheck className="h-6 w-6 text-[#065F46] shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <h2 className="text-base font-bold text-slate-900">Administrator Console</h2>
              <p className="text-xs text-slate-600 mt-1">
                Sign in or claim the initial Administrator account to approve pending registrations, upload Kaggle CSV datasets, and retrain ML models.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenAdminAuth}
            className="rounded-full bg-[#065F46] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#054d39] whitespace-nowrap shrink-0 cursor-pointer"
          >
            Admin Sign In / Setup
          </button>
        </div>
      )}

      {notice && (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-[#065F46]">
          {notice}
        </div>
      )}
      {error && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-800">
          {error}
        </div>
      )}

      {/* ML Pipeline & Dataset Retraining Section (Figure 3.8) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-7">
        <section className="lg:col-span-5 rounded-3xl bg-[#F5EFE6] border border-[#E9DFD1] p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold tracking-wide text-[#065F46] uppercase">
              Dataset Upload &amp; Model Retraining
            </h3>
            <Database className="h-4 w-4 text-[#065F46]" aria-hidden="true" />
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            Upload a Kaggle/Institutional CSV dataset (minimum 1,000 records, 80/20 train-test split) to train and evaluate all 6 SDD supervised ML models.
          </p>

          <label className="block rounded-2xl border-2 border-dashed border-[#B57C8E]/50 bg-white/80 p-5 text-center cursor-pointer hover:border-[#065F46] transition-colors">
            <Upload className="h-6 w-6 text-[#065F46] mx-auto mb-2" aria-hidden="true" />
            <span className="block text-xs font-bold text-slate-900">
              {retraining ? 'Training ML Pipeline...' : 'Upload Student Performance CSV (max 20 MB)'}
            </span>
            <span className="block text-[11px] text-slate-500 mt-1">
              Columns: study_hours, attendance, past_cgpa / previous_gpa, quiz_performance / core_course_grades, class_participation, final_gpa
            </span>
            <input
              type="file"
              accept=".csv"
              disabled={!token || retraining}
              onChange={handleCsvUpload}
              className="hidden"
            />
          </label>

          <button
            type="button"
            disabled={!token || retraining}
            onClick={handleRetrainPreloaded}
            className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[#065F46] px-5 py-3 text-xs font-semibold text-white hover:bg-[#054d39] disabled:opacity-50 transition-colors cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${retraining ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>
              {retraining
                ? 'Running 6-Model Pipeline...'
                : `Retrain on Uploaded Dataset (${(evaluation?.dataset_records || 4000).toLocaleString()} rows)`}
            </span>
          </button>

          {riskDist.length > 0 && (
            <div className="pt-2 border-t border-[#E9DFD1]">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-600 mb-2">
                Institutional Risk Distribution
              </p>
              <div className="grid grid-cols-3 gap-2">
                {(['Low', 'Medium', 'High'] as const).map((lvl) => {
                  const found = riskDist.find((r) => r.risk_level === lvl)?.count ?? 0;
                  return (
                    <div key={lvl} className="rounded-xl bg-white p-2.5 text-center border border-slate-100">
                      <span className="block text-[11px] text-slate-500">{lvl} Risk</span>
                      <span className="font-mono-tabular text-base font-bold text-slate-900">{found}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </section>

        {/* 6-Model Comparison Table (MAE, RMSE, R2, Accuracy %) */}
        <section className="lg:col-span-7 rounded-3xl bg-white border border-slate-200 p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-slate-100">
            <div>
              <h3 className="text-sm font-bold text-slate-900">ML Model Benchmark (SDD FR-3.1)</h3>
              <p className="text-xs text-slate-500">
                {evaluation
                  ? `Version ${evaluation.version} · ${evaluation.train_records} train / ${evaluation.test_records} test split · Best: ${evaluation.best_algorithm}`
                  : 'Loading model evaluation metrics...'}
              </p>
            </div>
            {token && (
              <div className="flex items-center gap-2 no-print">
                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-[#F5EFE6] cursor-pointer"
                >
                  <FileSpreadsheet className="h-3.5 w-3.5 text-[#065F46]" aria-hidden="true" />
                  <span>Export CSV</span>
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-[#F5EFE6] cursor-pointer"
                >
                  <Printer className="h-3.5 w-3.5 text-[#B57C8E]" aria-hidden="true" />
                  <span>Print PDF</span>
                </button>
              </div>
            )}
          </div>

          {evaluation && (
            <div className="overflow-x-auto mt-3">
              <table className="w-full min-w-[460px] text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2.5 pr-3 font-semibold">Algorithm</th>
                    <th className="py-2.5 px-3 font-semibold text-right">MAE</th>
                    <th className="py-2.5 px-3 font-semibold text-right">RMSE</th>
                    <th className="py-2.5 px-3 font-semibold text-right">R² Score</th>
                    <th className="py-2.5 pl-3 font-semibold text-right">Accuracy</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {evaluation.models.map((m, idx) => (
                    <tr key={m.algorithm} className={idx === 0 ? 'bg-[#F5EFE6]/60' : 'hover:bg-slate-50'}>
                      <td className="py-2.5 pr-3 font-semibold text-slate-900">
                        {m.algorithm}
                        {idx === 0 && (
                          <span className="ml-2 rounded-full bg-[#065F46] px-2 py-0.5 text-[10px] font-semibold text-white">
                            Active
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono-tabular text-slate-700">{m.mae.toFixed(4)}</td>
                      <td className="py-2.5 px-3 text-right font-mono-tabular text-slate-700">{m.rmse.toFixed(4)}</td>
                      <td className="py-2.5 px-3 text-right font-mono-tabular text-slate-700">{m.r2.toFixed(4)}</td>
                      <td className="py-2.5 pl-3 text-right font-mono-tabular font-bold text-[#065F46]">
                        {m.accuracy_pct.toFixed(2)}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      {/* User Account Management & Audit Logs (when authenticated as Admin) */}
      {token && !loading && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-7">
          <section className="lg:col-span-7 rounded-3xl bg-white border border-slate-200 p-6">
            <h3 className="text-sm font-bold text-slate-900 mb-1">User Account Management (SDD FR-1.5)</h3>
            <p className="text-xs text-slate-500 mb-4">Approve pending registrations or restrict accounts</p>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[460px] text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2 pr-3 font-semibold">User</th>
                    <th className="py-2 px-3 font-semibold">Role</th>
                    <th className="py-2 px-3 font-semibold">Status</th>
                    <th className="py-2 pl-3 font-semibold text-right no-print">Decision</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {users.map((u) => (
                    <tr key={u.user_id} className="hover:bg-[#F5EFE6]/30">
                      <td className="py-2.5 pr-3">
                        <p className="font-semibold text-slate-900">{u.full_name}</p>
                        <p className="text-[11px] text-slate-500">{u.email}</p>
                      </td>
                      <td className="py-2.5 px-3 font-medium text-slate-700">{u.role}</td>
                      <td className="py-2.5 px-3">
                        <span
                          className={`inline-block rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold ${
                            u.account_status === 'ACTIVE'
                              ? 'bg-emerald-50 text-[#065F46]'
                              : u.account_status === 'PENDING_ADMIN_VERIFICATION'
                                ? 'bg-amber-50 text-amber-800'
                                : 'bg-rose-50 text-rose-800'
                          }`}
                        >
                          {u.account_status}
                        </span>
                      </td>
                      <td className="py-2.5 pl-3 text-right no-print">
                        {u.role !== 'Admin' && (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleUserStatus(u.user_id, 'ACTIVE')}
                              className="rounded-lg bg-[#065F46] p-1.5 text-white hover:bg-[#054d39] cursor-pointer"
                              title="Approve / Activate"
                            >
                              <Check className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleUserStatus(u.user_id, 'REJECTED')}
                              className="rounded-lg border border-slate-200 p-1.5 text-slate-700 hover:bg-slate-100 cursor-pointer"
                              title="Reject"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleUserStatus(u.user_id, 'BANNED')}
                              className="rounded-lg border border-rose-200 p-1.5 text-rose-700 hover:bg-rose-50 cursor-pointer"
                              title="Ban Account"
                            >
                              <Ban className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="lg:col-span-5 rounded-3xl bg-white border border-slate-200 p-6">
            <h3 className="text-sm font-bold text-slate-900 mb-1">System Audit Logs (SDD Table 4.8)</h3>
            <p className="text-xs text-slate-500 mb-4">Immutable administrative action trail</p>
            <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
              {logs.map((l) => (
                <div key={l.log_id} className="rounded-xl bg-[#F5EFE6]/55 border border-[#E9DFD1] px-3.5 py-2.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-[#065F46]">{l.action_performed}</span>
                    <span className="font-mono-tabular text-[10.5px] text-slate-500">{l.timestamp}</span>
                  </div>
                  <p className="mt-1 text-slate-700">{l.details}</p>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}
    </div>
  );
};
