"""
get_llm()과 get_embeddings()를 RAGAS 래퍼(LangchainLLMWrapper, LangchainEmbeddingsWrapper)로 연결하여
4대 핵심 지표(context_precision, context_recall, faithfulness, answer_relevancy)를 정량 측정하는 모듈
"""

# ── 파이썬 표준 라이브러리 ──────────────────────────────
# math: pandas 결과에 NaN(채점 실패 값)이 섞여 들어왔는지 판별할 때 사용 (→ _safe_score)
import math
# sys / types: ragas import 직전에 누락된 레거시 모듈을 임시 등록하는 호환성 패치용
import sys
import types
# Any: pandas Series 행(row) 타입 표기용
from typing import Any

# ── [호환성 패치] 반드시 ragas import 이전에 실행되어야 함 ──
# langchain-community 최신 버전에서 제거된 vertexai 모듈을 ragas 내부 코드가 참조할 때
# ModuleNotFoundError가 발생하지 않도록 빈 더미(stub) 모듈을 sys.modules에 미리 등록
if "langchain_community.chat_models.vertexai" not in sys.modules :
    _vertexai_stub = types.ModuleType("langchain_community.chat_models.vertexai")
    _vertexai_stub.ChatVertexAI = type("ChatVertexAI", (), {})  # type: ignore[attr-defined]
    sys.modules["langchain_community.chat_models.vertexai"] = _vertexai_stub

# ── 외부 라이브러리: HuggingFace datasets · RAGAS ───────
# Dataset: RAGAS evaluate()가 요구하는 표준 표(컬럼 기반) 데이터셋 형식
from datasets import Dataset
# evaluate: 데이터셋과 지표·채점용 LLM/임베딩을 받아 정량 평가를 수행하는 핵심 함수
from ragas import evaluate
# Langchain*Wrapper: LangChain 모델 객체를 RAGAS가 이해할 수 있는 인터페이스로 감싸주는 어댑터
from ragas.embeddings import LangchainEmbeddingsWrapper
from ragas.llms import LangchainLLMWrapper
# RAGAS 4대 핵심 지표 (검색 2종: precision/recall, 생성 2종: faithfulness/relevancy)
from ragas.metrics import (
    answer_relevancy,
    context_precision,
    context_recall,
    faithfulness,
)

# ── 프로젝트 내부 모듈 ───────────────────────────────────
from shared.core.vector_store import get_embeddings, get_llm  # 채점관용 임베딩·LLM 팩토리


"""
[RAGAS 정량 채점 작업 순서]
수집된 답안지 ──▶ [Dataset.from_dict] RAGAS 표준 컬럼 구조(question/contexts/answer/ground_truth)로 변환
                     ▼
                  [Langchain*Wrapper] get_llm()·get_embeddings()를 RAGAS 채점관 인터페이스로 포장
                     ▼
                  [ragas.evaluate] 4대 핵심 지표(precision, recall, faithfulness, relevancy) 자동 채점
                     ▼
                  [to_pandas & _safe_score] NaN 방어 + 소수점 4자리 정리 ──▶ 점수가 붙은 샘플 리스트 반환
"""


# 1. 안전 점수 추출기 (내부 보조 함수: None / NaN 방어)
def _safe_score(row : Any, key : str) -> float :
    """
    pandas 행에서 특정 지표 점수를 꺼내고,
    값이 None이거나 NaN(채점 실패)인 경우 JSON 직렬화 에러를 막기 위해 0.0으로 치환
    """
    raw = row.get(key, 0.0)
    if raw is None :
        return 0.0

    value = float(raw)
    if math.isnan(value) :
        return 0.0

    return round(value, 4)


# 2. RAGAS 4대 핵심 지표 정량 측정
def run_ragas_metrics(collected_samples : list[dict]) -> list[dict] :
    """
    수집된 평가 샘플에 대해 RAGAS 4대 핵심 지표를 측정하고
    원본 샘플에 점수를 덧붙인 리스트를 반환
    """
    # Step 1. 리스트[dict] 구조를 컬럼별 리스트로 재구성해 HuggingFace Dataset 생성
    ragas_dataset = Dataset.from_dict({
        "question": [sample["question"] for sample in collected_samples],
        "contexts": [sample["contexts"] for sample in collected_samples],
        "answer": [sample["answer"] for sample in collected_samples],
        "ground_truth": [sample["ground_truth"] for sample in collected_samples],
    })

    # Step 2. 프로젝트 공통 LLM·임베딩 모델을 RAGAS 채점관 래퍼로 감싸기
    # bypass_temperature / bypass_n: 추론형 모델(gpt-6-luna 등)은 temperature를 기본값(1)만 허용하고
    # n(다중 생성) 파라미터도 지원하지 않으므로, RAGAS가 채점 시 temperature=0.3 등을 강제로 덮어쓰지 않도록 설정
    # (미설정 시 모든 채점 호출이 400 에러 → raise_exceptions=False로 인해 전 지표가 0.0으로 기록됨)
    evaluator_llm = LangchainLLMWrapper(
        get_llm(),
        bypass_temperature=True,
        bypass_n=True,
    )
    evaluator_embeddings = LangchainEmbeddingsWrapper(get_embeddings())

    metrics = [
        context_precision,  # 검색 정밀도 (정답 관련 문서가 앞 순위에 왔는가)
        context_recall,     # 검색 재현율 (정답에 필요한 근거가 빠짐없이 검색되었는가)
        faithfulness,       # 충실성     (검색 문맥에 없는 말을 지어내지 않았는가)
        answer_relevancy,   # 답변 관련성 (질문 의도에 맞는 답변인가)
    ]

    # Step 3. RAGAS 평가 실행
    # raise_exceptions=False: 일부 문항 채점이 일시 실패해도 전체 평가가 중단되지 않게 설정
    eval_result = evaluate(
        dataset=ragas_dataset,
        metrics=metrics,
        llm=evaluator_llm,
        embeddings=evaluator_embeddings,
        raise_exceptions=False,
    )

    # Step 4. pandas DataFrame에서 문항별 점수를 꺼내 기존 샘플 딕셔너리에 병합(**sample)
    scores_df = eval_result.to_pandas()
    enriched_results : list[dict] = []

    for idx, sample in enumerate(collected_samples) :
        row = scores_df.iloc[idx]
        enriched_results.append({
            **sample,
            "context_precision": _safe_score(row, "context_precision"),
            "context_recall": _safe_score(row, "context_recall"),
            "faithfulness": _safe_score(row, "faithfulness"),
            "answer_relevancy": _safe_score(row, "answer_relevancy"),
        })

    return enriched_results
