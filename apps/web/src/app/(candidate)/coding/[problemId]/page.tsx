"use client";

import React, { useState, useEffect, useRef, useCallback, Suspense } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  Play,
  Send,
  RotateCcw,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  ArrowLeft,
  FileCode,
  ListOrdered,
  Lock,
  ChevronLeft,
  ChevronRight,
  Shuffle,
  ChevronUp,
  ChevronDown,
  Copy,
  Check,
  Sun,
  Moon,
  Sparkles,
  Terminal,
  PanelLeft,
} from "lucide-react";
import { apiClient } from "@/lib/api";
import { ErrorAlert } from "@/components/ui/ErrorAlert";

interface VisibleTestCase {
  id: string;
  input: string;
  expectedOutput: string;
  orderIndex: number;
}

interface ProblemDetail {
  id: string;
  title: string;
  slug: string;
  topic: string;
  difficulty: "EASY" | "MEDIUM" | "HARD";
  statement: string;
  constraints: string;
  sampleCases: Array<{ input: string; output: string }>;
  starterCode: {
    python: string;
    java: string;
    cpp: string;
  };
  visibleTestCases: VisibleTestCase[];
  isSolved: boolean;
  attemptCount: number;
}

interface ProblemSummaryItem {
  id: string;
  title: string;
  slug: string;
  topic: string;
  difficulty: "EASY" | "MEDIUM" | "HARD";
  isSolved: boolean;
}

interface AttemptItem {
  id: string;
  language: string;
  status: string;
  passedCount: number;
  totalCount: number;
  compileError?: string;
  results?: Array<{
    caseNo: number;
    visible: boolean;
    verdict: string;
    runtimeMs: number;
    expected?: string;
    actual?: string;
    stderr?: string;
  }>;
  createdAt: string;
}

