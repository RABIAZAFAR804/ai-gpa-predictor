import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarPlus,
  CheckCircle2,
  FileSpreadsheet,
  Flag,
  MessageSquarePlus,
  Printer,
  Search,
  ShieldAlert,
} from 'lucide-react';
import { AdvisorStudentRow, CounsellingSession } from '../types';

interface AdvisorPortalProps {
  token: string | null;
  onOpenAuth: () => void;
}

export const AdvisorPortal: React.FC<AdvisorPortalProps> = ({ token, onOpenAuth }) => {
  const [students, setStudents] = useState<AdvisorStudentRow[]>([]);
  const [sessions, setSessions] = useState<CounsellingSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [riskFilter, setRiskFilter] = useState<'All' | 'High' | 'Medium' | 'Low'>('All');
  const [searchQuery, setSearchQuery] = useState('');

  // Messaging / Counselling modal state
  const [selectedStudent, setSelectedStudent] = useState<AdvisorStudentRow | null>(null);
  const [msgSubject, setMsgSubject] = useState('Academic Progress Check-In');
  const [msgBody, setMsgBody] = useState('');
  const [sessionDate, setSessionDate] = useState('2026-12-03 10:30');
  const [sessionTopic, setSessionTopic] = useState('Study Habits & Attendance Intervention');
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  const loadData = async () => {
    if (!token) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await fetch('/api/advisor/students', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        setLoading(false);
        return;
      }
      const data = await res.json();
      setStudents(data.students || []);
      setSessions(data.sessions || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [token]);

  const filtered = useMemo(() => {
    return students.filter((s) => {
      const matchesRisk = riskFilter === 'All' || s.risk_level === riskFilter;
      const q = searchQuery.toLowerCase().trim();
      const matchesSearch =
        !q ||
        s.full_name.toLowerCase().includes(q) ||
        s.department.toLowerCase().includes(q) ||
        s.email.toLowerCase().includes(q);
      return matchesRisk && matchesSearch;
    });
  }, [students, riskFilter, searchQuery]);

  const handleToggleFlag = async (row: AdvisorStudentRow) => {
    if (!token || !row.prediction_id) return;
    await fetch('/api/advisor/flag', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ prediction_id: row.prediction_id, flagged: !row.flagged_for_review }),
    });
    await loadData();
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !selectedStudent || !msgBody.trim()) return;
    const res = await fetch('/api/advisor/message', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        student_id: selectedStudent.user_id,
        subject: msgSubject,
        body: msgBody,
      }),
    });
    if (res.ok) {
      setActionNotice(`Message sent to ${selectedStudent.full_name}.`);
      setMsgBody('');
      setSelectedStudent(null);
    }
  };

  const handleScheduleSession = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !selectedStudent) return;
    const res = await fetch('/api/advisor/counselling', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        student_id: selectedStudent.user_id,
        scheduled_for: sessionDate,
        topic: sessionTopic,
      }),
    });
    if (res.ok) {
      setActionNotice(`Counselling session scheduled with ${selectedStudent.full_name}.`);
      await loadData();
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
    a.download = 'advisor_caseload_report.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!token) {
    return (
      <div className="rounded-3xl bg-[#F5EFE6] border border-[#E9DFD1] p-10 text-center space-y-4">
        <h2 className="text-lg font-bold text-slate-900">Academic Advisor Portal</h2>
        <p className="text-sm text-slate-600 max-w-md mx-auto">
          Sign in with an Advisor or Administrator account to monitor assigned students, prioritize high-risk alerts, and send intervention messages.
        </p>
        <button
          type="button"
          onClick={onOpenAuth}
          className="rounded-full bg-[#065F46] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#054d39] cursor-pointer"
        >
          Sign In as Academic Advisor
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {actionNotice && (
        <div className="flex items-center justify-between rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-[#065F46]">
          <span>{actionNotice}</span>
          <button type="button" onClick={() => setActionNotice(null)} className="underline cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      {/* Caseload Summary Bar */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl bg-[#F5EFE6] p-5 border border-[#E9DFD1]">
          <p className="text-xs font-semibold text-slate-600">Assigned Students</p>
          <p className="mt-1 font-mono-tabular text-2xl font-bold text-slate-900">{students.length}</p>
        </div>
        <div className="rounded-2xl bg-white p-5 border border-slate-200">
          <p className="text-xs font-semibold text-slate-600">High Risk Flagged</p>
          <p className="mt-1 font-mono-tabular text-2xl font-bold text-rose-700">
            {students.filter((s) => s.risk_level === 'High').length}
          </p>
        </div>
        <div className="rounded-2xl bg-white p-5 border border-slate-200">
          <p className="text-xs font-semibold text-slate-600">Medium Risk</p>
          <p className="mt-1 font-mono-tabular text-2xl font-bold text-amber-700">
            {students.filter((s) => s.risk_level === 'Medium').length}
          </p>
        </div>
        <div className="rounded-2xl bg-white p-5 border border-slate-200">
          <p className="text-xs font-semibold text-slate-600">Scheduled Meetings</p>
          <p className="mt-1 font-mono-tabular text-2xl font-bold text-[#065F46]">{sessions.length}</p>
        </div>
      </div>

      {/* Main Advisor Caseload Table */}
      <section className="rounded-3xl bg-white border border-slate-200 p-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-slate-100">
          <div>
            <h2 className="text-base font-bold text-slate-900">Student Monitoring &amp; Risk Assessment</h2>
            <p className="text-xs text-slate-500">Prioritize outreach for High and Medium risk students (SDD Table 3.6)</p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 no-print">
            <div className="relative w-full sm:w-auto">
              <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search student or major..."
                className="w-full sm:w-48 rounded-xl border border-slate-200 pl-8 pr-3 py-1.5 text-xs focus:border-[#065F46] focus:outline-none"
              />
            </div>

            <div className="flex items-center gap-1 rounded-xl bg-[#F5EFE6] p-1">
              {(['All', 'High', 'Medium', 'Low'] as const).map((level) => (
                <button
                  key={level}
                  type="button"
                  onClick={() => setRiskFilter(level)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                    riskFilter === level ? 'bg-[#065F46] text-white' : 'text-slate-700 hover:text-slate-900'
                  }`}
                >
                  {level}
                </button>
              ))}
            </div>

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
              <span>Print</span>
            </button>
          </div>
        </div>

        {loading ? (
          <div className="py-10 text-center text-xs text-slate-500">Loading assigned students...</div>
        ) : (
          <div className="overflow-x-auto mt-4">
            <table className="w-full min-w-[540px] text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-3 pr-3 font-semibold">Student</th>
                  <th className="py-3 px-3 font-semibold text-right">Attendance</th>
                  <th className="py-3 px-3 font-semibold text-right">Prev GPA</th>
                  <th className="py-3 px-3 font-semibold text-right">Predicted GPA</th>
                  <th className="py-3 px-3 font-semibold">Risk Level</th>
                  <th className="py-3 pl-3 font-semibold text-right no-print">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((s) => {
                  const RiskIcon =
                    s.risk_level === 'High' ? ShieldAlert : s.risk_level === 'Medium' ? AlertTriangle : CheckCircle2;
                  return (
                    <tr key={s.user_id} className="hover:bg-[#F5EFE6]/35">
                      <td className="py-3 pr-3">
                        <p className="font-semibold text-slate-900">{s.full_name}</p>
                        <p className="text-[11px] text-slate-500">{s.department}</p>
                      </td>
                      <td className="py-3 px-3 text-right font-mono-tabular text-slate-700">
                        {s.attendance != null ? `${s.attendance}%` : '—'}
                      </td>
                      <td className="py-3 px-3 text-right font-mono-tabular text-slate-700">
                        {s.previous_gpa != null ? Number(s.previous_gpa).toFixed(2) : '—'}
                      </td>
                      <td className="py-3 px-3 text-right font-mono-tabular font-bold text-[#065F46]">
                        {s.predicted_gpa != null ? Number(s.predicted_gpa).toFixed(2) : '—'}
                      </td>
                      <td className="py-3 px-3">
                        {s.risk_level ? (
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                              s.risk_level === 'Low'
                                ? 'bg-emerald-50 text-[#065F46]'
                                : s.risk_level === 'Medium'
                                  ? 'bg-amber-50 text-amber-800'
                                  : 'bg-rose-50 text-rose-800'
                            }`}
                          >
                            <RiskIcon className="h-3 w-3" aria-hidden="true" />
                            <span>{s.risk_level} Risk</span>
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="py-3 pl-3 text-right no-print">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleToggleFlag(s)}
                            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold border transition-colors cursor-pointer ${
                              s.flagged_for_review
                                ? 'border-[#B57C8E] bg-[#B57C8E] text-white'
                                : 'border-slate-200 bg-white text-slate-700 hover:bg-[#F5EFE6]'
                            }`}
                          >
                            <Flag className="h-3 w-3" aria-hidden="true" />
                            <span>{s.flagged_for_review ? 'Flagged' : 'Flag'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setSelectedStudent(s)}
                            className="inline-flex items-center gap-1 rounded-lg bg-[#065F46] px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-[#054d39] cursor-pointer"
                          >
                            <MessageSquarePlus className="h-3 w-3" aria-hidden="true" />
                            <span>Intervene</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Intervention Drawer (Send Message + Schedule Counselling) */}
      {selectedStudent && (
        <div className="rounded-3xl bg-[#F5EFE6] border border-[#E9DFD1] p-6 grid grid-cols-1 md:grid-cols-2 gap-6">
          <form onSubmit={handleSendMessage} className="space-y-3 bg-white rounded-2xl p-5 border border-slate-200">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">Message {selectedStudent.full_name}</h3>
              <button
                type="button"
                onClick={() => setSelectedStudent(null)}
                className="text-xs text-slate-500 hover:text-slate-900 cursor-pointer"
              >
                Close
              </button>
            </div>
            <input
              type="text"
              required
              value={msgSubject}
              onChange={(e) => setMsgSubject(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-[#065F46] focus:outline-none"
              placeholder="Subject"
            />
            <textarea
              rows={3}
              required
              value={msgBody}
              onChange={(e) => setMsgBody(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-[#065F46] focus:outline-none"
              placeholder="Write personalized intervention guidance..."
            />
            <button
              type="submit"
              className="w-full rounded-xl bg-[#065F46] py-2 text-xs font-semibold text-white hover:bg-[#054d39] cursor-pointer"
            >
              Send Personalized Message
            </button>
          </form>

          <form onSubmit={handleScheduleSession} className="space-y-3 bg-white rounded-2xl p-5 border border-slate-200">
            <div className="flex items-center gap-2">
              <CalendarPlus className="h-4 w-4 text-[#B57C8E]" aria-hidden="true" />
              <h3 className="text-sm font-bold text-slate-900">Schedule Counselling Session</h3>
            </div>
            <input
              type="text"
              required
              value={sessionTopic}
              onChange={(e) => setSessionTopic(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-[#065F46] focus:outline-none"
              placeholder="Session Topic"
            />
            <input
              type="text"
              required
              value={sessionDate}
              onChange={(e) => setSessionDate(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-mono-tabular focus:border-[#065F46] focus:outline-none"
              placeholder="YYYY-MM-DD HH:MM"
            />
            <button
              type="submit"
              className="w-full rounded-xl bg-[#B57C8E] py-2 text-xs font-semibold text-white hover:bg-[#a0687a] cursor-pointer"
            >
              Schedule &amp; Notify Student
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
