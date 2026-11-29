"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  ClipboardList,
  GitCompare,
  Loader2,
  Play,
  RefreshCw,
  ShieldAlert,
  Stethoscope,
  XCircle,
} from "lucide-react";
import { ApiErrorAlert } from "@/components/ApiErrorAlert";
import { evaluationApi } from "@/lib/api";
import type {
  EvalQAItem,
  MetricSummary,
  PipelineMode,
  RegressionCompareData,
  RunEvaluationData,
} from "@/types/rag";

const METRIC_META: Array<{
  key: keyof MetricSummary;
  label: string;
  kor: string;
  group: "Retriever" | "Generator";
}> = [
  {
    key: "context_precision",
    label: "Context Precision",
    kor: "검색 정밀도",
    group: "Retriever",
  },
  {
    key: "context_recall",
    label: "Context Recall",
    kor: "검색 재현율",
    group: "Retriever",
  },
  {
    key: "faithfulness",
    label: "Faithfulness",
    kor: "근거 충실성",
    group: "Generator",
  },
  {
    key: "answer_relevancy",
    label: "Answer Relevancy",
    kor: "답변 관련성",
    group: "Generator",
  },
];

function failureBadgeStyle(failureType: string) {
  switch (failureType) {
    case "PASS":
      return {
        pill: "bg-emerald-100 text-emerald-800 border-emerald-200",
        box: "border-emerald-200 bg-emerald-50/60 text-emerald-900",
        icon: CheckCircle2,
      };
    case "RETRIEVAL_FAILURE":
      return {
        pill: "bg-amber-100 text-amber-800 border-amber-200",
        box: "border-amber-200 bg-amber-50/70 text-amber-900",
        icon: AlertTriangle,
      };
    case "HALLUCINATION_FAILURE":
      return {
        pill: "bg-rose-100 text-rose-800 border-rose-200",
        box: "border-rose-200 bg-rose-50/70 text-rose-900",
        icon: ShieldAlert,
      };
    default:
      return {
        pill: "bg-sky-100 text-sky-800 border-sky-200",
        box: "border-sky-200 bg-sky-50/70 text-sky-900",
        icon: Stethoscope,
      };
  }
}

function queryTypeStyle(queryType: string) {
  switch (queryType) {
    case "exact_keyword":
      return "bg-orange-50 text-orange-700 border-orange-200";
    case "single_hop":
      return "bg-indigo-50 text-indigo-700 border-indigo-200";
    default:
      return "bg-purple-50 text-purple-700 border-purple-200";
  }
}

