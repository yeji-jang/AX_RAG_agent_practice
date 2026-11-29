"""
/v1/recommend/... 프리픽스를 사용하는
1,000개 상품 카탈로그 동기화, 하이브리드 가중치 실험, 초개인화 상품 추천 REST API 라우터
"""

# ── 외부 라이브러리: FastAPI ──────────────────────────────
# APIRouter: 도메인별 API 경로(/v1/recommend/...)를 한데 묶어 main.py에 등록하기 위한 라우터
from fastapi import APIRouter

# ── 프로젝트 내부 모듈 ───────────────────────────────────
from shared.core.schemas import APIResponse                         # 표준 JSON 응답 포장 스키마
from recommend.catalog_loader import sync_korean_products           # 상품 JSON 배치 증분 적재 함수
from recommend.hybrid_rrf import hybrid_rrf_search                  # BM25 + PGVector RRF 순위 결합 검색 함수
from recommend.query_rewriter import rewrite_query_from_activity    # 활동 로그 기반 검색 질의 이원화 함수
from recommend.reranker import rerank_and_compress_candidates       # LLM 기반 후보 재정렬·스펙 압축 함수
from recommend.schemas import (                                     # 각 엔드포인트의 입력값을 검증하는 요청 DTO
    CatalogSyncRequest,
    HybridSearchRequest,
    PersonalizedRecommendRequest,
)


# 이 파일에 등록되는 모든 API 경로 앞에 자동으로 "/v1/recommend"가 붙고,
# Swagger UI(/docs)에서는 "[실습 2] 고객 활동 로그 기반 하이브리드 상품 추천" 그룹 아래에 표시됨
router = APIRouter(
    prefix="/v1/recommend",
    tags=["[실습 2] 고객 활동 로그 기반 하이브리드 상품 추천"],
)


"""
[API 엔드포인트 구조]
1. POST /v1/recommend/catalog/sync   ──▶ [catalog_loader.py]  1,000건 상품 JSON 배치 증분 적재
2. POST /v1/recommend/search/hybrid  ──▶ [hybrid_rrf.py]      BM25 + Vector 가중치·RRF 순위 비교 실험
3. POST /v1/recommend/personalized   ──▶ [query_rewriter.py]  ① 활동 로그 기반 질문 이원화
                                         ──▶ [hybrid_rrf.py]  ② 1차 하이브리드 후보 추출 (top_k * 2)
                                         ──▶ [reranker.py]    ③ 2차 정밀 재정렬·스펙 압축·추천 사유 생성
"""


# 1. 상품 카탈로그 동기화 API
@router.post("/catalog/sync", response_model=APIResponse[dict])
def sync_catalog_endpoint(req : CatalogSyncRequest) -> APIResponse[dict] :
    """
    data/korean_products.json(1,000건)을 배치 단위로 PGVector에 증분 적재한 결과를 반환
    """
    data = sync_korean_products(
        file_path=req.file_path,
        batch_size=req.batch_size,
    )
    return APIResponse.ok(
        data=data,
        message="한국어 상품 카탈로그(1,000건) 동기화가 완료되었습니다.",
    )


# 2. 하이브리드 RRF 가중치 비교 실험 API
@router.post("/search/hybrid", response_model=APIResponse[dict])
def hybrid_search_endpoint(req : HybridSearchRequest) -> APIResponse[dict] :
    """
    동일한 단일 질의(req.query)를 BM25와 PGVector 양쪽에 투입해
    가중치(bm25_weight, vector_weight)와 RRF 결합 순위를 비교 실험
    """
    results = hybrid_rrf_search(
        keyword_query=req.query,
        semantic_query=req.query,
        bm25_weight=req.bm25_weight,
        vector_weight=req.vector_weight,
        rrf_k=req.rrf_k,
        top_k=req.top_k,
        category=req.category,
    )

    # LangChain Document 객체는 바로 JSON으로 직렬화할 수 없으므로 필요한 메타데이터·순위 필드만 추려 정리
    formatted = [
        {
            "product_id": item["document"].metadata.get("product_id"),
            "model_code": item["document"].metadata.get("model_code"),
            "title": item["document"].metadata.get("title"),
            "price": item["document"].metadata.get("price"),
            "bm25_rank": item["bm25_rank"],
            "vector_rank": item["vector_rank"],
            "rrf_score": item["rrf_score"],
        }
        for item in results
    ]

    return APIResponse.ok(
        data={
            "query": req.query,
            "results": formatted,
        }
    )


# 3. 고객 활동 로그 기반 초개인화 상품 추천 API
@router.post("/personalized", response_model=APIResponse[dict])
def personalized_recommend_endpoint(req : PersonalizedRecommendRequest) -> APIResponse[dict] :
    """
    질의 이원화(Query Rewrite) → 1차 하이브리드 RRF 검색 → 2차 LLM 리랭킹·스펙 압축을
    순서대로 실행해 초개인화 상품 추천 결과를 반환
    """
    # Step 1. 고객 요청 + 최근 쇼핑 활동 로그 → BM25용 키워드 질의 + Vector용 서술형 질의로 이원화
    rewritten = rewrite_query_from_activity(
        user_request=req.user_request,
        activity_log=req.activity_log,
    )

    # Step 2. 이원화된 두 질의로 1차 하이브리드 RRF 검색 수행
    # 최종 추천 개수(top_k)보다 2배수(top_k * 2)만큼 후보를 뽑아 리랭커에게 넘겨 정밀 심사하게 함
    candidates = hybrid_rrf_search(
        keyword_query=rewritten.keyword_query,
        semantic_query=rewritten.semantic_query,
        top_k=req.top_k * 2,
        category=req.activity_log.preferred_category,
        max_budget=req.activity_log.max_budget,
    )

    # Step 3. 1차 후보군을 LLM 리랭커로 정밀 재정렬하고 핵심 스펙 1줄 요약 + 맞춤 추천 사유 생성
    recommendations = rerank_and_compress_candidates(
        user_request=req.user_request,
        intent_summary=rewritten.intent_summary,
        hybrid_candidates=candidates,
        top_k=req.top_k,
    )

    return APIResponse.ok(
        data={
            "rewritten_queries": rewritten.model_dump(),
            "recommendations": recommendations,
        },
        message="고객 활동 로그 기반 하이브리드 상품 추천이 완료되었습니다.",
    )

