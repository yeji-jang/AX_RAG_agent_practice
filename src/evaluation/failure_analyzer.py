"""
RAGAS로 측정된 4대 지표 조합을 우선순위대로 분석하여
실패 원인(검색 실패 / 환각 / 동문서답)을 자동 진단하고 엔지니어링 개선 처방전을 반환하는 모듈
"""

# ── 프로젝트 내부 모듈 ───────────────────────────────────
from evaluation.schemas import SampleEvaluationResult  # 문항별 점수 + 실패 유형 + 처방전 응답 스키마


"""
[실패 원인 자동 진단 우선순위]
4대 지표 점수 ──▶ 1순위: 검색 지표 미달? (context_recall 또는 context_precision < threshold)
                  ├─▶ Low Recall    ──▶ RETRIEVAL_FAILURE     (BM25 가중치 ↑ · 사전 필터링 처방)
                  └─▶ Low Precision ──▶ RETRIEVAL_FAILURE     (2단계 LLM Re-ranking 처방)
                     ▼ (검색 통과 시)
                  2순위: 충실성 미달? (faithfulness < threshold)
                  └─▶ Low Faithfulness ──▶ HALLUCINATION_FAILURE (프롬프트 근거 제한 · Structured Output 강화)
                     ▼ (환각 없음 시)
                  3순위: 관련성 미달? (answer_relevancy < threshold)
                  └─▶ Low Relevancy    ──▶ IRRELEVANT_ANSWER     (Query Rewrite · 추천 사유 가이드 개선)
                     ▼ (모두 통과 시)
                  4순위: 전체 기준 충족 ──▶ PASS
"""


# 1. 문항별 실패 원인 자동 진단 및 처방전 발급
def diagnose_sample_failure(
    scored_sample : dict,
    threshold : float = 0.7,
) -> SampleEvaluationResult :
    """
    검색 지표(precision, recall)와 생성 지표(faithfulness, relevancy)의 조합을 분석해
    가장 근본적인 실패 원인과 엔지니어링 개선 처방전을 도출해 반환
    """
    cp = scored_sample["context_precision"]
    cr = scored_sample["context_recall"]
    faith = scored_sample["faithfulness"]
    rel = scored_sample["answer_relevancy"]

    # 1순위. 검색(Retriever) 단계 점검
    # 검색이 실패하면 LLM이 아무리 똑똑해도 정답을 낼 수 없으므로 검색 지표를 가장 먼저 진단
    if cr < threshold or cp < threshold :
        failure_type = "RETRIEVAL_FAILURE"

        if cr < threshold :
            prescription = (
                "정답 상품이 1차 검색에서 누락되었습니다(Low Recall). "
                "모델코드(예: 16ZD90SP-KR0193) 매칭을 위해 BM25 가중치를 높이거나 카테고리·예산 Pre-filtering을 적용하세요."
            )
        else :
            prescription = (
                "정답 상품은 검색되었으나 파생 모델들에 밀려 하위 순위에 있습니다(Low Precision). "
                "2단계 Re-ranking을 활성화하여 세부 스펙 적합도 순으로 재정렬하세요."
            )

    # 2순위. 생성 충실성(Faithfulness) 점검 — 검색은 성공했는데 문맥에 없는 말을 지어낸 경우
    elif faith < threshold :
        failure_type = "HALLUCINATION_FAILURE"
        prescription = (
            "검색된 문맥은 우수하나 LLM이 문맥에 없는 스펙이나 가격을 지어냈습니다(Low Faithfulness). "
            "시스템 프롬프트의 근거 제한 규칙과 Structured Output 스키마 제약을 강화하세요."
        )

    # 3순위. 답변 관련성(Answer Relevancy) 점검 — 환각은 없지만 질문 핵심과 엇나간 경우
    elif rel < threshold :
        failure_type = "IRRELEVANT_ANSWER"
        prescription = (
            "환각은 없으나 질문의 핵심 요구사항에서 벗어난 답변입니다(Low Relevancy). "
            "고객 활동 로그 기반 Query Rewrite 프롬프트와 추천 사유 생성 가이드를 개선하세요."
        )

    # 4순위. 4대 지표 모두 목표 임계치(threshold) 이상 충족
    else :
        failure_type = "PASS"
        prescription = "검색 및 생성 품질이 모두 목표 기준치를 충족합니다."

    return SampleEvaluationResult(
        question_id=scored_sample["question_id"],
        query_type=scored_sample["query_type"],
        question=scored_sample["question"],
        answer=scored_sample["answer"],
        context_precision=cp,
        context_recall=cr,
        faithfulness=faith,
        answer_relevancy=rel,
        failure_type=failure_type,
        prescription=prescription,
    )