function ProblemWorkspace() {
  const params = useParams();
  const router = useRouter();
  const problemParam = params.problemId as string;

  const [problem, setProblem] = useState<ProblemDetail | null>(null);
  const [problemList, setProblemList] = useState<ProblemSummaryItem[]>([]);
  const [showProblemDrawer, setShowProblemDrawer] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Left Panel Tab: 'description' | 'submissions'
  const [activeLeftTab, setActiveLeftTab] = useState<"description" | "submissions">(
    "description"
  );
  const [pastAttempts, setPastAttempts] = useState<AttemptItem[]>([]);
  const [attemptsLoading, setAttemptsLoading] = useState(false);

  // Code Editor State
  const [language, setLanguage] = useState<"python" | "java" | "cpp">("python");
  const [code, setCode] = useState<string>("");
  const [fontSize, setFontSize] = useState<number>(13);
  const [editorTheme, setEditorTheme] = useState<"dark" | "light">("dark");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Split Pane Sizing
  const [leftWidthPct, setLeftWidthPct] = useState<number>(44);
  const [consoleHeightPx, setConsoleHeightPx] = useState<number>(250);
  const [consoleCollapsed, setConsoleCollapsed] = useState<boolean>(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const rightPaneRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const lineNumRef = useRef<HTMLDivElement>(null);

  // Bottom Panel State: 'cases' | 'custom' | 'results'
  const [activeBottomTab, setActiveBottomTab] = useState<"cases" | "custom" | "results">(
    "cases"
  );
  const [selectedCaseIdx, setSelectedCaseIdx] = useState(0);
  const [customInput, setCustomInput] = useState("");

  // Execution states
  const [running, setRunning] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [executionOutput, setExecutionOutput] = useState<{
    status?: string;
    passedCount?: number;
    total?: number;
    compileError?: string;
    results?: Array<{
      caseNo: number;
      visible: boolean;
      verdict: string;
      runtimeMs: number;
      expected?: string;
      actual?: string;
      stderr?: string;
    }>;
  } | null>(null);

  const getDraftKey = (probId: string, lang: string) => `sdp_code_draft:${probId}:${lang}`;

  // Load Problem Data & Problem List for Prev/Next
  useEffect(() => {
    async function fetchProblem() {
      setLoading(true);
      setError(null);
      setExecutionOutput(null);
      try {
        const [probRes, listRes] = await Promise.all([
          apiClient<{ data: ProblemDetail }>(`/coding/problems/${problemParam}`),
          apiClient<{ data: ProblemSummaryItem[] }>(`/coding/problems?limit=100`),
        ]);
        const p = probRes.data;
        setProblem(p);
        setProblemList(listRes.data || []);

        const savedDraft =
          typeof window !== "undefined"
            ? localStorage.getItem(getDraftKey(p.id, language))
            : null;
        if (savedDraft !== null) {
          setCode(savedDraft);
        } else if (p.starterCode) {
          setCode(p.starterCode[language] || "");
        }
      } catch (err: any) {
        if (err.status === 401) {
          router.push("/login");
          return;
        }
        setError(err.message || "Failed to load problem statement");
      } finally {
        setLoading(false);
      }
    }
    fetchProblem();
  }, [problemParam, router]);

  // Persist draft on code change
  const handleCodeChange = (newCode: string) => {
    setCode(newCode);
    if (problem?.id && typeof window !== "undefined") {
      localStorage.setItem(getDraftKey(problem.id, language), newCode);
    }
  };

  // When language changes, load draft or starter code
  const handleLanguageChange = (newLang: "python" | "java" | "cpp") => {
    setLanguage(newLang);
    if (!problem) return;
    const savedDraft =
      typeof window !== "undefined"
        ? localStorage.getItem(getDraftKey(problem.id, newLang))
        : null;
    if (savedDraft !== null) {
      setCode(savedDraft);
    } else if (problem.starterCode?.[newLang]) {
      setCode(problem.starterCode[newLang]);
    }
  };

  const handleResetCode = () => {
    if (problem?.starterCode?.[language]) {
      const starter = problem.starterCode[language];
      setCode(starter);
      if (typeof window !== "undefined") {
        localStorage.removeItem(getDraftKey(problem.id, language));
      }
    }
  };

  // Load Past Submissions for problem
  const loadPastAttempts = useCallback(async () => {
    if (!problem?.id) return;
    setAttemptsLoading(true);
    try {
      const res = await apiClient<{ data: AttemptItem[] }>(
        `/coding/attempts?problemId=${problem.id}&limit=20`
      );
      setPastAttempts(res.data || []);
    } catch (err) {
      console.error("Failed to load attempts:", err);
    } finally {
      setAttemptsLoading(false);
    }
  }, [problem?.id]);

  useEffect(() => {
    if (activeLeftTab === "submissions" && problem?.id) {
      loadPastAttempts();
    }
  }, [activeLeftTab, problem?.id, loadPastAttempts]);

  // Run Code
  const handleRunCode = useCallback(async () => {
    if (!problem?.id || running || submitting) return;
    setRunning(true);
    setError(null);
    setConsoleCollapsed(false);
    setActiveBottomTab("results");
    try {
      const payload: any = { language, code };
      if (activeBottomTab === "custom" && customInput.trim()) {
        payload.customInput = customInput;
      }

      const res = await apiClient<{ data: any }>(
        `/coding/problems/${problem.id}/run`,
        {
          method: "POST",
          body: JSON.stringify(payload),
        }
      );

      setExecutionOutput(res.data);
    } catch (err: any) {
      setError(err.message || "Failed to execute code");
    } finally {
      setRunning(false);
    }
  }, [problem?.id, running, submitting, language, code, activeBottomTab, customInput]);

  // Submit Code
  const handleSubmitCode = useCallback(async () => {
    if (!problem?.id || running || submitting) return;
    setSubmitting(true);
    setError(null);
    setConsoleCollapsed(false);
    setActiveBottomTab("results");
    try {
      const idempotencyKey = `sub-${problem.id}-${Date.now()}`;
      const res = await apiClient<{ data: AttemptItem }>(
        `/coding/problems/${problem.id}/submit`,
        {
          method: "POST",
          headers: { "Idempotency-Key": idempotencyKey },
          body: JSON.stringify({ language, code }),
        }
      );

      setExecutionOutput({
        status: res.data.status,
        passedCount: res.data.passedCount,
        total: res.data.totalCount,
        compileError: res.data.compileError,
        results: res.data.results,
      });

      if (res.data.status === "PASSED") {
        setProblem((prev) => (prev ? { ...prev, isSolved: true } : prev));
        setProblemList((prev) =>
          prev.map((item) =>
            item.id === problem.id ? { ...item, isSolved: true } : item
          )
        );
      }
      if (activeLeftTab === "submissions") {
        loadPastAttempts();
      }
    } catch (err: any) {
      setError(err.message || "Submission failed");
    } finally {
      setSubmitting(false);
    }
  }, [problem?.id, running, submitting, language, code, activeLeftTab, loadPastAttempts]);

  // Global keyboard shortcuts: Ctrl/Cmd+Enter = Run, Ctrl/Cmd+Shift+Enter = Submit
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
        e.preventDefault();
        if (e.shiftKey) {
          handleSubmitCode();
        } else {
          handleRunCode();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleRunCode, handleSubmitCode]);

  // Editor ergonomics: Tab, auto-indent on Enter, auto-pair brackets/quotes
  const handleEditorKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    const textarea = e.currentTarget;
    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;

    if (e.key === "Tab") {
      e.preventDefault();
      const updated = code.substring(0, start) + "    " + code.substring(end);
      handleCodeChange(updated);
      requestAnimationFrame(() => {
        textarea.selectionStart = textarea.selectionEnd = start + 4;
      });
      return;
    }

    if (e.key === "Enter") {
      e.preventDefault();
      const lineStart = code.lastIndexOf("\n", start - 1) + 1;
      const currentLine = code.substring(lineStart, start);
      const indentMatch = currentLine.match(/^(\s*)/);
      let indent = indentMatch ? indentMatch[1] : "";
      if (currentLine.trimEnd().endsWith(":") || currentLine.trimEnd().endsWith("{")) {
        indent += "    ";
      }
      const updated = code.substring(0, start) + "\n" + indent + code.substring(end);
      handleCodeChange(updated);
      requestAnimationFrame(() => {
        const pos = start + 1 + indent.length;
        textarea.selectionStart = textarea.selectionEnd = pos;
      });
      return;
    }

    const pairs: Record<string, string> = {
      "(": ")",
      "[": "]",
      "{": "}",
      '"': '"',
      "'": "'",
    };
    if (pairs[e.key] && start === end) {
      e.preventDefault();
      const close = pairs[e.key];
      const updated = code.substring(0, start) + e.key + close + code.substring(end);
      handleCodeChange(updated);
      requestAnimationFrame(() => {
        textarea.selectionStart = textarea.selectionEnd = start + 1;
      });
    }
  };

  // Drag handlers for horizontal & vertical splitters
  const startHorizontalDrag = (e: React.MouseEvent) => {
    e.preventDefault();
    const onMove = (ev: MouseEvent) => {
      if (!containerRef.current) return;
      const rect = containerRef.current.getBoundingClientRect();
      const pct = ((ev.clientX - rect.left) / rect.width) * 100;
      setLeftWidthPct(Math.min(70, Math.max(28, pct)));
    };
    const onUp = () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  };

  const startVerticalDrag = (e: React.MouseEvent) => {
    e.preventDefault();
    setConsoleCollapsed(false);
    const onMove = (ev: MouseEvent) => {
      if (!rightPaneRef.current) return;
      const rect = rightPaneRef.current.getBoundingClientRect();
      const newHeight = rect.bottom - ev.clientY;
      setConsoleHeightPx(Math.min(460, Math.max(140, newHeight)));
    };
    const onUp = () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  };

  const copyText = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1500);
  };

  const currentIdx = problemList.findIndex((p) => p.id === problem?.id);
  const prevProblem = currentIdx > 0 ? problemList[currentIdx - 1] : null;
  const nextProblem =
    currentIdx >= 0 && currentIdx < problemList.length - 1
      ? problemList[currentIdx + 1]
      : null;

  const handleRandomNavigate = () => {
    if (problemList.length === 0) return;
    const pool = problemList.filter((p) => p.id !== problem?.id);
    const pick = (pool.length > 0 ? pool : problemList)[
      Math.floor(Math.random() * (pool.length > 0 ? pool.length : problemList.length))
    ];
    router.push(`/coding/${pick.slug || pick.id}`);
  };

  const getDifficultyColor = (diff: string) => {
    switch (diff) {
      case "EASY":
        return "bg-emerald-50 text-emerald-700 border-emerald-200";
      case "MEDIUM":
        return "bg-amber-50 text-amber-700 border-amber-200";
      case "HARD":
        return "bg-rose-50 text-rose-700 border-rose-200";
      default:
        return "bg-slate-100 text-slate-700 border-slate-200";
    }
  };

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto py-20 px-4 text-center space-y-4">
        <div className="w-10 h-10 border-4 border-emerald-700 border-t-transparent rounded-full animate-spin mx-auto" />
        <p className="text-sm text-slate-500">Loading LeetCode-style IDE workspace...</p>
      </div>
    );
  }

  if (!problem) {
    return (
      <div className="max-w-xl mx-auto py-20 px-4 text-center space-y-4">
        <AlertTriangle className="w-12 h-12 text-rose-500 mx-auto" />
        <h2 className="text-xl font-bold text-slate-900">Problem Not Found</h2>
        <p className="text-sm text-slate-500">
          The problem you are looking for does not exist or may have been moved.
        </p>
        <Link
          href="/coding"
          className="inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-700 text-white font-medium rounded-lg hover:bg-emerald-800"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Problem Bank
        </Link>
      </div>
    );
  }

  const lines = code.split("\n");
  const isDark = editorTheme === "dark";

  return (
    <div className="h-[calc(100vh-4rem)] flex flex-col bg-slate-100 overflow-hidden relative">
      {/* Slide-out Problem List Drawer */}
      {showProblemDrawer && (
        <div className="fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setShowProblemDrawer(false)}
          />
          <div className="relative w-80 max-w-full bg-white h-full shadow-2xl border-r border-slate-200 flex flex-col z-10">
            <div className="px-4 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2 font-bold text-sm text-slate-900">
                <Terminal className="w-4 h-4 text-emerald-700" />
                Problem List ({problemList.length})
              </div>
              <button
                onClick={() => setShowProblemDrawer(false)}
                className="text-xs text-slate-500 hover:text-slate-900 font-semibold"
              >
                Close
              </button>
            </div>
            <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
              {problemList.map((item, idx) => (
                <Link
                  key={item.id}
                  href={`/coding/${item.slug || item.id}`}
                  onClick={() => setShowProblemDrawer(false)}
                  className={`px-4 py-3 flex items-center justify-between text-xs hover:bg-slate-50 transition-colors ${
                    item.id === problem.id ? "bg-emerald-50/70 font-semibold" : ""
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0 pr-2">
                    {item.isSolved ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    ) : (
                      <span className="w-3.5 text-slate-400 text-right shrink-0">
                        {idx + 1}.
                      </span>
                    )}
                    <span className="truncate text-slate-800">{item.title}</span>
                  </div>
                  <span
                    className={`px-1.5 py-0.5 text-[10px] font-bold rounded border shrink-0 ${getDifficultyColor(
                      item.difficulty
                    )}`}
                  >
                    {item.difficulty[0]}
                  </span>
                </Link>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Top IDE Toolbar */}
      <div className="bg-white border-b border-slate-200 px-3 sm:px-4 py-2 flex flex-wrap items-center justify-between gap-2 shrink-0">
        {/* Left: Navigation & Problem Switcher */}
        <div className="flex items-center gap-2 min-w-0">
          <Link
            href="/coding"
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors"
            title="All Coding Problems"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>

          <button
            onClick={() => setShowProblemDrawer(true)}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700"
          >
            <PanelLeft className="w-3.5 h-3.5 text-emerald-700" />
            <span className="hidden sm:inline">Problems</span>
          </button>

          <div className="flex items-center border border-slate-200 rounded-lg overflow-hidden">
            <button
              disabled={!prevProblem}
              onClick={() =>
                prevProblem && router.push(`/coding/${prevProblem.slug || prevProblem.id}`)
              }
              className="p-1.5 text-slate-600 hover:bg-slate-100 disabled:opacity-30"
              title="Previous Problem"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <button
              disabled={!nextProblem}
              onClick={() =>
                nextProblem && router.push(`/coding/${nextProblem.slug || nextProblem.id}`)
              }
              className="p-1.5 text-slate-600 hover:bg-slate-100 border-l border-slate-200 disabled:opacity-30"
              title="Next Problem"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={handleRandomNavigate}
              className="p-1.5 text-slate-600 hover:bg-slate-100 border-l border-slate-200"
              title="Pick Random Problem"
            >
              <Shuffle className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="hidden md:flex items-center gap-2 pl-2 truncate">
            <h1 className="font-bold text-sm text-slate-900 truncate">{problem.title}</h1>
            {problem.isSolved && (
              <span className="inline-flex items-center gap-1 text-[11px] text-emerald-700 font-semibold bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                <CheckCircle2 className="w-3 h-3" />
                Solved
              </span>
            )}
          </div>
        </div>

        {/* Center/Right: Run & Submit */}
        <div className="flex items-center gap-2">
          <button
            onClick={handleRunCode}
            disabled={running || submitting}
            title="Run Sample Cases (Ctrl + Enter)"
            className="flex items-center gap-1.5 px-3.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold rounded-lg transition-all active:scale-95 disabled:opacity-50"
          >
            <Play className="w-3.5 h-3.5 text-emerald-700 fill-current" />
            {running ? "Running..." : "Run"}
          </button>

          <button
            onClick={handleSubmitCode}
            disabled={running || submitting}
            title="Submit All Test Cases (Ctrl + Shift + Enter)"
            className="flex items-center gap-1.5 px-4 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold rounded-lg shadow-xs transition-all active:scale-95 disabled:opacity-50"
          >
            <Send className="w-3.5 h-3.5" />
            {submitting ? "Submitting..." : "Submit"}
          </button>
        </div>
      </div>

      {error && (
        <div className="px-4 pt-2 shrink-0">
          <ErrorAlert error={error} />
        </div>
      )}

      {/* Resizable Split-Pane Workspace */}
      <div
        ref={containerRef}
        className="flex-1 flex flex-col lg:flex-row overflow-hidden p-2 gap-2 lg:gap-0"
      >
        {/* Left Panel: Problem Description & Submissions */}
        <div
          style={{ width: undefined }}
          className="w-full lg:w-[var(--left-w)] bg-white rounded-xl border border-slate-200 flex flex-col overflow-hidden shrink-0"
          // Use CSS custom property on desktop
          {...({
            style: { ["--left-w" as any]: `${leftWidthPct}%` },
          } as any)}
        >
          {/* Tabs */}
          <div className="flex items-center justify-between border-b border-slate-200 px-3 bg-slate-50/60 shrink-0">
            <div className="flex">
              <button
                onClick={() => setActiveLeftTab("description")}
                className={`py-2.5 px-3 text-xs font-semibold border-b-2 flex items-center gap-1.5 transition-colors ${
                  activeLeftTab === "description"
                    ? "border-emerald-700 text-emerald-700"
                    : "border-transparent text-slate-500 hover:text-slate-800"
                }`}
              >
                <FileCode className="w-3.5 h-3.5" />
                Description
              </button>
              <button
                onClick={() => setActiveLeftTab("submissions")}
                className={`py-2.5 px-3 text-xs font-semibold border-b-2 flex items-center gap-1.5 transition-colors ${
                  activeLeftTab === "submissions"
                    ? "border-emerald-700 text-emerald-700"
                    : "border-transparent text-slate-500 hover:text-slate-800"
                }`}
              >
                <ListOrdered className="w-3.5 h-3.5" />
                Submissions
              </button>
            </div>
          </div>

          <div className="p-5 space-y-5 flex-1 overflow-y-auto">
            {activeLeftTab === "description" ? (
              <div className="space-y-5 text-sm text-slate-800 leading-relaxed">
                {/* Title & Badges */}
                <div className="space-y-2">
                  <h2 className="text-xl font-extrabold text-slate-900">
                    {problem.title}
                  </h2>
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`px-2.5 py-0.5 text-[11px] font-bold rounded-full border ${getDifficultyColor(
                        problem.difficulty
                      )}`}
                    >
                      {problem.difficulty}
                    </span>
                    <span className="px-2.5 py-0.5 text-[11px] bg-slate-100 text-slate-700 rounded-full font-medium">
                      {problem.topic}
                    </span>
                  </div>
                </div>

                {/* Statement */}
                <div className="whitespace-pre-line text-sm text-slate-700 leading-relaxed">
                  {problem.statement}
                </div>

                {/* Sample Test Cases */}
                {Array.isArray(problem.sampleCases) && problem.sampleCases.length > 0 && (
                  <div className="space-y-3">
                    {problem.sampleCases.map((sc, idx) => (
                      <div
                        key={idx}
                        className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 space-y-2 text-xs"
                      >
                        <div className="font-bold text-slate-700">
                          Example {idx + 1}:
                        </div>
                        <div className="space-y-1">
                          <div className="flex items-center justify-between">
                            <span className="text-slate-500 font-semibold">Input:</span>
                            <button
                              onClick={() => copyText(sc.input, `in-${idx}`)}
                              className="text-slate-400 hover:text-slate-700 flex items-center gap-1 text-[10px]"
                            >
                              {copiedId === `in-${idx}` ? (
                                <Check className="w-3 h-3 text-emerald-600" />
                              ) : (
                                <Copy className="w-3 h-3" />
                              )}
                              Copy
                            </button>
                          </div>
                          <pre className="bg-white p-2 rounded-lg border border-slate-200 font-mono text-slate-800 overflow-x-auto">
                            {sc.input}
                          </pre>
                        </div>
                        <div className="space-y-1">
                          <span className="text-slate-500 font-semibold">Output:</span>
                          <pre className="bg-white p-2 rounded-lg border border-slate-200 font-mono text-slate-800 overflow-x-auto">
                            {sc.output}
                          </pre>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* Constraints */}
                {problem.constraints && (
                  <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 space-y-1.5">
                    <h4 className="text-xs font-bold text-slate-600 uppercase tracking-wider">
                      Constraints
                    </h4>
                    <pre className="text-xs font-mono text-slate-700 whitespace-pre-wrap">
                      {problem.constraints}
                    </pre>
                  </div>
                )}
              </div>
            ) : (
              /* Submissions History */
              <div className="space-y-2.5">
                {attemptsLoading ? (
                  <div className="py-10 text-center text-xs text-slate-400">
                    Loading submissions...
                  </div>
                ) : pastAttempts.length === 0 ? (
                  <div className="py-12 text-center text-xs text-slate-400 space-y-2">
                    <Sparkles className="w-6 h-6 mx-auto text-slate-300" />
                    <p>No submissions yet. Click Submit to evaluate against all test cases.</p>
                  </div>
                ) : (
                  pastAttempts.map((att) => (
                    <div
                      key={att.id}
                      className="p-3 rounded-xl border border-slate-200 bg-white flex items-center justify-between hover:border-slate-300 transition-colors"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span
                            className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                              att.status === "PASSED"
                                ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                                : "bg-rose-50 text-rose-700 border border-rose-200"
                            }`}
                          >
                            {att.status}
                          </span>
                          <span className="text-[11px] font-semibold text-slate-600 uppercase bg-slate-100 px-1.5 py-0.5 rounded">
                            {att.language}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {new Date(att.createdAt).toLocaleString()}
                        </div>
                      </div>

                      <div className="text-right text-xs">
                        <span className="font-bold text-slate-800">
                          {att.passedCount} / {att.totalCount}
                        </span>
                        <span className="text-slate-400 block text-[10px]">cases passed</span>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        </div>

        {/* Horizontal Resizable Splitter (Desktop) */}
        <div
          onMouseDown={startHorizontalDrag}
          className="hidden lg:flex w-2 cursor-col-resize items-center justify-center group hover:bg-emerald-500/10 transition-colors shrink-0"
          title="Drag to resize panels"
        >
          <div className="w-0.5 h-10 bg-slate-300 group-hover:bg-emerald-600 rounded-full" />
        </div>

        {/* Right Panel: Code Editor + Resizable Test Console */}
        <div
          ref={rightPaneRef}
          className="flex-1 flex flex-col gap-0 overflow-hidden min-w-0"
        >
          {/* Code Editor Card */}
          <div
            className={`flex-1 flex flex-col rounded-xl border overflow-hidden min-h-[220px] ${
              isDark
                ? "bg-[#0d1117] border-slate-800 text-slate-100"
                : "bg-white border-slate-200 text-slate-900"
            }`}
          >
            {/* Editor Sub-header */}
            <div
              className={`px-3 py-2 border-b flex items-center justify-between gap-2 shrink-0 ${
                isDark
                  ? "bg-[#161b22] border-slate-800 text-slate-300"
                  : "bg-slate-50 border-slate-200 text-slate-700"
              }`}
            >
              <div className="flex items-center gap-2">
                <select
                  value={language}
                  onChange={(e) =>
                    handleLanguageChange(e.target.value as "python" | "java" | "cpp")
                  }
                  className={`text-xs px-2.5 py-1 rounded-md font-semibold border focus:outline-none focus:ring-1 focus:ring-emerald-500 ${
                    isDark
                      ? "bg-slate-900 border-slate-700 text-slate-200"
                      : "bg-white border-slate-300 text-slate-800"
                  }`}
                >
                  <option value="python">Python 3</option>
                  <option value="java">Java 17</option>
                  <option value="cpp">C++ (GCC)</option>
                </select>

                <span className="hidden sm:inline text-[11px] opacity-60 font-mono">
                  solution.{language === "python" ? "py" : language === "cpp" ? "cpp" : "java"}
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                <select
                  value={fontSize}
                  onChange={(e) => setFontSize(Number(e.target.value))}
                  aria-label="Editor font size"
                  className={`text-[11px] px-2 py-1 rounded border ${
                    isDark
                      ? "bg-slate-900 border-slate-700 text-slate-300"
                      : "bg-white border-slate-300 text-slate-700"
                  }`}
                >
                  <option value={12}>12px</option>
                  <option value={13}>13px</option>
                  <option value={15}>15px</option>
                </select>

                <button
                  onClick={() => setEditorTheme(isDark ? "light" : "dark")}
                  className={`p-1.5 rounded-md ${
                    isDark ? "hover:bg-slate-800 text-slate-300" : "hover:bg-slate-200 text-slate-600"
                  }`}
                  title={isDark ? "Switch to Light Editor" : "Switch to Dark Editor"}
                >
                  {isDark ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
                </button>

                <button
                  onClick={handleResetCode}
                  className={`p-1.5 rounded-md flex items-center gap-1 text-[11px] font-medium ${
                    isDark ? "hover:bg-slate-800 text-slate-300" : "hover:bg-slate-200 text-slate-600"
                  }`}
                  title="Reset to Starter Code"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Editor Body with Line Numbers Gutter */}
            <div className="flex-1 flex overflow-hidden relative">
              <div
                ref={lineNumRef}
                style={{ fontSize: `${fontSize}px`, lineHeight: "1.6" }}
                className={`py-3 px-2.5 text-right font-mono select-none overflow-hidden shrink-0 border-r ${
                  isDark
                    ? "bg-[#0d1117] border-slate-800/80 text-slate-600"
                    : "bg-slate-50 border-slate-200 text-slate-400"
                }`}
              >
                {lines.map((_, i) => (
                  <div key={i}>{i + 1}</div>
                ))}
              </div>

              <textarea
                ref={textareaRef}
                value={code}
                onChange={(e) => handleCodeChange(e.target.value)}
                onKeyDown={handleEditorKeyDown}
                onScroll={(e) => {
                  if (lineNumRef.current) {
                    lineNumRef.current.scrollTop = e.currentTarget.scrollTop;
                  }
                }}
                spellCheck={false}
                style={{ fontSize: `${fontSize}px`, lineHeight: "1.6" }}
                className={`flex-1 w-full p-3 font-mono resize-none focus:outline-none border-none ${
                  isDark
                    ? "bg-[#0d1117] text-slate-100 selection:bg-emerald-900 selection:text-emerald-100"
                    : "bg-white text-slate-900 selection:bg-emerald-100 selection:text-emerald-900"
                }`}
                placeholder={`Write your ${language} solution here...`}
              />
            </div>

            {/* Editor Footer Status */}
            <div
              className={`px-3 py-1 border-t text-[10px] flex items-center justify-between shrink-0 ${
                isDark
                  ? "bg-[#161b22] border-slate-800 text-slate-500"
                  : "bg-slate-50 border-slate-200 text-slate-500"
              }`}
            >
              <span>Ctrl+Enter: Run • Ctrl+Shift+Enter: Submit</span>
              <span>{lines.length} lines • Draft auto-saved</span>
            </div>
          </div>

          {/* Vertical Resizable Splitter */}
          <div
            onMouseDown={startVerticalDrag}
            className="h-2 cursor-row-resize flex items-center justify-center group hover:bg-emerald-500/10 transition-colors shrink-0"
            title="Drag to resize console"
          >
            <div className="h-0.5 w-12 bg-slate-300 group-hover:bg-emerald-600 rounded-full" />
          </div>

          {/* Bottom Console / Testcase Drawer */}
          <div
            style={{ height: consoleCollapsed ? "40px" : `${consoleHeightPx}px` }}
            className="rounded-xl border border-slate-200 bg-white flex flex-col overflow-hidden shrink-0 transition-[height] duration-75"
          >
            {/* Console Header */}
            <div className="flex items-center justify-between px-3 border-b border-slate-200 bg-slate-50/80 h-10 shrink-0">
              <div className="flex items-center h-full">
                <button
                  onClick={() => {
                    setActiveBottomTab("cases");
                    setConsoleCollapsed(false);
                  }}
                  className={`h-full px-3 text-xs font-semibold border-b-2 transition-colors ${
                    activeBottomTab === "cases" && !consoleCollapsed
                      ? "border-emerald-700 text-emerald-700"
                      : "border-transparent text-slate-500 hover:text-slate-800"
                  }`}
                >
                  Testcase
                </button>
                <button
                  onClick={() => {
                    setActiveBottomTab("custom");
                    setConsoleCollapsed(false);
                  }}
                  className={`h-full px-3 text-xs font-semibold border-b-2 transition-colors ${
                    activeBottomTab === "custom" && !consoleCollapsed
                      ? "border-emerald-700 text-emerald-700"
                      : "border-transparent text-slate-500 hover:text-slate-800"
                  }`}
                >
                  Custom Input
                </button>
                <button
                  onClick={() => {
                    setActiveBottomTab("results");
                    setConsoleCollapsed(false);
                  }}
                  className={`h-full px-3 text-xs font-semibold border-b-2 transition-colors flex items-center gap-1.5 ${
                    activeBottomTab === "results" && !consoleCollapsed
                      ? "border-emerald-700 text-emerald-700"
                      : "border-transparent text-slate-500 hover:text-slate-800"
                  }`}
                >
                  Test Result
                  {executionOutput && (
                    <span
                      className={`w-2 h-2 rounded-full ${
                        executionOutput.status === "PASSED" ||
                        (!executionOutput.status &&
                          executionOutput.passedCount === executionOutput.total)
                          ? "bg-emerald-500"
                          : "bg-rose-500"
                      }`}
                    />
                  )}
                </button>
              </div>

              <div className="flex items-center gap-2">
                {(running || submitting) && (
                  <div className="flex items-center gap-1.5 text-xs text-amber-700 font-medium">
                    <div className="w-3 h-3 border-2 border-amber-600 border-t-transparent rounded-full animate-spin" />
                    <span>{running ? "Running..." : "Judging..."}</span>
                  </div>
                )}
                <button
                  onClick={() => setConsoleCollapsed((c) => !c)}
                  className="p-1 text-slate-500 hover:text-slate-800 rounded"
                  title={consoleCollapsed ? "Expand Console" : "Collapse Console"}
                >
                  {consoleCollapsed ? (
                    <ChevronUp className="w-4 h-4" />
                  ) : (
                    <ChevronDown className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            {/* Console Body */}
            {!consoleCollapsed && (
              <div className="flex-1 p-3.5 overflow-y-auto text-xs font-mono bg-white">
                {activeBottomTab === "cases" && (
                  <div className="space-y-3">
                    <div className="flex flex-wrap gap-2">
                      {problem.visibleTestCases.map((tc, idx) => (
                        <button
                          key={tc.id}
                          onClick={() => setSelectedCaseIdx(idx)}
                          className={`px-3 py-1 rounded-lg text-xs font-sans font-semibold transition-colors border ${
                            selectedCaseIdx === idx
                              ? "bg-slate-900 text-white border-slate-900"
                              : "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100"
                          }`}
                        >
                          Case {idx + 1}
                        </button>
                      ))}
                    </div>

                    {problem.visibleTestCases[selectedCaseIdx] && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <div className="text-[11px] text-slate-500 font-sans font-semibold mb-1">
                            Input
                          </div>
                          <pre className="bg-slate-50 p-2.5 rounded-lg border border-slate-200 text-slate-800 whitespace-pre-wrap">
                            {problem.visibleTestCases[selectedCaseIdx].input}
                          </pre>
                        </div>
                        <div>
                          <div className="text-[11px] text-slate-500 font-sans font-semibold mb-1">
                            Expected Output
                          </div>
                          <pre className="bg-slate-50 p-2.5 rounded-lg border border-slate-200 text-emerald-700 whitespace-pre-wrap">
                            {problem.visibleTestCases[selectedCaseIdx].expectedOutput}
                          </pre>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {activeBottomTab === "custom" && (
                  <div className="space-y-2 h-full flex flex-col">
                    <label className="text-[11px] text-slate-500 font-sans font-semibold">
                      Custom Stdin Input:
                    </label>
                    <textarea
                      value={customInput}
                      onChange={(e) => setCustomInput(e.target.value)}
                      placeholder="Enter custom input here..."
                      className="flex-1 w-full bg-slate-50 p-2.5 rounded-lg border border-slate-200 text-slate-800 font-mono text-xs focus:outline-none focus:border-emerald-500 resize-none"
                    />
                  </div>
                )}

                {activeBottomTab === "results" && (
                  <div>
                    {!executionOutput ? (
                      <div className="text-slate-400 py-8 text-center font-sans">
                        Click <strong>Run</strong> (Ctrl+Enter) or <strong>Submit</strong> to see test results.
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {/* Verdict Banner */}
                        <div className="flex items-center justify-between pb-2 border-b border-slate-100 font-sans">
                          <div className="flex items-center gap-2">
                            {executionOutput.status === "PASSED" ||
                            (!executionOutput.status &&
                              executionOutput.passedCount === executionOutput.total) ? (
                              <span className="flex items-center gap-1.5 text-emerald-700 font-bold text-sm">
                                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                                Accepted
                              </span>
                            ) : (
                              <span className="flex items-center gap-1.5 text-rose-600 font-bold text-sm">
                                <XCircle className="w-4 h-4 text-rose-600" />
                                {executionOutput.status || "Wrong Answer / Error"}
                              </span>
                            )}

                            {executionOutput.total !== undefined && (
                              <span className="text-xs text-slate-500">
                                ({executionOutput.passedCount} / {executionOutput.total} passed)
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Compile Error Message */}
                        {executionOutput.compileError && (
                          <div className="bg-rose-50 border border-rose-200 p-3 rounded-lg text-rose-800 space-y-1">
                            <div className="font-bold font-sans text-xs">
                              Compilation / Execution Error
                            </div>
                            <pre className="whitespace-pre-wrap font-mono text-[11px]">
                              {executionOutput.compileError}
                            </pre>
                          </div>
                        )}

                        {/* Case Results List */}
                        {executionOutput.results && executionOutput.results.length > 0 && (
                          <div className="space-y-2">
                            {executionOutput.results.map((r) => (
                              <div
                                key={r.caseNo}
                                className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 space-y-1.5"
                              >
                                <div className="flex items-center justify-between font-sans">
                                  <div className="flex items-center gap-2">
                                    <span className="font-semibold text-slate-800">
                                      Case {r.caseNo}
                                    </span>
                                    {!r.visible && (
                                      <span className="flex items-center gap-1 text-[10px] bg-slate-200 text-slate-600 px-1.5 py-0.5 rounded">
                                        <Lock className="w-2.5 h-2.5" />
                                        Hidden
                                      </span>
                                    )}
                                    <span
                                      className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                                        r.verdict === "PASSED"
                                          ? "bg-emerald-100 text-emerald-800"
                                          : "bg-rose-100 text-rose-800"
                                      }`}
                                    >
                                      {r.verdict}
                                    </span>
                                  </div>
                                  <span className="text-slate-500 text-[11px]">
                                    {r.runtimeMs} ms
                                  </span>
                                </div>

                                {r.visible && (
                                  <div className="grid grid-cols-2 gap-2 text-[11px] pt-1 border-t border-slate-200/80">
                                    {r.expected !== undefined && (
                                      <div>
                                        <span className="text-slate-500 font-sans block">
                                          Expected:
                                        </span>
                                        <span className="text-emerald-700 font-semibold">
                                          {r.expected}
                                        </span>
                                      </div>
                                    )}
                                    {r.actual !== undefined && (
                                      <div>
                                        <span className="text-slate-500 font-sans block">
                                          Output:
                                        </span>
                                        <span className="text-slate-800">
                                          {r.actual || "<empty>"}
                                        </span>
                                      </div>
                                    )}
                                  </div>
                                )}
                                {r.stderr && (
                                  <div className="text-[11px] text-rose-600 pt-1">
                                    stderr: {r.stderr}
                                  </div>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function ProblemPage() {
  return (
    <Suspense
      fallback={
        <div className="max-w-7xl mx-auto py-20 px-4 text-center text-sm text-slate-500">
          Loading IDE...
        </div>
      }
    >
      <ProblemWorkspace />
    </Suspense>
  );
}