export default function EvaluationPage() {
  const [activeTab, setActiveTab] = useState<"regression" | "run" | "dataset">(
    "regression"
  );
  const [error, setError] = useState<unknown>(null);

  // ── 탭 1: A/B 회귀 검증 상태 ──
  const [regTopK, setRegTopK] = useState(3);
  const [runningReg, setRunningReg] = useState(false);
  const [regData, setRegData] = useState<RegressionCompareData | null>(null);

  // ── 탭 2: 단일 파이프라인 평가 상태 ──
  const [pipelineMode, setPipelineMode] = useState<PipelineMode>("hybrid_rerank");
  const [threshold, setThreshold] = useState(0.7);
  const [runningSingle, setRunningSingle] = useState(false);
  const [singleData, setSingleData] = useState<RunEvaluationData | null>(null);

  // ── 탭 3: Golden QA 데이터셋 상태 ──
  const [loadingDataset, setLoadingDataset] = useState(false);
  const [dataset, setDataset] = useState<EvalQAItem[] | null>(null);

  const fetchDataset = useCallback(async () => {
    setError(null);
    setLoadingDataset(true);
    try {
      const res = await evaluationApi.getDataset();
      if (res.data) setDataset(res.data);
    } catch (err) {
      setError(err);
    } finally {
      setLoadingDataset(false);
    }
  }, []);

  useEffect(() => {
    if (activeTab === "dataset" && dataset === null && !loadingDataset) {
      fetchDataset();
    }
  }, [activeTab, dataset, loadingDataset, fetchDataset]);

  const handleRunRegression = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setRunningReg(true);
    try {
      const res = await evaluationApi.runRegression({ top_k: regTopK });
      if (res.data) setRegData(res.data);
    } catch (err) {
      setError(err);
    } finally {
      setRunningReg(false);
    }
  };

  const handleRunSingle = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setRunningSingle(true);
    try {
      const res = await evaluationApi.runEvaluation({
        pipeline_mode: pipelineMode,
        score_threshold_for_failure: threshold,
      });
      if (res.data) setSingleData(res.data);
    } catch (err) {
      setError(err);
    } finally {
      setRunningSingle(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* 상단 페이지 헤더 */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div className="space-y-1.5">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-purple-200 bg-purple-50 px-3 py-0.5 font-mono text-xs font-semibold text-purple-700">
            <BarChart3 className="h-3.5 w-3.5" />
            Domain 03 · /v1/evaluations
          </span>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
            RAGAS 정량 평가 & 회귀 검증
          </h1>
          <p className="text-sm text-slate-600">
            Golden QA 평가셋으로 4대 핵심 지표를 채점하고, 실패 원인 처방전 및 Baseline 대비 A/B 개선 폭(Δ)을 검증합니다.
          </p>
        </div>

        {/* 탭 스위처 */}
        <div className="inline-flex flex-wrap rounded-xl border border-slate-200 bg-white p-1 shadow-xs">
          {[
            { id: "regression", label: "A/B 회귀 검증", icon: GitCompare },
            { id: "run", label: "단일 평가 · 진단", icon: Stethoscope },
            { id: "dataset", label: "Golden QA 셋", icon: ClipboardList },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() =>
                  setActiveTab(tab.id as "regression" | "run" | "dataset")
                }
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition ${
                  active
                    ? "bg-purple-600 text-white shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      <ApiErrorAlert error={error} onDismiss={() => setError(null)} />

      {/* ── 탭 1: A/B 회귀 검증 ── */}
      {activeTab === "regression" && (
        <div className="space-y-6">
          <form
            onSubmit={handleRunRegression}
            className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs sm:flex-row sm:items-center"
          >
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Baseline (vector_only) vs Improved (hybrid_rerank) 비교
              </h2>
              <p className="mt-0.5 font-mono text-xs text-slate-500">
                POST /v1/evaluations/regression · 4대 지표 하락폭 -0.02 이내 시 통과
              </p>
            </div>
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs">
                <label className="font-semibold text-slate-600">top_k</label>
                <input
                  type="number"
                  min={1}
                  max={5}
                  value={regTopK}
                  onChange={(e) => setRegTopK(Number(e.target.value))}
                  className="w-12 rounded-md border border-slate-200 bg-white px-2 py-0.5 text-center font-mono font-bold text-slate-900 focus:border-purple-500 focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={runningReg}
                className="inline-flex items-center gap-2 rounded-xl bg-purple-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-purple-700 disabled:opacity-50"
              >
                {runningReg ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Play className="h-4 w-4" />
                )}
                {runningReg ? "두 파이프라인 채점 중..." : "회귀 검증 실행"}
              </button>
            </div>
          </form>

          {regData ? (
            <div className="space-y-5">
              {/* 회귀 통과/실패 배너 */}
              <div
                className={`flex flex-wrap items-center justify-between gap-4 rounded-2xl border p-5 shadow-xs ${
                  regData.regression_passed
                    ? "border-emerald-200 bg-emerald-50/80 text-emerald-900"
                    : "border-rose-200 bg-rose-50/80 text-rose-900"
                }`}
              >
                <div className="flex items-center gap-3">
                  {regData.regression_passed ? (
                    <CheckCircle2 className="h-8 w-8 text-emerald-600" />
                  ) : (
                    <XCircle className="h-8 w-8 text-rose-600" />
                  )}
                  <div>
                    <p className="text-base font-extrabold">
                      {regData.regression_passed
                        ? "REGRESSION PASSED — 개선 파이프라인 품질 검증 통과"
                        : "REGRESSION FAILED — 일부 지표가 허용 오차(-0.02)를 초과해 하락"}
                    </p>
                    <p className="text-xs opacity-80">
                      모든 지표의 improvement_delta가 -0.02 이상일 때 CI 회귀 게이트를 통과합니다.
                    </p>
                  </div>
                </div>
                <span
                  className={`rounded-full px-3.5 py-1 font-mono text-xs font-extrabold ${
                    regData.regression_passed
                      ? "bg-emerald-600 text-white"
                      : "bg-rose-600 text-white"
                  }`}
                >
                  regression_passed: {String(regData.regression_passed)}
                </span>
              </div>

              {/* 4대 지표 비교 카드 */}
              <div className="grid gap-4 md:grid-cols-2">
                {METRIC_META.map((metric) => {
                  const baseVal = regData.baseline_vector_only[metric.key];
                  const impVal = regData.improved_hybrid_rerank[metric.key];
                  const delta = regData.improvement_delta[metric.key];
                  const positive = delta >= 0;

                  return (
                    <div
                      key={metric.key}
                      className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs space-y-4"
                    >
                      <div className="flex items-start justify-between">
                        <div>
                          <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-[10px] font-bold text-slate-600">
                            {metric.group}
                          </span>
                          <h3 className="mt-1 text-sm font-bold text-slate-900">
                            {metric.label}{" "}
                            <span className="font-normal text-slate-500">
                              ({metric.kor})
                            </span>
                          </h3>
                        </div>
                        <span
                          className={`rounded-lg px-2.5 py-1 font-mono text-xs font-extrabold ${
                            positive
                              ? "bg-emerald-50 text-emerald-700"
                              : delta >= -0.02
                                ? "bg-amber-50 text-amber-700"
                                : "bg-rose-50 text-rose-700"
                          }`}
                        >
                          Δ {positive ? "+" : ""}
                          {delta.toFixed(4)}
                        </span>
                      </div>

                      <div className="space-y-2.5">
                        {/* Baseline Bar */}
                        <div className="space-y-1">
                          <div className="flex justify-between text-xs">
                            <span className="font-medium text-slate-500">
                              Baseline (vector_only)
                            </span>
                            <span className="font-mono font-semibold text-slate-700">
                              {baseVal.toFixed(4)}
                            </span>
                          </div>
                          <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                            <div
                              className="h-full rounded-full bg-slate-400 transition-all duration-500"
                              style={{ width: `${Math.min(100, Math.max(0, baseVal * 100))}%` }}
                            />
                          </div>
                        </div>

                        {/* Improved Bar */}
                        <div className="space-y-1">
                          <div className="flex justify-between text-xs">
                            <span className="font-semibold text-purple-700">
                              Improved (hybrid_rerank)
                            </span>
                            <span className="font-mono font-bold text-purple-700">
                              {impVal.toFixed(4)}
                            </span>
                          </div>
                          <div className="h-2.5 w-full overflow-hidden rounded-full bg-purple-100/70">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-purple-600 to-indigo-500 transition-all duration-500"
                              style={{ width: `${Math.min(100, Math.max(0, impVal * 100))}%` }}
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="flex min-h-[280px] flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white/70 p-8 text-center">
              <GitCompare className="h-8 w-8 text-purple-500" />
              <h3 className="mt-3 text-sm font-bold text-slate-900">
                회귀 검증을 실행해 개선 효과를 수치로 확인하세요
              </h3>
              <p className="mt-1 max-w-md text-xs text-slate-500">
                사전에 상품 카탈로그(product_catalog)가 동기화된 상태에서 실행하면,
                vector_only와 hybrid_rerank의 RAGAS 4대 지표 차이를 나란히 비교합니다.
              </p>
            </div>
          )}
        </div>
      )}

      {/* ── 탭 2: 단일 파이프라인 평가 & 실패 원인 진단 ── */}
      {activeTab === "run" && (
        <div className="space-y-6">
          <form
            onSubmit={handleRunSingle}
            className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs space-y-5"
          >
            <div className="grid gap-5 md:grid-cols-12 md:items-end">
              <div className="space-y-2 md:col-span-5">
                <label className="text-xs font-semibold text-slate-700">
                  평가 대상 파이프라인 (pipeline_mode)
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    {
                      mode: "vector_only" as PipelineMode,
                      title: "vector_only",
                      sub: "Baseline 순수 벡터",
                    },
                    {
                      mode: "hybrid_rerank" as PipelineMode,
                      title: "hybrid_rerank",
                      sub: "Improved 하이브리드",
                    },
                  ].map((opt) => (
                    <button
                      key={opt.mode}
                      type="button"
                      onClick={() => setPipelineMode(opt.mode)}
                      className={`rounded-xl border p-3 text-left transition ${
                        pipelineMode === opt.mode
                          ? "border-purple-600 bg-purple-50/80 ring-1 ring-purple-600"
                          : "border-slate-200 bg-white hover:bg-slate-50"
                      }`}
                    >
                      <p className="font-mono text-xs font-bold text-slate-900">
                        {opt.title}
                      </p>
                      <p className="text-[11px] text-slate-500">{opt.sub}</p>
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5 md:col-span-4">
                <div className="flex justify-between text-xs">
                  <label className="font-semibold text-slate-700">
                    실패 판정 임계치 (score_threshold_for_failure)
                  </label>
                  <span className="font-mono font-bold text-purple-700">
                    {threshold.toFixed(2)}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={threshold}
                  onChange={(e) => setThreshold(Number(e.target.value))}
                  className="w-full accent-purple-600"
                />
                <p className="text-[11px] text-slate-400">
                  이 점수 미만인 지표가 있으면 우선순위에 따라 원인과 처방전을 자동 진단합니다.
                </p>
              </div>

              <div className="md:col-span-3">
                <button
                  type="submit"
                  disabled={runningSingle}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-purple-600 px-4 py-3 text-sm font-semibold text-white shadow-xs transition hover:bg-purple-700 disabled:opacity-50"
                >
                  {runningSingle ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Stethoscope className="h-4 w-4" />
                  )}
                  {runningSingle ? "평가 · 진단 중..." : "RAGAS 평가 실행"}
                </button>
              </div>
            </div>
          </form>

          {singleData && (
            <div className="space-y-6">
              {/* 평균 지표 4카드 */}
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {METRIC_META.map((metric) => {
                  const val = singleData.average_metrics[metric.key];
                  const pass = val >= threshold;
                  return (
                    <div
                      key={metric.key}
                      className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs"
                    >
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-semibold text-slate-500">
                          {metric.kor}
                        </span>
                        <span className="font-mono text-slate-400">{metric.group}</span>
                      </div>
                      <p
                        className={`mt-2 font-mono text-2xl font-extrabold ${
                          pass ? "text-purple-700" : "text-rose-600"
                        }`}
                      >
                        {val.toFixed(4)}
                      </p>
                      <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                        <div
                          className={`h-full rounded-full ${
                            pass ? "bg-purple-600" : "bg-rose-500"
                          }`}
                          style={{ width: `${Math.min(100, Math.max(0, val * 100))}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* 문항별 오답노트 진단 카드 */}
              <div className="space-y-4">
                <h3 className="text-sm font-bold text-slate-900">
                  문항별 진단 리포트 & 엔지니어링 처방전 ({singleData.sample_details.length}건)
                </h3>
                {singleData.sample_details.map((sample) => {
                  const style = failureBadgeStyle(sample.failure_type);
                  const StatusIcon = style.icon;
                  return (
                    <div
                      key={sample.question_id}
                      className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs space-y-4"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xs font-extrabold text-slate-900">
                              {sample.question_id}
                            </span>
                            <span
                              className={`rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold ${queryTypeStyle(
                                sample.query_type
                              )}`}
                            >
                              {sample.query_type}
                            </span>
                          </div>
                          <h4 className="text-sm font-bold text-slate-900">
                            {sample.question}
                          </h4>
                        </div>

                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-mono text-xs font-bold ${style.pill}`}
                        >
                          <StatusIcon className="h-3.5 w-3.5" />
                          {sample.failure_type}
                        </span>
                      </div>

                      {/* 문항 4대 점수 미니 칩 */}
                      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                        {METRIC_META.map((m) => {
                          const score = sample[m.key];
                          return (
                            <div
                              key={m.key}
                              className="rounded-xl border border-slate-100 bg-slate-50 px-3 py-2 text-xs"
                            >
                              <p className="text-[11px] text-slate-500">{m.kor}</p>
                              <p
                                className={`font-mono text-sm font-bold ${
                                  score >= threshold
                                    ? "text-slate-900"
                                    : "text-rose-600"
                                }`}
                              >
                                {score.toFixed(4)}
                              </p>
                            </div>
                          );
                        })}
                      </div>

                      {/* 처방전 */}
                      <div className={`rounded-xl border p-3.5 text-xs leading-relaxed ${style.box}`}>
                        <span className="font-bold">엔지니어링 처방전: </span>
                        {sample.prescription}
                      </div>

                      {/* 생성된 답변 */}
                      <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 text-xs leading-relaxed text-slate-700 whitespace-pre-wrap">
                        <span className="mb-1 block font-bold text-slate-900">
                          파이프라인 생성 답변
                        </span>
                        {sample.answer}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── 탭 3: Golden QA 평가 데이터셋 ── */}
      {activeTab === "dataset" && (
        <div className="space-y-4">
          <div className="flex items-center justify-between rounded-2xl border border-slate-200/80 bg-white px-5 py-4 shadow-xs">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Golden QA 평가 데이터셋
              </h2>
              <p className="font-mono text-xs text-slate-500">
                GET /v1/evaluations/dataset · data/eval_golden_dataset.json
              </p>
            </div>
            <button
              type="button"
              onClick={fetchDataset}
              disabled={loadingDataset}
              className="inline-flex items-center gap-1.5 rounded-xl border border-purple-200 bg-purple-50 px-3.5 py-2 text-xs font-semibold text-purple-700 transition hover:bg-purple-100 disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${loadingDataset ? "animate-spin" : ""}`}
              />
              새로고침
            </button>
          </div>

          {loadingDataset && !dataset ? (
            <div className="flex items-center justify-center gap-2 py-16 text-sm text-purple-600">
              <Loader2 className="h-5 w-5 animate-spin" />
              Golden QA 평가셋 불러오는 중...
            </div>
          ) : (
            <div className="space-y-4">
              {dataset?.map((item) => (
                <div
                  key={item.question_id}
                  className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-lg bg-purple-600 px-2.5 py-0.5 font-mono text-xs font-bold text-white">
                        {item.question_id}
                      </span>
                      <span
                        className={`rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-semibold ${queryTypeStyle(
                          item.query_type
                        )}`}
                      >
                        {item.query_type}
                      </span>
                      {item.category && (
                        <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
                          {item.category}
                        </span>
                      )}
                    </div>
                    {item.max_budget && (
                      <span className="font-mono text-xs font-semibold text-slate-600">
                        예산 상한: {item.max_budget.toLocaleString("ko-KR")}원
                      </span>
                    )}
                  </div>

                  <p className="text-sm font-bold text-slate-900">{item.question}</p>

                  <div className="rounded-xl border border-purple-100 bg-purple-50/40 p-3.5 text-xs leading-relaxed text-slate-700">
                    <span className="font-bold text-purple-800">모범 정답 (Ground Truth): </span>
                    {item.ground_truth}
                  </div>

                  {item.activity_keywords.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5 text-xs">
                      <span className="text-[11px] font-semibold text-slate-500">
                        활동 키워드:
                      </span>
                      {item.activity_keywords.map((kw) => (
                        <span
                          key={kw}
                          className="rounded-full bg-slate-100 px-2.5 py-0.5 font-mono text-[11px] text-slate-700"
                        >
                          {kw}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
