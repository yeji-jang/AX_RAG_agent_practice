"""
Golden QA 평가 데이터셋 문항(EvalQAItem), 단일 문항 진단 결과(SampleEvaluationResult),
그리고 RAGAS 평가·회귀 검증 API 요청 DTO를 정의하는 모듈
"""

# ── 파이썬 표준 라이브러리 ──────────────────────────────
# Literal: 허용할 문자열 값을 정해진 선택지로만 제한할 때 사용 (다른 값이 들어오면 422 검증 오류 발생)
from typing import Literal

# ── 외부 라이브러리: Pydantic ─────────────────────────────
# BaseModel: 데이터 구조를 클래스로 정의하고 타입·값 범위 검증을 자동 수행
# Field: 각 필드의 기본값(default/default_factory), 허용 범위(ge/le), 설명(description)을 지정
from pydantic import BaseModel, Field


"""
[스키마 역할 분류]
1. 시험지 문항       ──▶ EvalQAItem                (Golden QA 평가셋 단일 문항)
2. API 요청서 (DTO)  ──▶ RunEvaluationRequest      (단일 파이프라인 RAGAS 평가 요청)
                     ──▶ RegressionCompareRequest  (Baseline vs Improved 회귀 비교 요청)
3. 성적표 & 오답노트 ──▶ SampleEvaluationResult    (문항별 4대 지표 점수 + 실패 유형 + 처방전)
"""


# 1. 시험지 문항 (Golden QA 평가셋)
class EvalQAItem(BaseModel) :
    """
    Golden QA 평가셋 단일 문항 스키마 (→ dataset_builder.py)
    """
    question_id : str = Field(
        description="평가 문항 고유 ID (예: QA-001)"
    )
    query_type : Literal["exact_keyword", "single_hop", "multi_hop"] = Field(
        description="질의 유형 (exact_keyword: 고유모델코드 / single_hop: 단순조건 / multi_hop: 복합스펙·예산추론)"
    )
    question : str = Field(
        description="평가용 사용자 질문"
    )
    ground_truth : str = Field(
        description="korean_products.json에 기반한 모범 정답 (Reference)"
    )
    category : str | None = Field(
        default=None,
        description="대상 카테고리 (선택)"
    )
    max_budget : int | None = Field(
        default=None,
        description="예산 상한선 (원, 선택)"
    )
    # default_factory=list: 값이 없으면 매 인스턴스마다 새로운 빈 리스트 [] 생성
    activity_keywords : list[str] = Field(
        default_factory=list,
        description="고객 최근 검색어 로그"
    )


# 2. API 요청서 (DTO)
class RunEvaluationRequest(BaseModel) :
    """
    단일 파이프라인 RAGAS 평가 및 실패 원인 진단 요청 스키마 (→ POST /v1/evaluations/run)
    """
    pipeline_mode : Literal["vector_only", "hybrid_rerank"] = Field(
        default="hybrid_rerank",
        description="평가 대상 파이프라인 모드 (vector_only: 기본 벡터 검색 vs hybrid_rerank: 하이브리드+리랭킹)"
    )
    score_threshold_for_failure : float = Field(
        default=0.7,
        ge=0.0,
        le=1.0,
        description="실패 케이스로 분류할 임계 점수 (이 값 미만인 지표가 있으면 실패로 진단)"
    )


class RegressionCompareRequest(BaseModel) :
    """
    개선 전(Baseline) 대비 개선 후(Improved) 회귀 검증 요청 스키마 (→ POST /v1/evaluations/regression)
    """
    top_k : int = Field(
        default=3,
        ge=1,
        le=5,
        description="검색 및 추천 상위 K 개수"
    )


# 3. 성적표 & 오답노트 (진단 결과)
class SampleEvaluationResult(BaseModel) :
    """
    단일 평가 문항의 RAGAS 4대 지표 점수와 자동 진단 처방전을 담는 응답 스키마 (→ failure_analyzer.py)
    """
    question_id : str = Field(
        description="평가 문항 고유 ID"
    )
    query_type : str = Field(
        description="질의 유형"
    )
    question : str = Field(
        description="평가용 사용자 질문"
    )
    answer : str = Field(
        description="파이프라인이 생성한 실제 답변"
    )
    context_precision : float = Field(
        description="검색 정밀도: 가져온 문맥 중 정답 관련 문서가 앞 순위에 배치된 비율 (0.0 ~ 1.0)"
    )
    context_recall : float = Field(
        description="검색 재현율: 모범 정답에 필요한 정보가 검색 문맥에 포함된 비율 (0.0 ~ 1.0)"
    )
    faithfulness : float = Field(
        description="충실성: 답변이 검색 문맥에만 근거하여 환각 없이 작성된 정도 (0.0 ~ 1.0)"
    )
    answer_relevancy : float = Field(
        description="답변 관련성: 생성된 답변이 사용자 질문 의도에 부합하는 정도 (0.0 ~ 1.0)"
    )
    failure_type : str = Field(
        description="진단 결과 유형 (PASS / RETRIEVAL_FAILURE / HALLUCINATION_FAILURE / IRRELEVANT_ANSWER)"
    )
    prescription : str = Field(
        description="자동 진단된 엔지니어링 개선 처방전"
    )
