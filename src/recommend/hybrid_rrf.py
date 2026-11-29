"""
rank_bm25 키워드 검색 순위와 PGVector 코사인 유사도 검색 순위를
RRF(Reciprocal Rank Fusion) 수식으로 결합하고 가중치(bm25_weight, vector_weight)를 튜닝하는 모듈
"""

# ── LangChain: 공통 문서 타입 ────────────────────────────
# Document: 검색된 상품 본문(page_content)과 꼬리표(metadata)를 담는 표준 객체
from langchain_core.documents import Document

# ── 프로젝트 내부 모듈 ───────────────────────────────────
from shared.core.config import settings                 # RECOMMEND_COLLECTION 등 .env 설정값
from shared.core.vector_store import get_vector_store   # 벡터 창고(PGVector) 팩토리 함수
from recommend.bm25_retriever import search_bm25_catalog  # 키워드 매칭 기반 BM25 검색 함수


"""
[하이브리드 RRF 검색 작업 순서]
                ┌──▶ [search_bm25_catalog]   키워드·모델코드 정확 매칭 순위 (pool_size개)
검색 질의 ──────┤
                └──▶ [search_vector_catalog] 의미·리뷰 유사도 검색 순위 (pool_size개)
                                ▼
                     [RRF 점수 합산 (registry)]
                     각 상품별 점수 = bm25_weight * 1/(k + bm25순위) + vector_weight * 1/(k + vector순위)
                     (양쪽 검색기 모두 상위권에 오른 상품일수록 점수가 합산되어 최상위 등극!)
                                ▼
                     [RRF 점수 내림차순 정렬] 상위 top_k개 후보 상품 반환
"""


# 1. PGVector 의미 유사도 검색 (카테고리·예산 사전 필터링 포함)
def search_vector_catalog(
    query : str,
    top_k : int = 8,
    category : str | None = None,
    max_budget : int | None = None,
) -> list[tuple[Document, float]] :
    """
    PGVector에서 JSONB 사전 필터링(카테고리 일치 + 예산 이하)과
    코사인 유사도 검색을 수행해 (Document, 유사도 점수) 리스트를 반환
    """
    store = get_vector_store(settings.RECOMMEND_COLLECTION)

    # 조건이 있는 필터만 리스트에 수집
    # $eq: 정확히 일치(==) / $lte: 작거나 같음(<=, less than or equal)
    conditions : list[dict] = []
    if category :
        conditions.append({"category": {"$eq": category}})
    if max_budget is not None :
        conditions.append({"price": {"$lte": max_budget}})

    # PGVector 필터 문법: 조건이 1개면 그대로, 2개 이상이면 "$and"로 묶어서 전달
    if len(conditions) == 1 :
        filter_dict = conditions[0]
    elif len(conditions) > 1 :
        filter_dict = {"$and": conditions}
    else :
        filter_dict = None

    return store.similarity_search_with_relevance_scores(
        query,
        k=top_k,
        filter=filter_dict,
    )


# 2. BM25 + PGVector 하이브리드 RRF 순위 결합
def hybrid_rrf_search(
    keyword_query : str,
    semantic_query : str,
    bm25_weight : float = 0.5,
    vector_weight : float = 0.5,
    rrf_k : int = 60,
    top_k : int = 5,
    category : str | None = None,
    max_budget : int | None = None,
) -> list[dict] :
    """
    BM25 검색 순위와 PGVector 검색 순위를 가중치 기반 RRF 수식으로 통합해
    최종 상위 top_k개 상품 후보와 순위/점수 상세 정보를 반환
    """
    # Step 1. 최종 top_k의 3배수만큼 양쪽 검색기에서 넉넉하게 후보 풀(pool) 확보
    pool_size = top_k * 3

    bm25_hits = search_bm25_catalog(
        query=keyword_query,
        top_k=pool_size,
        category=category,
        max_budget=max_budget,
    )
    vector_hits = search_vector_catalog(
        query=semantic_query,
        top_k=pool_size,
        category=category,
        max_budget=max_budget,
    )

    # Step 2. product_id를 키(key)로 두 검색 결과를 병합할 집계표(registry) 준비
    # BM25 점수(0~20+)와 Vector 점수(0~1)는 단위가 달라 직접 더할 수 없으므로,
    # 둘 다 '순위(rank)'를 1 / (rrf_k + rank)로 환산해 공정하게 합산
    registry : dict[str, dict] = {}

    # Step 3. BM25 검색 결과 등록 (1위부터 순위 부여)
    for rank, (doc, raw_score) in enumerate(bm25_hits, start=1) :
        pid = doc.metadata.get("product_id")
        registry[pid] = {
            "document": doc,
            "bm25_rank": rank,
            "bm25_raw_score": round(raw_score, 4),
            "vector_rank": None,
            "vector_raw_score": 0.0,
            "rrf_score": bm25_weight * (1.0 / (rrf_k + rank)),
        }

    # Step 4. PGVector 검색 결과 병합 (이미 BM25에 있던 상품이면 RRF 점수를 누적 가산!)
    for rank, (doc, raw_score) in enumerate(vector_hits, start=1) :
        pid = doc.metadata.get("product_id")
        addition = vector_weight * (1.0 / (rrf_k + rank))

        if pid in registry :
            registry[pid]["vector_rank"] = rank
            registry[pid]["vector_raw_score"] = round(float(raw_score), 4)
            registry[pid]["rrf_score"] += addition
        else :
            registry[pid] = {
                "document": doc,
                "bm25_rank": None,
                "bm25_raw_score": 0.0,
                "vector_rank": rank,
                "vector_raw_score": round(float(raw_score), 4),
                "rrf_score": addition,
            }

    # Step 5. 합산된 RRF 점수 내림차순으로 정렬하고 소수점 6자리로 정리해 상위 top_k개 반환
    ranked_items = sorted(
        registry.values(),
        key=lambda x : x["rrf_score"],
        reverse=True,
    )
    for item in ranked_items :
        item["rrf_score"] = round(item["rrf_score"], 6)

    return ranked_items[:top_k]
