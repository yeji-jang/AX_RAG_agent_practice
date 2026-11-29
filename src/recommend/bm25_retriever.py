"""
PGVector에 저장된 1,000개 상품 코퍼스를 로드하여
모델코드(예: 16ZD90SP-KR0193, K8P-J3-KR-KR0003) 및 스펙 토큰 정확 매칭에 최적화된
rank_bm25(BM25Okapi) 키워드 검색기를 구현하는 모듈
"""

# ── 파이썬 표준 라이브러리 ──────────────────────────────
# re: 정규표현식으로 불필요한 특수문자만 공백으로 치환할 때 사용 (→ tokenize_korean_catalog)
import re

# ── 외부 라이브러리: LangChain · rank_bm25 ───────────────
# Document: 상품 본문(page_content)과 꼬리표(metadata)를 담는 표준 객체
from langchain_core.documents import Document
# BM25Okapi: 단어 출현 빈도(TF)와 희소성(IDF)을 계산해 키워드 일치 점수를 매기는 검색 알고리즘
from rank_bm25 import BM25Okapi

# ── 프로젝트 내부 모듈 ───────────────────────────────────
from shared.core.config import settings                     # RECOMMEND_COLLECTION 등 .env 설정값
from shared.core.logger import get_logger                   # 공통 로거 생성 함수
from shared.core.vector_store import get_raw_db_connection  # 상품 코퍼스 전체 로드를 위한 DB 직통 연결


logger = get_logger(__name__)


"""
[BM25 키워드 검색 작업 순서]
검색어 ──▶ [fetch_filtered_catalog_docs] DB에서 카테고리·예산 조건에 맞는 상품 문서 로드 (← get_raw_db_connection)
              ▼
           [tokenize_korean_catalog] 상품 본문과 검색어를 모델코드·스펙 단어(토큰) 단위로 분해
              ▼
           [BM25Okapi] 희귀한 핵심 단어(모델코드 등)가 정확히 겹칠수록 높은 점수 부여
              ▼
           [점수 내림차순 정렬] 상위 top_k개 (Document, 점수) 튜플 리스트 반환
"""


# 1. 한국어 카탈로그 전용 토크나이저
def tokenize_korean_catalog(text : str) -> list[str] :
    """
    한글 어절, 영문 브랜드, 하이픈/슬래시 모델코드(예: 16zd90sp-kr0193, rtx4070)를
    손실 없이 보존하여 검색용 토큰 리스트로 분할해 반환
    """
    # 소문자로 통일한 뒤, 문자/숫자(\w)·공백(\s)·하이픈(-)·슬래시(/)를 제외한 특수문자([, ], :, , 등)만 공백으로 제거
    cleaned = re.sub(r"[^\w\s\-/]", " ", text.lower())

    tokens : list[str] = []

    for raw_token in cleaned.split() :
        # 1글자짜리 무의미한 조사/기호는 제외하고 2글자 이상 토큰만 채택
        if len(raw_token) > 1 :
            tokens.append(raw_token)

            # 하이픈 결합 모델코드(예: 16zd90sp-kr0193)는 앞부분 베이스 모델명(16zd90sp)만으로 검색해도
            # 매칭되도록 하이픈으로 쪼갠 조각들도 보조 토큰으로 함께 추가
            if "-" in raw_token :
                tokens.extend(
                    part
                    for part in raw_token.split("-")
                    if len(part) > 1
                )

    return tokens


# 2. DB에서 조건별 상품 코퍼스 로드
def fetch_filtered_catalog_docs(
    category : str | None = None,
    max_budget : int | None = None,
) -> list[Document] :
    """
    PGVector 상품 컬렉션에서 카테고리 및 최대 예산 조건을 만족하는 상품 문서들을 로드해 반환
    """
    query = """
        SELECT e.document, e.cmetadata
        FROM langchain_pg_embedding e
        JOIN langchain_pg_collection c ON e.collection_id = c.uuid
        WHERE c.name = %s
    """

    docs : list[Document] = []

    with get_raw_db_connection() as conn :
        with conn.cursor() as cur :
            cur.execute(query, (settings.RECOMMEND_COLLECTION,))

            for content, meta in cur.fetchall() :
                metadata = meta or {}

                # 카테고리 필터가 지정되었는데 일치하지 않으면 제외
                if category and metadata.get("category") != category :
                    continue

                # 최대 예산이 지정되었는데 상품 가격이 예산을 초과하면 제외
                if max_budget is not None and metadata.get("price", 0) > max_budget :
                    continue

                docs.append(
                    Document(
                        page_content=content,
                        metadata=metadata,
                    )
                )

    return docs


# 3. BM25 키워드 매칭 검색
def search_bm25_catalog(
    query : str,
    top_k : int = 8,
    category : str | None = None,
    max_budget : int | None = None,
) -> list[tuple[Document, float]] :
    """
    rank_bm25(BM25Okapi)를 이용해 모델코드·스펙 키워드가 정확히 일치하는 상위 상품을 검색해 반환
    """
    # Step 1. 카테고리·예산 조건에 맞는 후보 상품 전체 로드 (없으면 빈 리스트 즉시 반환)
    docs = fetch_filtered_catalog_docs(
        category=category,
        max_budget=max_budget,
    )
    if not docs :
        return []

    # Step 2. 전체 후보 상품의 본문을 토큰 리스트로 변환해 BM25 검색 인덱스 구축
    tokenized_corpus = [
        tokenize_korean_catalog(doc.page_content)
        for doc in docs
    ]
    bm25 = BM25Okapi(tokenized_corpus)

    # Step 3. 사용자 검색어도 같은 방식으로 토큰화한 뒤 각 상품별 BM25 점수 계산
    query_tokens = tokenize_korean_catalog(query)
    scores = bm25.get_scores(query_tokens)

    # Step 4. (상품, 점수) 쌍으로 묶어 점수 내림차순 정렬 후 상위 top_k개 반환
    # float(score): numpy.float64 타입을 순수 파이썬 float로 변환 (JSON 직렬화 안전성 확보)
    ranked = sorted(
        zip(docs, scores),
        key=lambda x : x[1],
        reverse=True,
    )
    return [
        (doc, float(score))
        for doc, score in ranked[:top_k]
    ]
