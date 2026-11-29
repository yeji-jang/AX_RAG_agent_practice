"""
data/korean_products.json의 필드 규격(product_id, model_code, title, brand, category, price,
specs, description, reviews)에 맞춘 표준 메타데이터 스키마와 요청/AI 출력 DTO를 정의
"""

# ── 외부 라이브러리: Pydantic ─────────────────────────────
# BaseModel: 데이터 구조를 클래스로 정의하고 타입·값 범위 검증을 자동 수행
# Field: 각 필드의 기본값(default/default_factory), 허용 범위(ge/le), 설명(description)을 지정
from pydantic import BaseModel, Field


"""
[스키마 역할 분류]
1. DB 저장용 꼬리표  ──▶ KoreanProductMetadata        (PGVector JSONB 컬럼에 저장)
2. API 요청서 (DTO)  ──▶ CatalogSyncRequest           (상품 1,000건 카탈로그 동기화 요청)
                     ──▶ HybridSearchRequest          (BM25 + Vector 가중치 실험 요청)
                     ──▶ UserActivityLog              (고객 최근 검색·클릭 활동 로그)
                     ──▶ PersonalizedRecommendRequest (초개인화 추천 요청)
3. AI 답변 출력 틀   ──▶ RewrittenQueryOutput         (Query 이원화 변환용 Structured Output)
                     ──▶ RerankedItem / RerankOutput  (후보 재정렬·스펙 압축용 Structured Output)
"""


# 1. DB 저장용 꼬리표
class KoreanProductMetadata(BaseModel) :
    """
    PGVector JSONB 컬럼(cmetadata)에 저장할 korean_products.json 표준 메타데이터 스키마
    (→ catalog_loader.py에서 저장하고, bm25_retriever.py / hybrid_rrf.py에서 필터링에 활용)
    """
    product_id : str = Field(
        description="상품 고유 SKU (예: SKU-0193-16ZD90SP)"
    )
    model_code : str = Field(
        description="제조사 세부 모델코드 (예: 16ZD90SP-KR0193)"
    )
    title : str = Field(
        description="한국어 상품명 전체"
    )
    brand : str = Field(
        description="브랜드명 (예: LG전자, ASUS, Apple, DELL)"
    )
    category : str = Field(
        description="카테고리 (예: 노트북, 모니터, 키보드, 마우스, 오디오, 태블릿, 외장SSD, 도킹스테이션)"
    )
    price : int = Field(
        description="판매 가격 (원)"
    )


# 2. API 요청서 (DTO)
class CatalogSyncRequest(BaseModel) :
    """
    상품 카탈로그 JSON 증분 적재 요청 스키마 (→ POST /v1/recommend/catalog/sync)
    """
    file_path : str = Field(
        default="data/korean_products.json",
        description="적재할 상품 JSON 파일 경로"
    )
    batch_size : int = Field(
        default=100,
        ge=10,
        le=500,
        description="임베딩 API 배치 처리 단위"
    )


class UserActivityLog(BaseModel) :
    """
    고객의 최근 쇼핑 활동 로그 (→ PersonalizedRecommendRequest 내부에 중첩되어 사용)
    """
    recent_searches : list[str] = Field(
        default=["16ZD90SP-KR0193", "RTX4070 가벼운 노트북", "64GB 램 랩탑"],
        description="최근 검색 키워드 목록"
    )
    clicked_products : list[str] = Field(
        default=[
            "LG전자 그램 프로 16 [16ZD90SP-KR0193]",
            "ASUS ROG 제피러스 G16 [GU605MV-KR0057]",
        ],
        description="최근 클릭하여 상세페이지를 조회한 상품명 목록"
    )
    preferred_category : str | None = Field(
        default="노트북",
        description="관심 카테고리 필터 (선택, None이면 전체 카테고리 검색)"
    )
    max_budget : int | None = Field(
        default=1800000,
        description="고객 선호 최대 예산 (원, None이면 가격 제한 없음)"
    )


class HybridSearchRequest(BaseModel) :
    """
    BM25 + PGVector 하이브리드 RRF 가중치 실험 요청 스키마 (→ POST /v1/recommend/search/hybrid)
    """
    query : str = Field(
        default="16ZD90SP-KR0193 코어 울트라7 64GB 노트북",
        description="검색 질의"
    )
    category : str | None = Field(
        default="노트북",
        description="카테고리 필터 (선택)"
    )
    bm25_weight : float = Field(
        default=0.6,
        ge=0.0,
        le=1.0,
        description="BM25(키워드 매칭) 가중치"
    )
    vector_weight : float = Field(
        default=0.4,
        ge=0.0,
        le=1.0,
        description="Vector(의미 유사도) 가중치"
    )
    rrf_k : int = Field(
        default=60,
        ge=1,
        le=100,
        description="RRF 순위 완충 상수 k (클수록 상위권·하위권 점수 격차가 완만해짐)"
    )
    top_k : int = Field(
        default=5,
        ge=1,
        le=10,
        description="반환할 최종 상위 상품 개수"
    )


class PersonalizedRecommendRequest(BaseModel) :
    """
    고객 활동 로그 기반 초개인화 상품 추천 요청 스키마 (→ POST /v1/recommend/personalized)
    """
    user_request : str = Field(
        default="외부 미팅과 출장이 잦은데 백팩에 넣고 다니면서 도커 컨테이너 여러 개랑 로컬 LLM 돌릴 노트북 추천해줘",
        description="고객의 현재 자연어 요청"
    )
    # default_factory=UserActivityLog: 요청에 activity_log를 생략하면 기본 UserActivityLog 객체를 자동 생성
    activity_log : UserActivityLog = Field(
        default_factory=UserActivityLog,
        description="고객의 최근 쇼핑 활동 로그"
    )
    top_k : int = Field(
        default=3,
        ge=1,
        le=5,
        description="최종 추천할 상품 개수"
    )


# 3. AI 답변 출력 틀 (Structured Output)
class RewrittenQueryOutput(BaseModel) :
    """
    LLM 모델 이원화 Query 변환 전용 출력 스키마 (→ query_rewriter.py)
    """
    keyword_query : str = Field(
        description="BM25 검색에 최적화된 모델코드/브랜드/스펙 중심 공백 구분 키워드"
    )
    semantic_query : str = Field(
        description="PGVector 검색에 최적화된 사용 목적/리뷰 감성 중심 서술형 질의"
    )
    intent_summary : str = Field(
        description="활동 로그와 현재 요청을 통합한 핵심 구매 의도 1줄 요약"
    )


class RerankedItem(BaseModel) :
    """
    리랭킹된 개별 추천 상품 1건의 스키마 (→ RerankOutput.selected_items의 원소)
    """
    doc_index : int = Field(
        description="후보 상품 번호 (1부터 시작)"
    )
    relevance_score : float = Field(
        description="고객 구매 의도와의 적합도 점수 (0.0 ~ 1.0)"
    )
    compressed_spec : str = Field(
        description="원본 스펙과 설명에서 추출한 핵심 요약 (1문장)"
    )
    recommend_reason : str = Field(
        description="고객 활동 로그 및 리뷰와 연결된 맞춤형 추천 사유"
    )


class RerankOutput(BaseModel) :
    """
    LLM 모델 Re-ranking 및 맥락 압축 전용 출력 스키마 (→ reranker.py)
    """
    selected_items : list[RerankedItem] = Field(
        description="적합도 순으로 재정렬된 최종 추천 상품 목록"
    )
