"""
부서 메타데이터 필터(department)와 유사도 임계치(score_threshold)를 적용해
관련 사내 규정 청크만 검색하는 Retriever 모듈
"""

# ── 파이썬 표준 라이브러리 ──────────────────────────────
# Any: 검색 옵션 딕셔너리(search_kwargs)의 값 타입이 int·float·dict 등으로 다양할 때 사용
from typing import Any

# ── LangChain: 공통 문서 타입 ────────────────────────────
# Document: 검색된 청크의 본문(page_content)과 꼬리표(metadata)를 담는 표준 객체
from langchain_core.documents import Document

# ── 프로젝트 내부 모듈 ───────────────────────────────────
from shared.core.config import settings             # 컬렉션 이름 등 .env 설정값
from shared.core.logger import get_logger           # 공통 로거 생성 함수
from shared.core.vector_store import get_vector_store  # 벡터 창고(PGVector) 팩토리 함수


logger = get_logger(__name__)


"""
[검색 작업 순서]
사용자 질문 ──▶ [get_vector_store] 사내 규정 컬렉션(company_policies) 연결
                   ▼
                [검색 조건 조립] 최대 개수(top_k) + 최소 유사도(score_threshold) + 부서 필터($eq)
                   ▼
                [as_retriever] 커트라인 통과 문서만 뽑는 검색기 생성
                   ▼
                [retriever.invoke] 질문을 벡터로 변환해 코사인 유사도 검색 ──▶ list[Document]
"""


# 1. 부서 필터 + 유사도 커트라인 기반 규정 청크 검색
def retrieve_policy_chunks(
    question : str,
    department : str | None = None,
    top_k : int = 4,
    score_threshold : float = 0.35,
) -> list[Document] :
    """
    부서 메타데이터 필터링과 유사도 임계치를 적용해 관련 규정 청크를 검색해 반환
    """
    # Step 1. 사내 규정 전용 벡터 창고 열기
    vector_store = get_vector_store(settings.CHATBOT_COLLECTION)

    # Step 2. 검색 옵션 딕셔너리 구성
    # k: 최대 몇 개의 청크를 가져올지 / score_threshold: 이 유사도 점수 미만인 문서는 탈락
    search_kwargs : dict[str, Any] = {
        "k": top_k,
        "score_threshold": score_threshold,
    }

    # 부서가 지정된 경우, JSONB 메타데이터(cmetadata)에서 해당 부서 문서만 사전 필터링
    # {"$eq": department}: MongoDB 스타일 필터 문법으로 "정확히 일치(equal)"를 의미
    if department :
        search_kwargs["filter"] = {
            "department": {"$eq": department}
        }

    # Step 3. 벡터 스토어를 "유사도 임계치 기반 검색기"로 변환
    # 일반 similarity 검색은 관련이 없어도 무조건 k개를 가져오지만,
    # similarity_score_threshold는 커트라인을 넘은 문서만 반환(없으면 빈 리스트 [])
    retriever = vector_store.as_retriever(
        search_type="similarity_score_threshold",
        search_kwargs=search_kwargs,
    )

    # Step 4. 질문을 내부적으로 임베딩 벡터로 변환한 뒤 PGVector에서 유사 청크 검색 실행
    docs = retriever.invoke(question)

    logger.info(
        "질의 검색 완료: question='%s', department='%s' -> %d건",
        question,
        department or "전체",
        len(docs),
    )

    return docs
