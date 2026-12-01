"""
단일 파이프라인의 RAGAS 종합 평가를 수행하고,
Baseline(vector_only) 대비 Improved(hybrid_rerank) 파이프라인의 RAGAS 점수를 나란히 측정해
개선 폭(Δ)과 회귀 통과 여부를 증명하는 회귀 검증 서비스 모듈
"""

# ── 프로젝트 내부 모듈 ───────────────────────────────────
from evaluation.dataset_builder import collect_pipeline_outputs   # 파이프라인별 답안지 수집 함수
from evaluation.failure_analyzer import diagnose_sample_failure   # 문항별 실패 원인 진단·처방전 함수
from evaluation.metrics_runner import run_ragas_metrics           # RAGAS 4대 지표 정량 채점 함수


"""
[평가 & 회귀 검증 작업 순서]
1) 단일 평가 (evaluate_single_pipeline)
   파이프라인 지정 ──▶ [collect_pipeline_outputs] 답안지 수집
                          ▼
                       [run_ragas_metrics] 4대 지표 채점
                          ▼
                       [diagnose_sample_failure + _summarize_averages] 평균 점수 + 문항별 오답노트 반환

2) A/B 회귀 비교 (run_regression_comparison)
   Baseline(vector_only) 채점 평균  ┐
                                    ├──▶ improvement_delta (Improved - Baseline) 계산
   Improved(hybrid_rerank) 채점 평균┘      ▼
                                    4대 지표 모두 하락폭 -0.1 이내면 regression_passed = True!
"""


# 회귀 허용 오차
# Golden QA가 3문항뿐이고 채점관이 LLM이라, 동일 파이프라인을 재실행해도 지표가 ±0.05 안팎으로 흔들림
# (실측: hybrid_rerank faithfulness 0.84 ~ 0.91). -0.02는 이 노이즈보다 작아 통과 여부가 실행마다 바뀌므로,
# 노이즈는 흡수하되 실제 퇴보(예: 버그로 인한 -0.36 하락)는 확실히 잡아내는 -0.1로 설정
REGRESSION_TOLERANCE : float = -0.1


# 1. 4대 지표 평균 집계기 (내부 보조 함수)
def _summarize_averages(results : list[dict]) -> dict[str, float] :
    """
    채점 완료된 샘플 리스트에서 4대 핵심 지표의 평균 점수를 소수점 4자리로 계산해 반환
    """
    # 결과가 비어 있어 len(results)가 0일 때 ZeroDivisionError(0으로 나누기)를 막기 위해 or 1 방어
    count = len(results) or 1

    return {
        "context_precision": round(sum(r["context_precision"] for r in results) / count, 4),
        "context_recall": round(sum(r["context_recall"] for r in results) / count, 4),
        "faithfulness": round(sum(r["faithfulness"] for r in results) / count, 4),
        "answer_relevancy": round(sum(r["answer_relevancy"] for r in results) / count, 4),
    }


# 2. 단일 파이프라인 종합 평가 + 실패 진단
def evaluate_single_pipeline(
    pipeline_mode : str,
    threshold : float = 0.7,
) -> dict :
    """
    지정된 단일 파이프라인의 답안을 수집해 RAGAS 4대 지표를 채점하고,
    평균 점수 및 문항별 실패 원인 진단 리포트를 반환
    """
    # Step 1. Golden QA 문항을 해당 파이프라인에 통과시켜 답안지 수집
    samples = collect_pipeline_outputs(pipeline_mode=pipeline_mode)

    # Step 2. RAGAS 채점관으로 4대 핵심 지표 점수 측정
    scored = run_ragas_metrics(samples)

    # Step 3. 각 문항의 점수를 기준치(threshold)와 비교해 실패 유형·처방전 도출 후 dict로 직렬화
    diagnosed = [
        diagnose_sample_failure(sample, threshold=threshold).model_dump()
        for sample in scored
    ]

    return {
        "pipeline_mode": pipeline_mode,
        "average_metrics": _summarize_averages(scored),
        "sample_details": diagnosed,
    }


# 3. Baseline vs Improved 회귀 비교 검증
def run_regression_comparison(top_k : int = 3) -> dict :
    """
    Baseline(vector_only) 대비 Improved(hybrid_rerank)의 4대 지표 평균과
    개선 폭(improvement_delta), 회귀 검증 통과 여부(regression_passed)를 비교 반환
    """
    # Step 1. 개선 전(Baseline)과 개선 후(Improved) 파이프라인으로 각각 답안지 수집
    base_samples = collect_pipeline_outputs(pipeline_mode="vector_only", top_k=top_k)
    hybrid_samples = collect_pipeline_outputs(pipeline_mode="hybrid_rerank", top_k=top_k)

    # Step 2. 두 답안지를 동일한 RAGAS 4대 지표로 각각 채점
    base_scored = run_ragas_metrics(base_samples)
    hybrid_scored = run_ragas_metrics(hybrid_samples)

    # Step 3. 파이프라인별 평균 점수 계산 및 개선 폭(Δ = Improved - Baseline) 산출
    base_avg = _summarize_averages(base_scored)
    hybrid_avg = _summarize_averages(hybrid_scored)

    improvement_delta = {
        metric: round(hybrid_avg[metric] - base_avg[metric], 4)
        for metric in base_avg
    }

    # Step 4. 회귀 통과 판정
    # 4대 지표 중 단 하나라도 허용 오차(REGRESSION_TOLERANCE)를 넘어 퇴보하면 False 반환
    regression_passed = all(
        delta >= REGRESSION_TOLERANCE
        for delta in improvement_delta.values()
    )

    return {
        "baseline_vector_only": base_avg,
        "improved_hybrid_rerank": hybrid_avg,
        "improvement_delta": improvement_delta,
        "regression_passed": regression_passed,
    }
