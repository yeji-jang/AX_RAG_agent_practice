/**
 * FastAPI 백엔드 호출용 공통 API 클라이언트
 * Next.js rewrites(/api/backend/* → http://127.0.0.1:8000/*)를 기본 경유하여 CORS 문제 없이 통신
 */

import type {
  APIResponse,
  CatalogSyncData,
  CatalogSyncRequest,
  ChatbotAskData,
  ChatbotAskRequest,
  ChunkPreviewData,
  ChunkPreviewRequest,
  EvalQAItem,
  HybridSearchData,
  HybridSearchRequest,
  IndexDocumentData,
  IndexDocumentRequest,
  PersonalizedRecommendData,
  PersonalizedRecommendRequest,
  RegressionCompareData,
  RegressionCompareRequest,
  RunEvaluationData,
  RunEvaluationRequest,
} from "@/types/rag";

const API_BASE = process.env.NEXT_PUBLIC_API_BASE || "/api/backend";

export class ApiClientError extends Error {
  status: number;
  code: string;
  errors: unknown;

  constructor(message: string, status: number, code: string, errors?: unknown) {
    super(message);
    this.name = "ApiClientError";
    this.status = status;
    this.code = code;
    this.errors = errors ?? null;
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<APIResponse<T>> {
  let response: Response;

  try {
    response = await fetch(`${API_BASE}${path}`, {
      ...init,
      headers: {
        "Content-Type": "application/json",
        ...(init?.headers ?? {}),
      },
    });
  } catch {
    throw new ApiClientError(
      "백엔드 서버(127.0.0.1:8000)에 연결할 수 없습니다. FastAPI 서버가 실행 중인지 확인해 주세요.",
      0,
      "NETWORK_ERROR"
    );
  }

  let payload: APIResponse<T>;
  try {
    payload = (await response.json()) as APIResponse<T>;
  } catch {
    throw new ApiClientError(
      `서버 응답을 해석할 수 없습니다 (HTTP ${response.status}).`,
      response.status,
      "INVALID_JSON"
    );
  }

  if (!response.ok || !payload.success) {
    throw new ApiClientError(
      payload.message || `요청 처리에 실패했습니다 (HTTP ${response.status}).`,
      response.status,
      payload.code || "API_ERROR",
      payload.errors
    );
  }

  return payload;
}

// ── 헬스 체크 (FastAPI OpenAPI 스키마 도달 여부 확인) ──────
export async function checkBackendHealth(): Promise<boolean> {
  try {
    const res = await fetch(`${API_BASE}/openapi.json`, { cache: "no-store" });
    return res.ok;
  } catch {
    return false;
  }
}

// ── 1. 사내 규정 챗봇 API ─────────────────────────────────
export const chatbotApi = {
  previewChunks: (body: ChunkPreviewRequest) =>
    request<ChunkPreviewData>("/v1/chatbot/chunks/preview", {
      method: "POST",
      body: JSON.stringify(body),
    }),

  indexDocument: (body: IndexDocumentRequest) =>
    request<IndexDocumentData>("/v1/chatbot/documents/index", {
      method: "POST",
      body: JSON.stringify(body),
    }),

  ask: (body: ChatbotAskRequest) =>
    request<ChatbotAskData>("/v1/chatbot/ask", {
      method: "POST",
      body: JSON.stringify(body),
    }),
};

// ── 2. 하이브리드 상품 추천 API ───────────────────────────
export const recommendApi = {
  syncCatalog: (body: CatalogSyncRequest) =>
    request<CatalogSyncData>("/v1/recommend/catalog/sync", {
      method: "POST",
      body: JSON.stringify(body),
    }),

  hybridSearch: (body: HybridSearchRequest) =>
    request<HybridSearchData>("/v1/recommend/search/hybrid", {
      method: "POST",
      body: JSON.stringify(body),
    }),

  personalized: (body: PersonalizedRecommendRequest) =>
    request<PersonalizedRecommendData>("/v1/recommend/personalized", {
      method: "POST",
      body: JSON.stringify(body),
    }),
};

// ── 3. RAGAS 평가 · 회귀 검증 API ─────────────────────────
export const evaluationApi = {
  getDataset: () =>
    request<EvalQAItem[]>("/v1/evaluations/dataset", {
      method: "GET",
    }),

  runEvaluation: (body: RunEvaluationRequest) =>
    request<RunEvaluationData>("/v1/evaluations/run", {
      method: "POST",
      body: JSON.stringify(body),
    }),

  runRegression: (body: RegressionCompareRequest) =>
    request<RegressionCompareData>("/v1/evaluations/regression", {
      method: "POST",
      body: JSON.stringify(body),
    }),
};
