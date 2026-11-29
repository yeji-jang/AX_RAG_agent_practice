"use client";

import { useState } from "react";
import {
  CheckCircle2,
  Cpu,
  Database,
  GitBranch,
  Loader2,
  Plus,
  Search,
  ShoppingBag,
  SlidersHorizontal,
  Sparkles,
  Tag,
  X,
} from "lucide-react";
import { ApiErrorAlert } from "@/components/ApiErrorAlert";
import { recommendApi } from "@/lib/api";
import type {
  CatalogSyncData,
  HybridSearchData,
  PersonalizedRecommendData,
} from "@/types/rag";

const CATEGORIES = [
  "",
  "노트북",
  "모니터",
  "키보드",
  "마우스",
  "오디오",
  "태블릿",
  "외장SSD",
  "도킹스테이션",
];

function formatPrice(price: number) {
  return `${price.toLocaleString("ko-KR")}원`;
}

export default function RecommendPage() {
  const [activeTab, setActiveTab] = useState<"personalized" | "hybrid" | "sync">(
    "personalized"
  );
  const [error, setError] = useState<unknown>(null);

  // ── 탭 1: 초개인화 추천 상태 ──
  const [userRequest, setUserRequest] = useState(
    "외부 미팅과 출장이 잦은데 백팩에 넣고 다니면서 도커 컨테이너 여러 개랑 로컬 LLM 돌릴 노트북 추천해줘"
  );
  const [recentSearches, setRecentSearches] = useState<string[]>([
    "16ZD90SP-KR0193",
    "RTX4070 가벼운 노트북",
    "64GB 램 랩탑",
  ]);
  const [newSearchTag, setNewSearchTag] = useState("");
  const [clickedProducts, setClickedProducts] = useState<string[]>([
    "LG전자 그램 프로 16 [16ZD90SP-KR0193]",
    "ASUS ROG 제피러스 G16 [GU605MV-KR0057]",
  ]);
  const [newClickedTag, setNewClickedTag] = useState("");
  const [preferredCategory, setPreferredCategory] = useState("노트북");
  const [maxBudget, setMaxBudget] = useState<number>(1800000);
  const [personalizedTopK, setPersonalizedTopK] = useState(3);
  const [recommending, setRecommending] = useState(false);
  const [personalizedData, setPersonalizedData] =
    useState<PersonalizedRecommendData | null>(null);

  // ── 탭 2: 하이브리드 RRF 실험 상태 ──
  const [hybridQuery, setHybridQuery] = useState(
    "16ZD90SP-KR0193 코어 울트라7 64GB 노트북"
  );
  const [hybridCategory, setHybridCategory] = useState("노트북");
  const [bm25Weight, setBm25Weight] = useState(0.6);
  const [vectorWeight, setVectorWeight] = useState(0.4);
  const [rrfK, setRrfK] = useState(60);
  const [hybridTopK, setHybridTopK] = useState(5);
  const [searching, setSearching] = useState(false);
  const [hybridData, setHybridData] = useState<HybridSearchData | null>(null);

  // ── 탭 3: 카탈로그 동기화 상태 ──
  const [syncFilePath, setSyncFilePath] = useState("data/korean_products.json");
  const [batchSize, setBatchSize] = useState(100);
  const [syncing, setSyncing] = useState(false);
  const [syncResult, setSyncResult] = useState<CatalogSyncData | null>(null);

  const addSearchTag = () => {
    const val = newSearchTag.trim();
    if (!val || recentSearches.includes(val)) return;
    setRecentSearches((prev) => [...prev, val]);
    setNewSearchTag("");
  };

  const addClickedTag = () => {
    const val = newClickedTag.trim();
    if (!val || clickedProducts.includes(val)) return;
    setClickedProducts((prev) => [...prev, val]);
    setNewClickedTag("");
  };

  const handlePersonalized = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setRecommending(true);
    try {
      const res = await recommendApi.personalized({
        user_request: userRequest,
        activity_log: {
          recent_searches: recentSearches,
          clicked_products: clickedProducts,
          preferred_category: preferredCategory || null,
          max_budget: maxBudget > 0 ? maxBudget : null,
        },
        top_k: personalizedTopK,
      });
      if (res.data) setPersonalizedData(res.data);
    } catch (err) {
      setError(err);
    } finally {
      setRecommending(false);
    }
  };

  const handleHybridSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSearching(true);
    try {
      const res = await recommendApi.hybridSearch({
        query: hybridQuery,
        category: hybridCategory || null,
        bm25_weight: bm25Weight,
        vector_weight: vectorWeight,
        rrf_k: rrfK,
        top_k: hybridTopK,
      });
      if (res.data) setHybridData(res.data);
    } catch (err) {
      setError(err);
    } finally {
      setSearching(false);
    }
  };

  const handleSyncCatalog = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSyncing(true);
    try {
      const res = await recommendApi.syncCatalog({
        file_path: syncFilePath,
        batch_size: batchSize,
      });
      if (res.data) setSyncResult(res.data);
    } catch (err) {
      setError(err);
    } finally {
      setSyncing(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* 상단 페이지 헤더 */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div className="space-y-1.5">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-orange-200 bg-orange-50 px-3 py-0.5 font-mono text-xs font-semibold text-orange-700">
            <ShoppingBag className="h-3.5 w-3.5" />
            Domain 02 · /v1/recommend
          </span>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
            하이브리드 상품 추천 스튜디오
          </h1>
          <p className="text-sm text-slate-600">
            모델코드 BM25 + PGVector RRF 순위 통합과 고객 활동 로그 기반 Query 이원화 · LLM 리랭킹을 시연합니다.
          </p>
        </div>

        {/* 탭 스위처 */}
        <div className="inline-flex flex-wrap rounded-xl border border-slate-200 bg-white p-1 shadow-xs">
          {[
            { id: "personalized", label: "초개인화 추천", icon: Sparkles },
            { id: "hybrid", label: "RRF 가중치 실험", icon: SlidersHorizontal },
            { id: "sync", label: "카탈로그 동기화", icon: Database },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() =>
                  setActiveTab(tab.id as "personalized" | "hybrid" | "sync")
                }
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition ${
                  active
                    ? "bg-orange-600 text-white shadow-xs"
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

      {/* ── 탭 1: 초개인화 추천 ── */}
      {activeTab === "personalized" && (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* 입력 폼 */}
          <form
            onSubmit={handlePersonalized}
            className="space-y-4 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs lg:col-span-5"
          >
            <div>
              <h2 className="text-sm font-bold text-slate-900">고객 요청 & 활동 로그</h2>
              <p className="font-mono text-[11px] text-slate-500">
                POST /v1/recommend/personalized
              </p>
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-700">
                현재 자연어 요청 (user_request)
              </label>
              <textarea
                rows={3}
                value={userRequest}
                onChange={(e) => setUserRequest(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-200 p-3 text-xs leading-relaxed focus:border-orange-500 focus:ring-2 focus:ring-orange-100 focus:outline-none"
              />
            </div>

            {/* 최근 검색어 */}
            <div className="space-y-2">
              <label className="text-xs font-semibold text-slate-700">
                최근 검색 키워드 (recent_searches)
              </label>
              <div className="flex flex-wrap gap-1.5">
                {recentSearches.map((tag) => (
                  <span
                    key={tag}
                    className="inline-flex items-center gap-1 rounded-full border border-orange-200 bg-orange-50 px-2.5 py-0.5 text-xs font-medium text-orange-800"
                  >
                    {tag}
                    <button
                      type="button"
                      onClick={() =>
                        setRecentSearches((prev) => prev.filter((t) => t !== tag))
                      }
                      className="text-orange-500 hover:text-orange-800"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={newSearchTag}
                  onChange={(e) => setNewSearchTag(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      addSearchTag();
                    }
                  }}
                  placeholder="검색어 추가..."
                  className="flex-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs focus:border-orange-500 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={addSearchTag}
                  className="inline-flex items-center rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {/* 최근 클릭 상품 */}
            <div className="space-y-2">
              <label className="text-xs font-semibold text-slate-700">
                최근 클릭 상품 (clicked_products)
              </label>
              <div className="space-y-1.5">
                {clickedProducts.map((prod) => (
                  <div
                    key={prod}
                    className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-700"
                  >
                    <span className="truncate">{prod}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setClickedProducts((prev) => prev.filter((p) => p !== prod))
                      }
                      className="shrink-0 text-slate-400 hover:text-slate-700"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={newClickedTag}
                  onChange={(e) => setNewClickedTag(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      addClickedTag();
                    }
                  }}
                  placeholder="클릭 상품명 추가..."
                  className="flex-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs focus:border-orange-500 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={addClickedTag}
                  className="inline-flex items-center rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {/* 카테고리 / 예산 / Top-K */}
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className="text-xs font-semibold text-slate-700">카테고리</label>
                <select
                  value={preferredCategory}
                  onChange={(e) => setPreferredCategory(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs focus:border-orange-500 focus:outline-none"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c || "all"} value={c}>
                      {c || "전체"}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-700">최대 예산(원)</label>
                <input
                  type="number"
                  step={100000}
                  value={maxBudget}
                  onChange={(e) => setMaxBudget(Number(e.target.value))}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-2.5 py-2 font-mono text-xs focus:border-orange-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-700">추천 수 (top_k)</label>
                <input
                  type="number"
                  min={1}
                  max={5}
                  value={personalizedTopK}
                  onChange={(e) => setPersonalizedTopK(Number(e.target.value))}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-2.5 py-2 font-mono text-xs focus:border-orange-500 focus:outline-none"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={recommending}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-orange-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-orange-700 disabled:opacity-50"
            >
              {recommending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Sparkles className="h-4 w-4" />
              )}
              {recommending
                ? "질의 이원화 → RRF → 리랭킹 실행 중..."
                : "초개인화 추천 실행"}
            </button>
          </form>

          {/* 결과 영역 */}
          <div className="space-y-5 lg:col-span-7">
            {!personalizedData ? (
              <div className="flex h-full min-h-[420px] flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white/70 p-8 text-center">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-orange-50 text-orange-600">
                  <ShoppingBag className="h-6 w-6" />
                </div>
                <h3 className="mt-3 text-sm font-bold text-slate-900">
                  3단 하이브리드 추천 파이프라인을 실행해 보세요
                </h3>
                <p className="mt-1 max-w-md text-xs leading-relaxed text-slate-500">
                  AI가 고객 요청과 활동 로그를 BM25용 키워드와 PGVector용 서술형 질의로 이원화한 뒤,
                  하이브리드 RRF 후보를 LLM 리랭커로 정밀 재정렬해 보여줍니다.
                </p>
              </div>
            ) : (
              <>
                {/* 1. AI 질의 이원화 결과 카드 */}
                <div className="rounded-2xl border border-orange-200/80 bg-gradient-to-br from-orange-50/70 to-white p-5 shadow-xs space-y-3">
                  <div className="flex items-center gap-2">
                    <GitBranch className="h-4 w-4 text-orange-600" />
                    <h3 className="text-sm font-bold text-slate-900">
                      Step 1 · AI 질의 이원화 (Query Rewrite)
                    </h3>
                  </div>
                  <p className="rounded-xl bg-white/90 px-3.5 py-2.5 text-xs font-medium text-slate-700 border border-orange-100">
                    <span className="mr-1.5 font-bold text-orange-700">구매 의도 요약:</span>
                    {personalizedData.rewritten_queries.intent_summary}
                  </p>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="rounded-xl border border-slate-200 bg-white p-3">
                      <span className="inline-block rounded bg-orange-100 px-2 py-0.5 font-mono text-[10px] font-bold text-orange-800">
                        BM25 keyword_query
                      </span>
                      <p className="mt-1.5 font-mono text-xs text-slate-800">
                        {personalizedData.rewritten_queries.keyword_query}
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white p-3">
                      <span className="inline-block rounded bg-indigo-100 px-2 py-0.5 font-mono text-[10px] font-bold text-indigo-800">
                        Vector semantic_query
                      </span>
                      <p className="mt-1.5 text-xs leading-relaxed text-slate-700">
                        {personalizedData.rewritten_queries.semantic_query}
                      </p>
                    </div>
                  </div>
                </div>

                {/* 2. 최종 추천 상품 리스트 */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-slate-900">
                      Step 2 &amp; 3 · 리랭킹 최종 추천 상품 (
                      {personalizedData.recommendations.length}건)
                    </h3>
                  </div>

                  {personalizedData.recommendations.length === 0 ? (
                    <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-xs text-slate-500">
                      조건에 맞는 추천 상품이 없습니다. 먼저 카탈로그 동기화 탭에서 상품을 적재하거나 예산을 조정해 보세요.
                    </div>
                  ) : (
                    personalizedData.recommendations.map((item, idx) => (
                      <div
                        key={item.product_id}
                        className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs space-y-3 transition hover:border-orange-300"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="flex items-start gap-3">
                            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-orange-600 font-mono text-sm font-extrabold text-white shadow-xs">
                              #{idx + 1}
                            </span>
                            <div>
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                                  {item.brand}
                                </span>
                                <span className="rounded bg-orange-50 px-2 py-0.5 text-[11px] font-semibold text-orange-700">
                                  {item.category}
                                </span>
                                <span className="font-mono text-[11px] text-slate-500">
                                  {item.model_code}
                                </span>
                              </div>
                              <h4 className="mt-1 text-base font-bold text-slate-900">
                                {item.title}
                              </h4>
                            </div>
                          </div>

                          <div className="text-right">
                            <p className="text-lg font-extrabold text-slate-900">
                              {formatPrice(item.price)}
                            </p>
                            <div className="mt-0.5 flex items-center justify-end gap-1.5 font-mono text-[11px]">
                              <span className="rounded bg-emerald-50 px-1.5 py-0.5 font-bold text-emerald-700">
                                적합도 {(item.relevance_score * 100).toFixed(0)}%
                              </span>
                              <span className="rounded bg-slate-100 px-1.5 py-0.5 text-slate-600">
                                RRF {item.rrf_score.toFixed(4)}
                              </span>
                            </div>
                          </div>
                        </div>

                        {/* 1줄 압축 스펙 */}
                        <div className="flex items-start gap-2 rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs text-slate-700">
                          <Cpu className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
                          <span>
                            <strong className="text-slate-900">핵심 스펙: </strong>
                            {item.compressed_spec}
                          </span>
                        </div>

                        {/* 맞춤형 추천 사유 */}
                        <div className="rounded-xl border border-orange-100 bg-orange-50/50 px-3.5 py-2.5 text-xs leading-relaxed text-slate-700">
                          <span className="font-bold text-orange-800">추천 사유: </span>
                          {item.recommend_reason}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* ── 탭 2: 하이브리드 RRF 가중치 실험 ── */}
      {activeTab === "hybrid" && (
        <div className="space-y-6">
          <form
            onSubmit={handleHybridSearch}
            className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs space-y-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  BM25 + PGVector 가중치 RRF 비교 실험
                </h2>
                <p className="font-mono text-xs text-slate-500">
                  POST /v1/recommend/search/hybrid
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {[
                  { label: "모델코드 중심 (0.7 / 0.3)", b: 0.7, v: 0.3 },
                  { label: "균형 (0.5 / 0.5)", b: 0.5, v: 0.5 },
                  { label: "의미 중심 (0.3 / 0.7)", b: 0.3, v: 0.7 },
                ].map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => {
                      setBm25Weight(preset.b);
                      setVectorWeight(preset.v);
                    }}
                    className="rounded-lg border border-orange-200 bg-orange-50/60 px-2.5 py-1 text-xs font-semibold text-orange-700 hover:bg-orange-100"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid gap-4 md:grid-cols-12">
              <div className="md:col-span-7">
                <label className="text-xs font-semibold text-slate-700">검색 질의 (query)</label>
                <input
                  type="text"
                  value={hybridQuery}
                  onChange={(e) => setHybridQuery(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-orange-500 focus:outline-none"
                />
              </div>
              <div className="md:col-span-3">
                <label className="text-xs font-semibold text-slate-700">카테고리 필터</label>
                <select
                  value={hybridCategory}
                  onChange={(e) => setHybridCategory(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm focus:border-orange-500 focus:outline-none"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c || "all"} value={c}>
                      {c || "전체"}
                    </option>
                  ))}
                </select>
              </div>
              <div className="md:col-span-2">
                <label className="text-xs font-semibold text-slate-700">결과 수 (top_k)</label>
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={hybridTopK}
                  onChange={(e) => setHybridTopK(Number(e.target.value))}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 font-mono text-sm focus:border-orange-500 focus:outline-none"
                />
              </div>
            </div>

            <div className="grid gap-5 md:grid-cols-3">
              <div className="space-y-1.5">
                <div className="flex justify-between text-xs">
                  <span className="font-semibold text-slate-700">BM25 가중치</span>
                  <span className="font-mono font-bold text-orange-700">
                    {bm25Weight.toFixed(1)}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.1}
                  value={bm25Weight}
                  onChange={(e) => setBm25Weight(Number(e.target.value))}
                  className="w-full accent-orange-600"
                />
              </div>
              <div className="space-y-1.5">
                <div className="flex justify-between text-xs">
                  <span className="font-semibold text-slate-700">Vector 가중치</span>
                  <span className="font-mono font-bold text-indigo-700">
                    {vectorWeight.toFixed(1)}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.1}
                  value={vectorWeight}
                  onChange={(e) => setVectorWeight(Number(e.target.value))}
                  className="w-full accent-indigo-600"
                />
              </div>
              <div className="space-y-1.5">
                <div className="flex justify-between text-xs">
                  <span className="font-semibold text-slate-700">RRF 완충 상수 (rrf_k)</span>
                  <span className="font-mono font-bold text-slate-700">{rrfK}</span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={100}
                  step={1}
                  value={rrfK}
                  onChange={(e) => setRrfK(Number(e.target.value))}
                  className="w-full accent-slate-700"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={searching}
              className="inline-flex items-center gap-2 rounded-xl bg-orange-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-orange-700 disabled:opacity-50"
            >
              {searching ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Search className="h-4 w-4" />
              )}
              하이브리드 RRF 검색 실행
            </button>
          </form>

          {hybridData && (
            <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs">
              <div className="border-b border-slate-100 px-5 py-3.5">
                <h3 className="text-sm font-bold text-slate-900">
                  RRF 결합 순위 결과 ({hybridData.results.length}건)
                </h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-[11px] font-semibold text-slate-500 uppercase">
                    <tr>
                      <th className="px-4 py-3">순위</th>
                      <th className="px-4 py-3">모델코드</th>
                      <th className="px-4 py-3">상품명</th>
                      <th className="px-4 py-3 text-right">가격</th>
                      <th className="px-4 py-3 text-center">BM25 순위</th>
                      <th className="px-4 py-3 text-center">Vector 순위</th>
                      <th className="px-4 py-3 text-right">RRF 점수</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {hybridData.results.map((row, idx) => (
                      <tr key={row.product_id} className="hover:bg-orange-50/30">
                        <td className="px-4 py-3 font-mono font-bold text-orange-700">
                          #{idx + 1}
                        </td>
                        <td className="px-4 py-3 font-mono font-semibold text-slate-800">
                          {row.model_code}
                        </td>
                        <td className="px-4 py-3 font-medium text-slate-900">
                          {row.title}
                        </td>
                        <td className="px-4 py-3 text-right font-mono font-semibold text-slate-700">
                          {formatPrice(row.price)}
                        </td>
                        <td className="px-4 py-3 text-center">
                          {row.bm25_rank ? (
                            <span className="rounded-full bg-orange-100 px-2 py-0.5 font-mono font-bold text-orange-800">
                              #{row.bm25_rank}
                            </span>
                          ) : (
                            <span className="text-slate-300">—</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-center">
                          {row.vector_rank ? (
                            <span className="rounded-full bg-indigo-100 px-2 py-0.5 font-mono font-bold text-indigo-800">
                              #{row.vector_rank}
                            </span>
                          ) : (
                            <span className="text-slate-300">—</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right font-mono font-bold text-slate-900">
                          {row.rrf_score.toFixed(6)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── 탭 3: 카탈로그 배치 동기화 ── */}
      {activeTab === "sync" && (
        <div className="mx-auto max-w-2xl rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs space-y-5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-orange-50 text-orange-600">
              <Database className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                한국어 상품 카탈로그(1,000건) 배치 증분 적재
              </h2>
              <p className="font-mono text-xs text-slate-500">
                POST /v1/recommend/catalog/sync
              </p>
            </div>
          </div>

          <form onSubmit={handleSyncCatalog} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label className="text-xs font-semibold text-slate-700">
                  JSON 데이터셋 경로
                </label>
                <input
                  type="text"
                  value={syncFilePath}
                  onChange={(e) => setSyncFilePath(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 font-mono text-xs focus:border-orange-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-700">
                  배치 크기 (batch_size)
                </label>
                <input
                  type="number"
                  min={10}
                  max={500}
                  value={batchSize}
                  onChange={(e) => setBatchSize(Number(e.target.value))}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 font-mono text-xs focus:border-orange-500 focus:outline-none"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={syncing}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-orange-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-orange-700 disabled:opacity-50"
            >
              {syncing ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Tag className="h-4 w-4" />
              )}
              {syncing
                ? "100건 배치 단위로 임베딩 적재 중... (최초 실행 시 수십 초 소요)"
                : "카탈로그 동기화 실행"}
            </button>
          </form>

          {syncResult && (
            <div className="space-y-3 border-t border-slate-100 pt-5">
              <div className="flex items-center gap-2 text-sm font-bold text-emerald-700">
                <CheckCircle2 className="h-4 w-4" />
                카탈로그 동기화 완료 ({syncResult.file_path})
              </div>
              <div className="grid grid-cols-3 gap-3 text-center">
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <p className="text-xs text-slate-500">JSON 전체 상품</p>
                  <p className="mt-1 font-mono text-2xl font-extrabold text-slate-900">
                    {syncResult.total_in_json.toLocaleString()}
                  </p>
                </div>
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
                  <p className="text-xs text-emerald-700">신규 적재</p>
                  <p className="mt-1 font-mono text-2xl font-extrabold text-emerald-700">
                    {syncResult.newly_inserted_count.toLocaleString()}
                  </p>
                </div>
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
                  <p className="text-xs text-amber-700">기존 중복 스킵</p>
                  <p className="mt-1 font-mono text-2xl font-extrabold text-amber-700">
                    {syncResult.skipped_existing_count.toLocaleString()}
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
