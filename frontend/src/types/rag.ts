/**
 * FastAPI 백엔드 스키마(shared/core/schemas.py, chatbot, recommend, evaluation)와
 * 1:1로 대응하는 TypeScript 타입 정의
 */

// ── 공통 표준 응답 (APIResponse[T]) ───────────────────────
export interface APIResponse<T> {
  success: boolean;
  code: string | null;
  message: string | null;
  errors: Record<string, string[]> | string[] | unknown | null;
  data: T | null;
  responded_at: string;
}

// ── 1. 사내 규정 챗봇 (/v1/chatbot) ───────────────────────
export interface ChunkPreviewRequest {
  file_path: string;
  small_chunk_size: number;
  large_chunk_size: number;
  chunk_overlap: number;
}

export interface ChunkStrategyResult {
  chunk_size: number;
  count: number;
  sample: string;
}

export interface ChunkPreviewData {
  small_strategy: ChunkStrategyResult;
  large_strategy: ChunkStrategyResult;
}

export interface IndexDocumentRequest {
  file_path: string;
  doc_id: string;
  department: string;
  chunk_size: number;
  chunk_overlap: number;
}

export interface IndexDocumentData {
  doc_id: string;
  department: string;
  total_chunks: number;
  inserted_chunks: number;
  skipped_chunks: number;
}

export interface ChatbotAskRequest {
  question: string;
  department: string | null;
  top_k: number;
  score_threshold: number;
}

export interface CitationItem {
  ref_number: number;
  doc_id: string;
  department: string;
  page: number;
}

export interface ChatbotAskData {
  question: string;
  answer: string;
  citations: CitationItem[];
  retrieved_count: number;
}

// ── 2. 하이브리드 상품 추천 (/v1/recommend) ────────────────
export interface CatalogSyncRequest {
  file_path: string;
  batch_size: number;
}

export interface CatalogSyncData {
  file_path: string;
  total_in_json: number;
  newly_inserted_count: number;
  skipped_existing_count: number;
}

export interface HybridSearchRequest {
  query: string;
  category: string | null;
  bm25_weight: number;
  vector_weight: number;
  rrf_k: number;
  top_k: number;
}

export interface HybridSearchItem {
  product_id: string;
  model_code: string;
  title: string;
  price: number;
  bm25_rank: number | null;
  vector_rank: number | null;
  rrf_score: number;
}

export interface HybridSearchData {
  query: string;
  results: HybridSearchItem[];
}

export interface UserActivityLog {
  recent_searches: string[];
  clicked_products: string[];
  preferred_category: string | null;
  max_budget: number | null;
}

export interface PersonalizedRecommendRequest {
  user_request: string;
  activity_log: UserActivityLog;
  top_k: number;
}

export interface RewrittenQueries {
  keyword_query: string;
  semantic_query: string;
  intent_summary: string;
}

export interface RecommendedProduct {
  product_id: string;
  model_code: string;
  title: string;
  brand: string;
  category: string;
  price: number;
  relevance_score: number;
  rrf_score: number;
  compressed_spec: string;
  recommend_reason: string;
}

export interface PersonalizedRecommendData {
  rewritten_queries: RewrittenQueries;
  recommendations: RecommendedProduct[];
}

// ── 3. RAGAS 평가 · 회귀 검증 (/v1/evaluations) ────────────
export type QueryType = "exact_keyword" | "single_hop" | "multi_hop";
export type PipelineMode = "vector_only" | "hybrid_rerank";

export interface EvalQAItem {
  question_id: string;
  query_type: QueryType;
  question: string;
  ground_truth: string;
  category: string | null;
  max_budget: number | null;
  activity_keywords: string[];
}

export interface RunEvaluationRequest {
  pipeline_mode: PipelineMode;
  score_threshold_for_failure: number;
}

export interface MetricSummary {
  context_precision: number;
  context_recall: number;
  faithfulness: number;
  answer_relevancy: number;
}

export interface SampleEvaluationResult {
  question_id: string;
  query_type: string;
  question: string;
  answer: string;
  context_precision: number;
  context_recall: number;
  faithfulness: number;
  answer_relevancy: number;
  failure_type: "PASS" | "RETRIEVAL_FAILURE" | "HALLUCINATION_FAILURE" | "IRRELEVANT_ANSWER" | string;
  prescription: string;
}

export interface RunEvaluationData {
  pipeline_mode: PipelineMode;
  average_metrics: MetricSummary;
  sample_details: SampleEvaluationResult[];
}

export interface RegressionCompareRequest {
  top_k: number;
}

export interface RegressionCompareData {
  baseline_vector_only: MetricSummary;
  improved_hybrid_rerank: MetricSummary;
  improvement_delta: MetricSummary;
  regression_passed: boolean;
}
