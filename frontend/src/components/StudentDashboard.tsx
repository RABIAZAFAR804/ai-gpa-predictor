import React, { useEffect, useState } from 'react';
import {
  Bell,
  BookOpen,
  CalendarClock,
  ChevronDown,
  ChevronUp,
  Cpu,
  FileSpreadsheet,
  Lightbulb,
  MessageSquare,
  Printer,
  TrendingUp,
} from 'lucide-react';
import {
  CounsellingSession,
  MessageItem,
  ModelPredictionItem,
  NotificationItem,
  PredictionOutput,
  StudentPredictionRow,
} from '../types';
import { CircularProgressRing } from './CircularProgressRing';
import { GpaTrendChart, TrendPoint } from './GpaTrendChart';

interface StudentDashboardProps {
  token: string | null;
  activeSubTab: 'predictor' | 'history';
  onOpenAuth: () => void;
}

type ActionDrawer = 'PERFORMANCE BOOST' | 'STUDY PLAN' | 'RECOMMENDATIONS' | 'ML MODELS';

const MODEL_OPTIONS = [
  'Auto',
  'Neural Network (MLP)',
  'XGBoost',
  'Random Forest',
  'Linear Regression',
  'Decision Tree',
  'Support Vector Machine (SVM)',
] as const;

export const StudentDashboard: React.FC<StudentDashboardProps> = ({
  token,
  activeSubTab,
  onOpenAuth,
}) => {
  // Left Column Inputs (4 primary fields + algorithm selector + optional dataset fields)
  const [studyHours, setStudyHours] = useState<string>('20');
  const [attendance, setAttendance] = useState<string>('94');
  const [previousGpa, setPreviousGpa] = useState<string>('3.68');
  const [coreCourseGrades, setCoreCourseGrades] = useState<string>('91');
  const [classParticipation, setClassParticipation] = useState<string>('9');
  const [selectedAlgorithm, setSelectedAlgorithm] = useState<string>('Auto');
  const [showAdvancedSdd, setShowAdvancedSdd] = useState<boolean>(false);
  const [quizScores, setQuizScores] = useState<string>('');
  const [semester, setSemester] = useState<string>('Fall 2026');
  const [datasetStats, setDatasetStats] = useState<{ bestAlgo: string; records: number }>({
    bestAlgo: 'Linear Regression',
    records: 4000,
  });

  const [predicting, setPredicting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [activeDrawer, setActiveDrawer] = useState<ActionDrawer>('RECOMMENDATIONS');

  const [prediction, setPrediction] = useState<PredictionOutput>({
    predicted_gpa: 3.77,
    risk_level: 'Low',
    accuracy_score: 98.96,
    model_version: 'v20261129_101911',
    algorithm: 'Linear Regression',
    model_predictions: [
      { algorithm: 'Linear Regression', predicted_gpa: 3.77, risk_level: 'Low', mae: 0.0417, rmse: 0.0658, r2: 0.9852, accuracy_pct: 98.96, is_selected: true, is_best: true },
      { algorithm: 'Neural Network (MLP)', predicted_gpa: 3.72, risk_level: 'Low', mae: 0.0438, rmse: 0.0672, r2: 0.9845, accuracy_pct: 98.9, is_selected: false, is_best: false },
      { algorithm: 'Support Vector Machine (SVM)', predicted_gpa: 3.71, risk_level: 'Low', mae: 0.0398, rmse: 0.0691, r2: 0.9836, accuracy_pct: 99.0, is_selected: false, is_best: false },
      { algorithm: 'Random Forest', predicted_gpa: 3.66, risk_level: 'Low', mae: 0.0558, rmse: 0.0792, r2: 0.9785, accuracy_pct: 98.6, is_selected: false, is_best: false },
      { algorithm: 'XGBoost', predicted_gpa: 3.69, risk_level: 'Low', mae: 0.0588, rmse: 0.0807, r2: 0.9777, accuracy_pct: 98.53, is_selected: false, is_best: false },
      { algorithm: 'Decision Tree', predicted_gpa: 3.58, risk_level: 'Low', mae: 0.1045, rmse: 0.1333, r2: 0.939, accuracy_pct: 97.39, is_selected: false, is_best: false },
    ],
    factor_impacts: [
      { label: 'Previous Semester GPA', impact: 'Strong foundation', delta: 0.36, status: 'positive' },
      { label: 'Attendance Rate', impact: 'Consistent presence', delta: 0.15, status: 'positive' },
      { label: 'Weekly Study Hours', impact: 'Optimal deep focus', delta: 0.26, status: 'positive' },
      { label: 'Core Course Grades', impact: 'Above cohort median', delta: 0.26, status: 'positive' },
      { label: 'Class Participation', impact: 'High engagement', delta: 0.08, status: 'positive' },
    ],
    recommendations: [
      'Sustaining 20h/week and 94% attendance keeps you solidly in the Low Risk Dean\'s honor band.',
      'Channel extra capacity into peer-assisted lab reviews or capstone research.',
    ],
    study_plan: [
      { day: 'Mon / Wed', focus: 'Core Course Concept Mastery & Problem Sets', hours: 7 },
      { day: 'Tue / Thu', focus: 'Lecture Review, Quizzes & Lab Synthesis', hours: 7 },
      { day: 'Friday', focus: 'Assignment Drafting & Instructor Office Hours', hours: 4 },
      { day: 'Weekend', focus: 'Timed Practice Exams & Spaced Recall', hours: 4 },
    ],
    performance_boost: [
      { action: 'Increase attendance to 95%', estimated_gain: '+0.02 GPA', target_gpa: 3.78 },
      { action: 'Add +4 focused study hours/week', estimated_gain: '+0.15 GPA', target_gpa: 3.92 },
      { action: 'Raise core coursework average to 92%+', estimated_gain: '+0.02 GPA', target_gpa: 3.78 },
    ],
  });

  const [history, setHistory] = useState<StudentPredictionRow[]>([]);
  const [messages, setMessages] = useState<MessageItem[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [sessions, setSessions] = useState<CounsellingSession[]>([]);

  const loadStudentData = async () => {
    try {
      const headers: Record<string, string> = {};
      if (token) headers.Authorization = `Bearer ${token}`;
      const [dashRes, metricsRes] = await Promise.all([
        fetch('/api/student/dashboard', { headers }),
        fetch('/api/ml/metrics'),
      ]);
      if (dashRes.ok) {
        const data = await dashRes.json();
        setHistory(data.predictions || []);
        setMessages(data.messages || []);
        setNotifications(data.notifications || []);
        setSessions(data.sessions || []);
      }
      if (metricsRes.ok) {
        const m = await metricsRes.json();
        if (m.best_algorithm && m.dataset_records) {
          setDatasetStats({ bestAlgo: m.best_algorithm, records: m.dataset_records });
        }
      }
    } catch {
      // Offline fallback keeps UI responsive
    }
  };

  useEffect(() => {
    loadStudentData();
  }, [token]);

  const runPrediction = async (overrideInputs?: {
    sh?: number;
    att?: number;
    pg?: number;
    cg?: number;
    algo?: string;
  }) => {
    setFormError(null);
    const sh = overrideInputs?.sh ?? parseFloat(studyHours);
    const att = overrideInputs?.att ?? parseFloat(attendance);
    const pg = overrideInputs?.pg ?? parseFloat(previousGpa);
    const cg = overrideInputs?.cg ?? parseFloat(coreCourseGrades);
    const cp = classParticipation.trim() !== '' ? parseFloat(classParticipation) : undefined;
    const qz = quizScores.trim() !== '' ? parseFloat(quizScores) : undefined;
    const algo = overrideInputs?.algo ?? selectedAlgorithm;

    if ([sh, att, pg, cg].some((v) => Number.isNaN(v))) {
      setFormError('Please enter valid numeric values in all four fields.');
      return;
    }
    if (qz !== undefined && (Number.isNaN(qz) || qz < 0 || qz > 100)) {
      setFormError('Quiz scores must fall between 0 and 100%.');
      return;
    }
    if (cp !== undefined && (Number.isNaN(cp) || cp < 0 || cp > 10)) {
      setFormError('Class participation must fall between 0 and 10.');
      return;
    }
    if (sh < 0 || sh > 80 || att < 0 || att > 100 || pg < 0 || pg > 4.0 || cg < 0 || cg > 100) {
      setFormError('Check input bounds: Study Hours (0-80), Attendance (0-100%), GPA (0.00-4.00), Grades (0-100).');
      return;
    }

    setPredicting(true);
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) headers.Authorization = `Bearer ${token}`;
      const res = await fetch('/api/predict', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          study_hours: sh,
          attendance: att,
          previous_gpa: pg,
          core_course_grades: cg,
          class_participation: cp,
          quiz_scores: qz,
          algorithm: algo,
          semester,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Prediction failed');
      setPrediction(data);
      await loadStudentData();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to generate prediction');
    } finally {
      setPredicting(false);
    }
  };

  const handlePredict = async (e: React.FormEvent) => {
    e.preventDefault();
    await runPrediction();
  };

  const handleSelectModelResult = (modelItem: ModelPredictionItem) => {
    setSelectedAlgorithm(modelItem.algorithm);
    setPrediction((prev) => ({
      ...prev,
      predicted_gpa: modelItem.predicted_gpa,
      risk_level: modelItem.risk_level,
      accuracy_score: modelItem.accuracy_pct,
      algorithm: modelItem.algorithm,
      model_predictions: prev.model_predictions.map((m) => ({
        ...m,
        is_selected: m.algorithm === modelItem.algorithm,
      })),
    }));
  };

  const handleSimulateBoost = async (actionLabel: string) => {
    let nextSh = parseFloat(studyHours) || 22;
    let nextAtt = parseFloat(attendance) || 94;
    let nextCg = parseFloat(coreCourseGrades) || 91;

    if (actionLabel.toLowerCase().includes('attendance')) {
      nextAtt = Math.max(nextAtt, 95);
      setAttendance(String(nextAtt));
    } else if (actionLabel.toLowerCase().includes('study')) {
      nextSh = Math.min(80, Number((nextSh + 4).toFixed(1)));
      setStudyHours(String(nextSh));
    } else if (actionLabel.toLowerCase().includes('coursework')) {
      nextCg = Math.max(nextCg, 93);
      setCoreCourseGrades(String(nextCg));
    }

    await runPrediction({ sh: nextSh, att: nextAtt, cg: nextCg });
  };

  const handleExportCsv = async () => {
    if (!token) {
      onOpenAuth();
      return;
    }
    const res = await fetch('/api/reports/export', {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'my_gpa_predictions.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const trendPoints: TrendPoint[] = (() => {
    const past = history.slice(-3).map((item, idx) => ({
      label: item.semester || `Sem ${idx + 1}`,
      gpa: Number(item.predicted_gpa),
    }));
    if (past.length >= 2) {
      return [...past, { label: 'Forecast', gpa: prediction.predicted_gpa, isProjected: true }];
    }
    return [
      { label: 'Sem 1', gpa: Math.max(1.5, Number((prediction.predicted_gpa - 0.34).toFixed(2))) },
      { label: 'Sem 2', gpa: Math.max(1.5, Number((prediction.predicted_gpa - 0.21).toFixed(2))) },
      { label: 'Sem 3', gpa: Math.max(1.5, Number((prediction.predicted_gpa - 0.11).toFixed(2))) },
      { label: 'Forecast', gpa: prediction.predicted_gpa, isProjected: true },
    ];
  })();

  const summaryText =
    prediction.risk_level === 'Low'
      ? `Projected via ${prediction.algorithm}. Strong upward academic trajectory.`
      : prediction.risk_level === 'Medium'
        ? `Projected via ${prediction.algorithm}. Steady focus will lock in your target GPA.`
        : `Projected via ${prediction.algorithm}. Early advisor intervention is recommended.`;

  return (
    <div className="space-y-8">
      {activeSubTab === 'predictor' && (
        <>
          {/* Main 2-Column Soft-Elegance Dashboard */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-7 items-stretch">
            {/* LEFT COLUMN: Warm Soft Beige Card (#F5EFE6) - ENTER YOUR DATA */}
            <section
              aria-labelledby="enter-data-heading"
              className="lg:col-span-5 rounded-3xl bg-[#F5EFE6] p-6 sm:p-8 flex flex-col justify-between border border-[#E9DFD1]"
            >
              <div>
                <h2
                  id="enter-data-heading"
                  className="text-sm font-bold tracking-widest text-[#065F46] uppercase"
                >
                  ENTER YOUR DATA
                </h2>
                <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">
                  Provide your current academic metrics to run all 6 trained ML models and forecast your GPA.
                </p>

                <form onSubmit={handlePredict} className="mt-5 space-y-4">
                  <div>
                    <label
                      htmlFor="input-study-hours"
                      className="block text-xs font-semibold text-slate-800 mb-1.5"
                    >
                      Study Hours (per week)
                    </label>
                    <input
                      id="input-study-hours"
                      type="number"
                      step="0.5"
                      min="0"
                      max="80"
                      required
                      value={studyHours}
                      onChange={(e) => setStudyHours(e.target.value)}
                      className="w-full rounded-xl border border-[#DFD5C5] bg-white px-4 py-2.5 text-sm font-medium text-slate-900 font-mono-tabular transition-colors focus:border-[#065F46] focus:outline-none focus:ring-2 focus:ring-[#065F46]/15"
                      placeholder="e.g. 22"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="input-attendance"
                      className="block text-xs font-semibold text-slate-800 mb-1.5"
                    >
                      Attendance (%)
                    </label>
                    <input
                      id="input-attendance"
                      type="number"
                      step="0.5"
                      min="0"
                      max="100"
                      required
                      value={attendance}
                      onChange={(e) => setAttendance(e.target.value)}
                      className="w-full rounded-xl border border-[#DFD5C5] bg-white px-4 py-2.5 text-sm font-medium text-slate-900 font-mono-tabular transition-colors focus:border-[#065F46] focus:outline-none focus:ring-2 focus:ring-[#065F46]/15"
                      placeholder="e.g. 94"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="input-prev-gpa"
                      className="block text-xs font-semibold text-slate-800 mb-1.5"
                    >
                      Previous Semester GPA
                    </label>
                    <input
                      id="input-prev-gpa"
                      type="number"
                      step="0.01"
                      min="0"
                      max="4"
                      required
                      value={previousGpa}
                      onChange={(e) => setPreviousGpa(e.target.value)}
                      className="w-full rounded-xl border border-[#DFD5C5] bg-white px-4 py-2.5 text-sm font-medium text-slate-900 font-mono-tabular transition-colors focus:border-[#065F46] focus:outline-none focus:ring-2 focus:ring-[#065F46]/15"
                      placeholder="e.g. 3.68"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="input-core-grades"
                      className="block text-xs font-semibold text-slate-800 mb-1.5"
                    >
                      Core Course Grades
                    </label>
                    <input
                      id="input-core-grades"
                      type="number"
                      step="0.5"
                      min="0"
                      max="100"
                      required
                      value={coreCourseGrades}
                      onChange={(e) => setCoreCourseGrades(e.target.value)}
                      className="w-full rounded-xl border border-[#DFD5C5] bg-white px-4 py-2.5 text-sm font-medium text-slate-900 font-mono-tabular transition-colors focus:border-[#065F46] focus:outline-none focus:ring-2 focus:ring-[#065F46]/15"
                      placeholder="e.g. 91"
                    />
                  </div>

                  {/* ML Algorithm Selector */}
                  <div>
                    <label
                      htmlFor="select-ml-algorithm"
                      className="block text-xs font-semibold text-slate-800 mb-1.5"
                    >
                      Trained ML Algorithm
                    </label>
                    <select
                      id="select-ml-algorithm"
                      value={selectedAlgorithm}
                      onChange={(e) => setSelectedAlgorithm(e.target.value)}
                      className="w-full rounded-xl border border-[#DFD5C5] bg-white px-4 py-2.5 text-sm font-medium text-slate-900 transition-colors focus:border-[#065F46] focus:outline-none focus:ring-2 focus:ring-[#065F46]/15"
                    >
                      {MODEL_OPTIONS.map((algo) => (
                        <option key={algo} value={algo}>
                          {algo === 'Auto' ? `Auto (Best: ${datasetStats.bestAlgo})` : algo}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Optional Class Participation, Quiz Scores & Semester Toggle */}
                  <div>
                    <button
                      type="button"
                      onClick={() => setShowAdvancedSdd((prev) => !prev)}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#065F46] hover:underline cursor-pointer"
                    >
                      {showAdvancedSdd ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                      <span>
                        {showAdvancedSdd
                          ? 'Hide participation, quiz & semester fields'
                          : 'Add class participation, quiz scores & semester'}
                      </span>
                    </button>

                    {showAdvancedSdd && (
                      <div className="mt-3 grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-2xl bg-white/75 p-3.5 border border-[#DFD5C5]">
                        <div>
                          <label htmlFor="input-participation" className="block text-[11px] font-semibold text-slate-700 mb-1">
                            Participation (1-10)
                          </label>
                          <input
                            id="input-participation"
                            type="number"
                            step="0.5"
                            min="0"
                            max="10"
                            value={classParticipation}
                            onChange={(e) => setClassParticipation(e.target.value)}
                            placeholder="e.g. 9"
                            className="w-full rounded-xl border border-[#DFD5C5] bg-white px-3 py-2 text-xs font-mono-tabular focus:border-[#065F46] focus:outline-none"
                          />
                        </div>
                        <div>
                          <label htmlFor="input-quiz-scores" className="block text-[11px] font-semibold text-slate-700 mb-1">
                            Quiz Scores (%)
                          </label>
                          <input
                            id="input-quiz-scores"
                            type="number"
                            step="0.5"
                            min="0"
                            max="100"
                            value={quizScores}
                            onChange={(e) => setQuizScores(e.target.value)}
                            placeholder="Optional"
                            className="w-full rounded-xl border border-[#DFD5C5] bg-white px-3 py-2 text-xs font-mono-tabular focus:border-[#065F46] focus:outline-none"
                          />
                        </div>
                        <div>
                          <label htmlFor="input-semester" className="block text-[11px] font-semibold text-slate-700 mb-1">
                            Target Semester
                          </label>
                          <select
                            id="input-semester"
                            value={semester}
                            onChange={(e) => setSemester(e.target.value)}
                            className="w-full rounded-xl border border-[#DFD5C5] bg-white px-3 py-2 text-xs focus:border-[#065F46] focus:outline-none"
                          >
                            <option value="Fall 2026">Fall 2026</option>
                            <option value="Spring 2027">Spring 2027</option>
                            <option value="Summer 2027">Summer 2027</option>
                          </select>
                        </div>
                      </div>
                    )}
                  </div>

                  {formError && (
                    <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-medium text-rose-800">
                      {formError}
                    </div>
                  )}

                  <div className="pt-1">
                    <button
                      type="submit"
                      disabled={predicting}
                      className="w-full rounded-full bg-[#065F46] px-6 py-3.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#054d39] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#065F46] disabled:opacity-65 cursor-pointer"
                    >
                      {predicting ? 'Calculating Forecast...' : 'Predict GPA'}
                    </button>
                  </div>
                </form>
              </div>
            </section>

            {/* RIGHT COLUMN: Pure White Background (#FFFFFF) - PREDICTION RESULT */}
            <section
              aria-labelledby="prediction-result-heading"
              className="lg:col-span-7 rounded-3xl bg-white p-6 sm:p-8 border border-slate-200 flex flex-col justify-between"
            >
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 pb-5 border-b border-slate-100">
                  <h2
                    id="prediction-result-heading"
                    className="text-sm font-bold tracking-widest text-slate-900 uppercase"
                  >
                    PREDICTION RESULT
                  </h2>
                  <span className="font-mono-tabular text-xs text-slate-500">
                    {prediction.algorithm} · {prediction.model_version}
                  </span>
                </div>

                <div className="mt-6 grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
                  {/* Center Visual: Circular Progress Ring */}
                  <div className="md:col-span-5 flex justify-center">
                    <CircularProgressRing
                      gpa={prediction.predicted_gpa}
                      riskLevel={prediction.risk_level}
                      accuracyScore={prediction.accuracy_score}
                      summaryText={summaryText}
                    />
                  </div>

                  {/* Right Side: Smooth Upward Trend Chart + Dusty Rose Action Pills */}
                  <div className="md:col-span-7 flex flex-col gap-4">
                    <GpaTrendChart points={trendPoints} />

                    <div className="flex flex-wrap items-center justify-center md:justify-start gap-2">
                      {(
                        [
                          { id: 'PERFORMANCE BOOST', icon: TrendingUp },
                          { id: 'STUDY PLAN', icon: BookOpen },
                          { id: 'RECOMMENDATIONS', icon: Lightbulb },
                          { id: 'ML MODELS', icon: Cpu },
                        ] as const
                      ).map(({ id, icon: Icon }) => {
                        const active = activeDrawer === id;
                        return (
                          <button
                            key={id}
                            type="button"
                            onClick={() => setActiveDrawer(id)}
                            className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-[11px] font-bold tracking-wide transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                              active
                                ? 'bg-[#B57C8E] text-white shadow-sm ring-2 ring-[#B57C8E]/30'
                                : 'bg-[#B57C8E]/15 text-[#8A4D61] hover:bg-[#B57C8E] hover:text-white'
                            }`}
                          >
                            <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>{id}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>

              {/* Active Action Drawer Content */}
              <div className="mt-6 rounded-2xl bg-[#F5EFE6]/65 border border-[#E9DFD1] p-4 sm:p-5">
                {activeDrawer === 'PERFORMANCE BOOST' && (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-xs font-bold tracking-wider text-[#065F46] uppercase">
                        Performance Boost Scenarios
                      </h3>
                      <span className="text-[11px] text-slate-500">Click any scenario to simulate</span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      {prediction.performance_boost.map((b, i) => (
                        <button
                          key={i}
                          type="button"
                          onClick={() => handleSimulateBoost(b.action)}
                          disabled={predicting}
                          className="text-left rounded-xl bg-white p-3.5 border border-slate-100 hover:border-[#065F46] transition-colors cursor-pointer"
                        >
                          <p className="text-xs font-semibold text-slate-800">{b.action}</p>
                          <div className="mt-2 flex items-baseline justify-between">
                            <span className="font-mono-tabular text-xs font-bold text-[#065F46]">
                              {b.estimated_gain}
                            </span>
                            <span className="font-mono-tabular text-xs text-[#B57C8E] font-semibold">
                              → {b.target_gpa.toFixed(2)}
                            </span>
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {activeDrawer === 'STUDY PLAN' && (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-xs font-bold tracking-wider text-[#065F46] uppercase">
                        Tailored Weekly Study Schedule
                      </h3>
                      <span className="text-[11px] text-slate-500">Calibrated to your inputs</span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {prediction.study_plan.map((slot, i) => (
                        <div key={i} className="flex items-center justify-between rounded-xl bg-white px-3.5 py-2.5 border border-slate-100">
                          <div>
                            <p className="text-xs font-bold text-slate-900">{slot.day}</p>
                            <p className="text-[11px] text-slate-600">{slot.focus}</p>
                          </div>
                          <span className="font-mono-tabular text-xs font-bold text-[#B57C8E] shrink-0 ml-2">
                            {slot.hours}h
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {activeDrawer === 'RECOMMENDATIONS' && (
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-xs font-bold tracking-wider text-[#065F46] uppercase">
                        Personalized Academic Recommendations
                      </h3>
                      <span className="text-[11px] text-slate-500">SDD FR-3.4 guidance</span>
                    </div>
                    <ul className="space-y-2">
                      {prediction.recommendations.map((rec, i) => (
                        <li key={i} className="flex items-start gap-2.5 text-xs text-slate-700 leading-relaxed">
                          <span className="mt-1 h-1.5 w-1.5 rounded-full bg-[#B57C8E] shrink-0" aria-hidden="true" />
                          <span>{rec}</span>
                        </li>
                      ))}
                    </ul>
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2 pt-2 border-t border-[#E9DFD1]">
                      {prediction.factor_impacts.map((f) => (
                        <div key={f.label} className="rounded-xl bg-white px-3 py-2 border border-slate-100">
                          <p className="text-[10.5px] font-semibold text-slate-500 truncate">{f.label}</p>
                          <p className={`font-mono-tabular text-xs font-bold mt-0.5 ${f.delta >= 0 ? 'text-[#065F46]' : 'text-rose-700'}`}>
                            {f.delta >= 0 ? `+${f.delta.toFixed(2)}` : f.delta.toFixed(2)} GPA
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {activeDrawer === 'ML MODELS' && (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-xs font-bold tracking-wider text-[#065F46] uppercase">
                        All 6 Trained ML Models (Click to Switch)
                      </h3>
                      <span className="text-[11px] text-slate-500">
                        {datasetStats.records.toLocaleString()}-record trained ensemble
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                      {prediction.model_predictions.map((m) => (
                        <button
                          key={m.algorithm}
                          type="button"
                          onClick={() => handleSelectModelResult(m)}
                          className={`text-left rounded-xl p-3 border transition-all cursor-pointer ${
                            m.is_selected
                              ? 'bg-[#065F46] text-white border-[#065F46] shadow-xs'
                              : 'bg-white text-slate-900 border-slate-200 hover:border-[#065F46]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-bold truncate">{m.algorithm}</span>
                            {m.is_best && (
                              <span
                                className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-full shrink-0 ${
                                  m.is_selected ? 'bg-[#B57C8E] text-white' : 'bg-[#F5EFE6] text-[#065F46]'
                                }`}
                              >
                                Best
                              </span>
                            )}
                          </div>
                          <div className="mt-2 flex items-baseline justify-between">
                            <span className="font-mono-tabular text-base font-bold">
                              {m.predicted_gpa.toFixed(2)}
                            </span>
                            <span
                              className={`font-mono-tabular text-[10.5px] ${
                                m.is_selected ? 'text-emerald-100' : 'text-slate-500'
                              }`}
                            >
                              Acc {m.accuracy_pct.toFixed(1)}% · R² {m.r2.toFixed(2)}
                            </span>
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </section>
          </div>
        </>
      )}

      {/* History, Advisor Messages, Counselling & Notifications Section */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-7">
        {/* Prediction History Table */}
        <section className="lg:col-span-7 rounded-3xl bg-white border border-slate-200 p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Saved Prediction History</h3>
              <p className="text-xs text-slate-500">Timestamped ML forecasts stored in database</p>
            </div>
            <div className="flex items-center gap-2 no-print">
              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-[#F5EFE6] transition-colors cursor-pointer"
              >
                <FileSpreadsheet className="h-3.5 w-3.5 text-[#065F46]" aria-hidden="true" />
                <span>CSV</span>
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-[#F5EFE6] transition-colors cursor-pointer"
              >
                <Printer className="h-3.5 w-3.5 text-[#B57C8E]" aria-hidden="true" />
                <span>Print PDF</span>
              </button>
            </div>
          </div>

          {history.length === 0 ? (
            <div className="rounded-2xl bg-[#F5EFE6]/50 p-6 text-center text-xs text-slate-600">
              No saved predictions yet. Submit the form above to record your first forecast.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[460px] text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2.5 pr-3 font-semibold">Semester</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Study</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Attend.</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Prev GPA</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Predicted</th>
                    <th className="py-2.5 pl-3 font-semibold">Risk</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {history.slice().reverse().map((row) => (
                    <tr key={row.prediction_id} className="hover:bg-[#F5EFE6]/40">
                      <td className="py-2.5 pr-3 font-medium text-slate-900">
                        {row.semester}
                        <span className="block text-[11px] text-slate-400 font-mono-tabular">{row.date}</span>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono-tabular text-slate-700">{row.study_hours}h</td>
                      <td className="py-2.5 px-3 text-right font-mono-tabular text-slate-700">{row.attendance}%</td>
                      <td className="py-2.5 px-3 text-right font-mono-tabular text-slate-700">{Number(row.previous_gpa).toFixed(2)}</td>
                      <td className="py-2.5 px-3 text-right font-mono-tabular font-bold text-[#065F46]">
                        {Number(row.predicted_gpa).toFixed(2)}
                      </td>
                      <td className="py-2.5 pl-3">
                        <span
                          className={`inline-block rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                            row.risk_level === 'Low'
                              ? 'bg-emerald-50 text-[#065F46]'
                              : row.risk_level === 'Medium'
                                ? 'bg-amber-50 text-amber-800'
                                : 'bg-rose-50 text-rose-800'
                          }`}
                        >
                          {row.risk_level}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Advisor Messages, Counselling & Notifications */}
        <section className="lg:col-span-5 rounded-3xl bg-white border border-slate-200 p-5 sm:p-6 space-y-5">
          <div>
            <div className="flex items-center gap-2 mb-3">
              <MessageSquare className="h-4 w-4 text-[#065F46]" aria-hidden="true" />
              <h3 className="text-sm font-bold text-slate-900">Advisor Messages</h3>
            </div>
            {messages.length === 0 ? (
              <p className="text-xs text-slate-500">No messages from your academic advisor yet.</p>
            ) : (
              <div className="space-y-2.5 max-h-44 overflow-y-auto pr-1">
                {messages.map((m) => (
                  <div key={m.message_id} className="rounded-xl bg-[#F5EFE6] p-3.5 border border-[#E9DFD1]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-900">{m.subject}</span>
                      <span className="text-[11px] text-slate-500 shrink-0">{m.sender_name}</span>
                    </div>
                    <p className="mt-1 text-xs text-slate-700 leading-relaxed">{m.body}</p>
                  </div>
                ))}
              </div>
            )}
          </div>

          {sessions.length > 0 && (
            <div className="border-t border-slate-100 pt-4">
              <div className="flex items-center gap-2 mb-2.5">
                <CalendarClock className="h-4 w-4 text-[#B57C8E]" aria-hidden="true" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">Counselling Sessions</h3>
              </div>
              <div className="space-y-2">
                {sessions.map((s) => (
                  <div key={s.session_id} className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 px-3 py-2 text-xs">
                    <div>
                      <p className="font-semibold text-slate-900">{s.topic}</p>
                      <p className="text-[11px] text-slate-500">With {s.advisor_name}</p>
                    </div>
                    <span className="font-mono-tabular text-[11px] font-semibold text-[#065F46] shrink-0">{s.scheduled_for}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="border-t border-slate-100 pt-4">
            <div className="flex items-center gap-2 mb-2.5">
              <Bell className="h-4 w-4 text-[#B57C8E]" aria-hidden="true" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">Recent Alerts</h3>
            </div>
            <div className="space-y-2 max-h-36 overflow-y-auto pr-1">
              {notifications.length === 0 ? (
                <p className="text-xs text-slate-500">All alerts are clear.</p>
              ) : (
                notifications.slice(0, 5).map((n) => (
                  <div key={n.notification_id} className="rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-2 text-xs">
                    <p className="font-semibold text-slate-900">{n.title}</p>
                    <p className="text-[11px] text-slate-600 mt-0.5">{n.message}</p>
                  </div>
                ))
              )}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
