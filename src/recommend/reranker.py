"""
get_llm()을 사용해 1차 하이브리드 검색 후보 상품군을
고객 의도에 맞게 정밀 재정렬(Re-ranking)하고, 스펙 압축 및 맞춤형 추천 사유를 생성하는 모듈
"""

# ── LangChain: 프롬프트 템플릿 ───────────────────────────
# ChatPromptTemplate: system/human 메시지 틀을 만들고 {변수} 자리에 요청·의도·후보 목록을 끼워 넣는 도구
from langchain_core.prompts import ChatPromptTemplate

# ── 프로젝트 내부 모듈 ───────────────────────────────────
from shared.core.vector_store import get_llm    # 답변을 만드는 AI 팩토리 함수
from recommend.schemas import RerankOutput      # 리랭킹 결과를 고정된 구조(selected_items)로 강제하는 스키마


"""
[리랭킹 & 맥락 압축 작업 순서]
1차 후보 상품군 ──▶ [0건 조기 종료] 후보가 없으면 AI 호출 없이 빈 리스트 반환
                       ▼
                    [번호 매기기] 후보 상품에 [1], [2], ... 번호와 가격·본문 텍스트 조립
                       ▼
                    [prompt | structured_llm] AI가 RerankOutput 틀로 정밀 재정렬·1줄 스펙 압축·추천 사유 생성
                       ▼
                    [후처리 매핑 검증] AI가 고른 번호(doc_index)로 원본 상품 메타데이터 + RRF 점수 결합 ──▶ 최종 추천 반환
"""


# 1. 시스템 프롬프트 (리랭킹 및 맥락 압축 규칙)
RERANK_PROMPT = """당신은 초개인화 IT·가전 상품 리랭커(Re-ranker) 및 맥락 압축기입니다.
1차 하이브리드 검색으로 추출된 [후보 상품 목록]을 검토하여, [고객 요청 및 구매 의도]에 가장 부합하는 순서로 재정렬하세요.

[수행 규칙]
1. 후보 상품들의 세부 스펙(무게, RAM 용량, GPU, 가격)과 구매자 리뷰가 고객의 요청 조건과 일치하는지 엄격히 대조하세요.
2. compressed_spec에는 해당 상품의 핵심 하드웨어 스펙(무게/CPU/GPU/RAM/저장장치)만 1줄로 깔끔하게 요약하세요.
3. recommend_reason에는 고객의 최근 활동 로그(클릭/검색 이력) 및 실제 구매자 리뷰 내용을 인용하여 왜 이 모델코드 상품이 최적의 선택인지 설득력 있게 작성하세요.
"""


# 2. 후보 상품 정밀 재정렬 + 스펙 압축 + 추천 사유 생성
def rerank_and_compress_candidates(
    user_request : str,
    intent_summary : str,
    hybrid_candidates : list[dict],
    top_k : int = 3,
) -> list[dict] :
    """
    1차 하이브리드 검색 후보를 AI로 정밀 재정렬하고,
    원본 상품 메타데이터와 압축 스펙·개인화 추천 사유를 결합해 상위 top_k개를 반환
    """
    # Step 1. 1차 검색 후보가 없으면 AI를 호출하지 않고 즉시 종료 (비용 절약)
    if not hybrid_candidates :
        return []

    # Step 2. 각 후보 상품에 [1], [2], ... 번호를 붙여 프롬프트용 텍스트 목록으로 정리
    formatted : list[str] = []
    for idx, item in enumerate(hybrid_candidates, start=1) :
        doc = item["document"]
        meta = doc.metadata
        formatted.append(
            f"[{idx}] 상품명: {meta.get('title')} "
            f"| 모델코드: {meta.get('model_code')} "
            f"| 가격: {meta.get('price', 0):,}원\n"
            f"{doc.page_content}"
        )

    # Step 3. 프롬프트 템플릿 구성 + 구조화 LLM(RerankOutput) 파이프 연결
    prompt = ChatPromptTemplate.from_messages([
        ("system", RERANK_PROMPT),
        (
            "human",
            "[고객 요청]: {user_request}\n"
            "[활동 로그 기반 구매 의도]: {intent_summary}\n\n"
            "[후보 상품 목록]\n{candidates_text}",
        ),
    ])
    structured_llm = get_llm().with_structured_output(RerankOutput)
    chain = prompt | structured_llm

    # Step 4. 체인 실행 → RerankOutput(selected_items=[RerankedItem, ...]) 객체 반환
    reranked : RerankOutput = chain.invoke({
        "user_request": user_request,
        "intent_summary": intent_summary,
        "candidates_text": "\n\n".join(formatted),
    })

    # Step 5. 후처리 매핑 검증 (chatbot/generator.py의 출처 검증과 동일한 안전 패턴!)
    # AI가 가격이나 모델코드를 잘못 적는 환각을 막기 위해, AI가 선택한 번호(doc_index)로
    # 원본 후보(hybrid_candidates)에서 실제 상품 정보와 RRF 점수를 직접 꺼내 결합
    final_items : list[dict] = []
    for sel in reranked.selected_items[:top_k] :
        # 프롬프트 번호는 1부터, 파이썬 리스트 인덱스는 0부터 시작하므로 -1 보정
        idx = sel.doc_index - 1
        if 0 <= idx < len(hybrid_candidates) :
            cand = hybrid_candidates[idx]
            meta = cand["document"].metadata
            final_items.append({
                "product_id": meta.get("product_id"),
                "model_code": meta.get("model_code"),
                "title": meta.get("title"),
                "brand": meta.get("brand"),
                "category": meta.get("category"),
                "price": meta.get("price"),
                "relevance_score": sel.relevance_score,
                "rrf_score": cand["rrf_score"],
                "compressed_spec": sel.compressed_spec,
                "recommend_reason": sel.recommend_reason,
            })

    return final_items
