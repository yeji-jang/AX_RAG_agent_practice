"""
/v1/evaluations/... 프리픽스를 사용하는
Golden QA 평가셋 조회, RAGAS 4대 지표 정량 평가, Baseline 대비 회귀 검증 REST API 라우터
"""

# ── 외부 라이브러리: FastAPI ──────────────────────────────
# APIRouter: 도메인별 API 경로(/v1/evaluations/...)를 한데 묶어 main.py에 등록하기 위한 라우터
from fastapi import APIRouter

# ── 프로젝트 내부 모듈 ───────────────────────────────────
from shared.core.schemas import APIResponse                         # 표준 JSON 응답 포장 스키마
from evaluation.dataset_builder import load_or_create_golden_dataset  # Golden QA 평가셋 조회·초기 생성 함수
from evaluation.regression_service import (                         # 단일 평가 집계 / A/B 회귀 비교 함수
    evaluate_single_pipeline,
    run_regression_comparison,
)
from evaluation.schemas import (                                    # 각 엔드포인트의 입력값을 검증하는 요청 DTO
    RegressionCompareRequest,
    RunEvaluationRequest,
)


# 이 파일에 등록되는 모든 API 경로 앞에 자동으로 "/v1/evaluations"가 붙고,
# Swagger UI(/docs)에서는 "[실습 3] RAGAS 정량 평가 및 회귀 검증" 그룹 아래에 표시됨
router = APIRouter(
    prefix="/v1/evaluations",
    tags=["[실습 3] RAGAS 정량 평가 및 회귀 검증"],
)


"""
[API 엔드포인트 구조]
1. GET  /v1/evaluations/dataset     ──▶ [dataset_builder.py]    Golden QA 평가 데이터셋 목록 조회
2. POST /v1/evaluations/run         ──▶ [regression_service.py] 단일 파이프라인 RAGAS 평가 + 실패 원인 진단
3. POST /v1/evaluations/regression  ──▶ [regression_service.py] Baseline vs Improved A/B 회귀 검증 리포트
"""


# 1. Golden QA 평가 데이터셋 조회 API
@router.get("/dataset", response_model=APIResponse[list])
def get_golden_dataset_endpoint() -> APIResponse[list] :
    """
    korean_products.json 기반 Golden QA 평가 데이터셋 목록을 조회해 반환
    """
    dataset = [
        item.model_dump()
        for item in load_or_create_golden_dataset()
    ]
    return APIResponse.ok(
        data=dataset,
        message="Golden QA 평가셋 조회가 완료되었습니다.",
    )


# 2. 단일 파이프라인 RAGAS 평가 및 실패 원인 진단 API
@router.post("/run", response_model=APIResponse[dict])
def run_evaluation_endpoint(req : RunEvaluationRequest) -> APIResponse[dict] :
    """
    지정된 파이프라인의 RAGAS 4대 지표를 측정하고 문항별 실패 원인·처방전을 반환
    """
    data = evaluate_single_pipeline(
        pipeline_mode=req.pipeline_mode,
        threshold=req.score_threshold_for_failure,
    )
    return APIResponse.ok(
        data=data,
        message="RAGAS 정량 평가 및 실패 원인 진단이 완료되었습니다.",
    )


# 3. Baseline 대비 Improved 회귀 검증 비교 API
@router.post("/regression", response_model=APIResponse[dict])
def run_regression_endpoint(req : RegressionCompareRequest) -> APIResponse[dict] :
    """
    기본 벡터 검색(Baseline) 대비 하이브리드+리랭킹(Improved)의 회귀 검증 비교 리포트를 반환
    """
    data = run_regression_comparison(top_k=req.top_k)
    return APIResponse.ok(
        data=data,
        message="파이프라인 개선 전후 회귀 검증 비교가 완료되었습니다.",
    )
