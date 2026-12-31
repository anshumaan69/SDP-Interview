"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Target,
  Trophy,
  Activity,
  Play,
  Code2,
  Calendar,
  ArrowRight,
  ChevronRight,
  TrendingUp,
  Layers,
  Filter,
} from "lucide-react";
import { apiClient } from "@/lib/api";
import { ErrorAlert } from "@/components/ui/ErrorAlert";
import { DashboardSkeleton } from "@/components/ui/Skeleton";

interface SummaryData {
  totalSessions: number;
  completedSessions: number;
  averageScore: number;
  bestScore: number;
  lastSessionAt: string | null;
}

interface TrendItem {
  date: string;
  averageScore: number;
  sessions: number;
}

interface CategoryData {
  byType: Array<{ type: string; averageScore: number; sessions: number }>;
  byCriterion: {
    relevance: number;
    correctness: number;
    clarity: number;
    completeness: number;
  };
}

interface SessionItem {
  sessionId: string;
  date: string;
  role: string;
  type: string;
  difficulty: string;
  overallScore: number;
  status: string;
}

function ScoreTrendChart({ data }: { data: TrendItem[] }) {
  if (data.length === 0) {
    return (
      <div className="h-44 flex items-center justify-center text-xs text-slate-400 border border-dashed border-slate-200 rounded-lg">
        No trend data in the selected range
      </div>
    );
  }

  const recent = data.slice(-10);
  const width = 460;
  const height = 160;
  const padX = 28;
  const padY = 20;
  const innerW = width - padX * 2;
  const innerH = height - padY * 2;

  const points = recent.map((item, idx) => {
    const x =
      recent.length === 1
        ? padX + innerW / 2
        : padX + (idx / (recent.length - 1)) * innerW;
    const y = padY + innerH - (Math.min(10, Math.max(0, item.averageScore)) / 10) * innerH;
    return { x, y, ...item };
  });

  const linePath = points
    .map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(" ");

  const areaPath =
    points.length > 1
      ? `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${(padY + innerH).toFixed(1)} L ${points[0].x.toFixed(1)} ${(padY + innerH).toFixed(1)} Z`
      : "";

  return (
    <div className="space-y-2">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-44 overflow-visible"
        role="img"
        aria-label="Score progression chart"
      >
        <defs>
          <linearGradient id="scoreAreaGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#047857" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#047857" stopOpacity="0.01" />
          </linearGradient>
        </defs>

        {[0, 2.5, 5, 7.5, 10].map((tick) => {
          const y = padY + innerH - (tick / 10) * innerH;
          return (
            <g key={tick}>
              <line
                x1={padX}
                y1={y}
                x2={width - padX}
                y2={y}
                stroke="#e2e8f0"
                strokeDasharray="3 3"
                strokeWidth="1"
              />
              <text
                x={padX - 6}
                y={y + 3}
                textAnchor="end"
                className="fill-slate-400 text-[9px]"
              >
                {tick}
              </text>
            </g>
          );
        })}

        {areaPath && <path d={areaPath} fill="url(#scoreAreaGrad)" />}
        {points.length > 1 && (
          <path
            d={linePath}
            fill="none"
            stroke="#047857"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}

        {points.map((p, idx) => (
          <g key={idx}>
            <circle
              cx={p.x}
              cy={p.y}
              r="4"
              fill="#ffffff"
              stroke="#047857"
              strokeWidth="2.5"
            />
            <title>
              {p.date}: {p.averageScore}/10 ({p.sessions} session{p.sessions === 1 ? "" : "s"})
            </title>
          </g>
        ))}
      </svg>

      <div className="flex justify-between text-[10px] text-slate-400 px-4">
        <span>{recent[0]?.date}</span>
        {recent.length > 2 && <span>{recent[Math.floor(recent.length / 2)]?.date}</span>}
        <span>{recent[recent.length - 1]?.date}</span>
      </div>
    </div>
  );
}

export default function CandidateDashboardPage() {
  const router = useRouter();
  const [summary, setSummary] = useState<SummaryData | null>(null);
  const [trend, setTrend] = useState<TrendItem[]>([]);
  const [categories, setCategories] = useState<CategoryData | null>(null);
  const [recentSessions, setRecentSessions] = useState<SessionItem[]>([]);
  const [resumable, setResumable] = useState<any[]>([]);

  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [granularity, setGranularity] = useState<"day" | "week">("day");

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    try {
      const dateParams = new URLSearchParams({
        ...(fromDate ? { from: fromDate } : {}),
        ...(toDate ? { to: toDate } : {}),
      });
      const trendParams = new URLSearchParams({
        granularity,
        ...(fromDate ? { from: fromDate } : {}),
        ...(toDate ? { to: toDate } : {}),
      });

      const [sumRes, trendRes, catRes, histRes, resumableRes] = await Promise.all([
        apiClient<{ data: SummaryData }>(`/dashboard/summary?${dateParams.toString()}`),
        apiClient<{ data: TrendItem[] }>(`/dashboard/trend?${trendParams.toString()}`),
        apiClient<{ data: CategoryData }>(`/dashboard/categories?${dateParams.toString()}`),
        apiClient<{ data: SessionItem[] }>("/history?limit=5"),
        apiClient<{ data: any[] }>("/sessions?status=PAUSED,IN_PROGRESS"),
      ]);

      setSummary(sumRes.data);
      setTrend(trendRes.data);
      setCategories(catRes.data);
      setRecentSessions(histRes.data);
      setResumable(resumableRes.data || []);
    } catch (err: any) {
      if (err.status === 401) {
        router.push("/login");
        return;
      }
      setError(err.message || "Failed to load dashboard metrics");
    } finally {
      setLoading(false);
    }
  }, [fromDate, toDate, granularity, router]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  if (loading) {
    return <DashboardSkeleton />;
  }

  const hasData = (summary?.totalSessions || 0) > 0;
  const criteriaList = [
    { label: "Relevance", value: categories?.byCriterion.relevance || 0, color: "bg-emerald-600" },
    { label: "Correctness", value: categories?.byCriterion.correctness || 0, color: "bg-teal-600" },
    { label: "Clarity", value: categories?.byCriterion.clarity || 0, color: "bg-sky-600" },
    { label: "Completeness", value: categories?.byCriterion.completeness || 0, color: "bg-amber-600" },
  ];

  return (
    <div className="max-w-6xl mx-auto py-10 px-4 sm:px-6 lg:px-8 space-y-8 bg-white">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-slate-100">
        <div>
          <h1 className="text-3xl font-extrabold text-slate-900 tracking-tight">
            Candidate Dashboard
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Real-time analytics across completed interview loops and algorithmic practice.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Link
            href="/interview/new"
            className="px-5 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-xs font-semibold shadow-xs flex items-center gap-2 transition-colors"
          >
            <Target className="w-4 h-4" /> Start Interview
          </Link>
          <Link
            href="/coding"
            className="px-5 py-2.5 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 rounded-lg text-xs font-semibold shadow-xs flex items-center gap-2 transition-colors"
          >
            <Code2 className="w-4 h-4" /> Coding Sandbox
          </Link>
        </div>
      </div>

      <ErrorAlert error={error} />

      {/* Paused / Resumable Alert Banner */}
      {resumable.length > 0 && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-emerald-100 rounded-lg text-emerald-800">
              <Play className="w-4 h-4" />
            </div>
            <div>
              <p className="text-xs font-bold text-emerald-950">
                Incomplete interview session in progress
              </p>
              <p className="text-xs text-emerald-800">
                {resumable[0].role} ({resumable[0].type}) • Difficulty: {resumable[0].difficulty}
              </p>
            </div>
          </div>
          <Link
            href={`/interview/${resumable[0].id}`}
            className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-xs font-semibold shadow-xs shrink-0 text-center"
          >
            Resume Session
          </Link>
        </div>
      )}

      {/* Filter Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <span className="flex items-center gap-1 font-semibold text-slate-600 mr-1">
            <Filter className="w-3.5 h-3.5" /> Date Range:
          </span>
          <input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            aria-label="From date"
            className="px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-slate-700"
          />
          <span className="text-slate-400">to</span>
          <input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            aria-label="To date"
            className="px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-slate-700"
          />
          {(fromDate || toDate) && (
            <button
              onClick={() => {
                setFromDate("");
                setToDate("");
              }}
              className="px-2.5 py-1.5 text-slate-600 hover:text-slate-900 underline"
            >
              Reset
            </button>
          )}
        </div>

        <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5">
          <button
            onClick={() => setGranularity("day")}
            className={`px-3 py-1 rounded-md font-semibold transition-colors ${
              granularity === "day"
                ? "bg-emerald-700 text-white"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Daily
          </button>
          <button
            onClick={() => setGranularity("week")}
            className={`px-3 py-1 rounded-md font-semibold transition-colors ${
              granularity === "week"
                ? "bg-emerald-700 text-white"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Weekly
          </button>
        </div>
      </div>

      {/* Unified Stats Strip */}
      <div className="border border-slate-200 rounded-xl bg-slate-50/50 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 grid grid-cols-1 sm:grid-cols-4">
        <div className="p-5 space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
            <span>Total Loops</span>
            <Activity className="w-3.5 h-3.5 text-emerald-700" />
          </div>
          <div className="text-2xl font-extrabold text-slate-900">
            {summary?.totalSessions || 0}
          </div>
          <div className="text-[11px] text-slate-400">
            {summary?.completedSessions || 0} completed
          </div>
        </div>

        <div className="p-5 space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
            <span>Average Score</span>
            <TrendingUp className="w-3.5 h-3.5 text-emerald-700" />
          </div>
          <div className="text-2xl font-extrabold text-slate-900">
            {summary?.averageScore || 0}{" "}
            <span className="text-xs font-normal text-slate-400">/ 10</span>
          </div>
          <div className="text-[11px] text-slate-400">Weighted average</div>
        </div>

        <div className="p-5 space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
            <span>Peak Score</span>
            <Trophy className="w-3.5 h-3.5 text-amber-600" />
          </div>
          <div className="text-2xl font-extrabold text-slate-900">
            {summary?.bestScore || 0}{" "}
            <span className="text-xs font-normal text-slate-400">/ 10</span>
          </div>
          <div className="text-[11px] text-slate-400">Highest performance</div>
        </div>

        <div className="p-5 space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
            <span>Recent Activity</span>
            <Calendar className="w-3.5 h-3.5 text-emerald-700" />
          </div>
          <div className="text-base font-bold text-slate-900 truncate mt-1">
            {summary?.lastSessionAt
              ? new Date(summary.lastSessionAt).toLocaleDateString()
              : "No activity yet"}
          </div>
          <div className="text-[11px] text-slate-400">Last mock interview</div>
        </div>
      </div>

      {!hasData ? (
        <div className="p-12 text-center border border-dashed border-slate-200 rounded-xl space-y-4">
          <div className="w-12 h-12 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center mx-auto">
            <Target className="w-6 h-6" />
          </div>
          <h2 className="text-lg font-bold text-slate-900">Start your first interview loop</h2>
          <p className="text-xs text-slate-500 max-w-sm mx-auto">
            Choose your target role and question count. Dynamic scoring and progression data will appear here.
          </p>
          <Link
            href="/interview/new"
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white font-semibold rounded-lg text-xs shadow-xs"
          >
            <span>Begin Mock Session</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      ) : (
        <>
          {/* Performance Breakdown Section */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 border border-slate-200 rounded-xl p-6 bg-white space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-emerald-700" />
                  Score Progression ({granularity === "day" ? "Daily" : "Weekly"})
                </h2>
              </div>
              <ScoreTrendChart data={trend} />
            </div>

            <div className="lg:col-span-5 border border-slate-200 rounded-xl p-6 bg-white space-y-6">
              <div className="space-y-4">
                <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
                  <Layers className="w-4 h-4 text-emerald-700" />
                  Rubric Criteria Averages
                </h2>
                <div className="space-y-3">
                  {criteriaList.map((c) => (
                    <div key={c.label} className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="font-medium text-slate-600">{c.label}</span>
                        <span className="font-bold text-slate-900">{c.value} / 10</span>
                      </div>
                      <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                        <div
                          className={`${c.color} h-full rounded-full transition-all`}
                          style={{ width: `${c.value * 10}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {categories && categories.byType.length > 0 && (
                <div className="pt-4 border-t border-slate-100 space-y-3">
                  <h3 className="text-xs font-semibold text-slate-700 uppercase">
                    By Interview Type
                  </h3>
                  <div className="grid grid-cols-2 gap-2">
                    {categories.byType.map((cat) => (
                      <div
                        key={cat.type}
                        className="p-2.5 rounded-lg bg-slate-50 border border-slate-200/80 flex items-center justify-between text-xs"
                      >
                        <span className="font-semibold text-slate-700">{cat.type}</span>
                        <span className="font-bold text-emerald-700">{cat.averageScore}/10</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Recent Sessions Table */}
          <div className="border border-slate-200 rounded-xl overflow-hidden bg-white">
            <div className="px-6 py-4 border-b border-slate-200 flex justify-between items-center bg-slate-50/50">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                Recent Interview Sessions
              </h2>
              <Link
                href="/history"
                className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 flex items-center gap-1"
              >
                <span>View Full History</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            <div className="divide-y divide-slate-100 text-xs">
              {recentSessions.map((s) => (
                <Link
                  key={s.sessionId}
                  href={`/history/${s.sessionId}`}
                  className="p-4 flex items-center justify-between hover:bg-slate-50 transition-colors"
                >
                  <div className="space-y-0.5">
                    <p className="font-semibold text-slate-900 text-sm">
                      {s.role} <span className="text-slate-400 font-normal">• {s.type}</span>
                    </p>
                    <p className="text-xs text-slate-500">
                      {new Date(s.date).toLocaleDateString()} • Difficulty: {s.difficulty}
                    </p>
                  </div>

                  <div className="flex items-center gap-4">
                    <span
                      className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                        s.status === "COMPLETED"
                          ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                          : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      {s.status}
                    </span>
                    <span className="text-sm font-bold text-slate-900">
                      {s.overallScore} / 10
                    </span>
                    <ChevronRight className="w-4 h-4 text-slate-400" />
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
