"""
korean_products.json에 실제로 수록된 모델(16ZD90SP-KR0193, 27UQ850V-KR0002, TS4-US-AMZ-KR0008 등)을
타겟으로 하는 Golden QA 평가셋을 생성·로드하고,
선택된 파이프라인(vector_only vs hybrid_rerank)을 실행해 RAGAS 평가 입력 데이터를 수집하는 모듈
"""

# ── 파이썬 표준 라이브러리 ──────────────────────────────
# json: Golden QA 평가셋을 JSON 파일로 저장(dumps)·로드(loads)할 때 사용
import json
# Path: 평가셋 파일 경로를 객체로 다루고 부모 폴더 생성·존재 확인을 수행
from pathlib import Path

# ── LangChain: 프롬프트 템플릿 · 문자열 출력 파서 ────────
# StrOutputParser: LLM 응답 객체(AIMessage)에서 순수 문자열(str)만 꺼내는 파서 (→ vector_only 모드)
from langchain_core.output_parsers import StrOutputParser
# ChatPromptTemplate: 단일 문자열 프롬프트 템플릿 생성 (→ vector_only 모드)
from langchain_core.prompts import ChatPromptTemplate

# ── 프로젝트 내부 모듈 ───────────────────────────────────
from shared.core.vector_store import get_llm                    # Baseline 답변 생성용 LLM 팩토리
from evaluation.schemas import EvalQAItem                       # Golden QA 단일 문항 스키마
from recommend.hybrid_rrf import (                              # 하이브리드 RRF 검색 / 순수 벡터 검색
    hybrid_rrf_search,
    search_vector_catalog,
)
from recommend.query_rewriter import rewrite_query_from_activity  # 활동 로그 기반 질의 이원화
from recommend.reranker import rerank_and_compress_candidates     # LLM 후보 리랭킹·스펙 압축
from recommend.schemas import UserActivityLog                     # 고객 활동 로그 스키마


# Golden QA 평가셋이 저장될 파일 경로
EVAL_DATASET_PATH = Path("data/eval_golden_dataset.json")

# korean_products.json 실데이터와 100% 매칭되는 기본 Golden QA 평가셋 (3가지 질의 유형)
# 1) exact_keyword: 정확한 모델코드 매칭 능력 테스트
# 2) single_hop:    단일 카테고리 + 예산 조건 필터링 테스트
# 3) multi_hop:     복합 사용 목적 + 스펙 추론 능력 테스트
DEFAULT_GOLDEN_QA : list[dict] = [
    {
        "question_id": "QA-001",
        "query_type": "exact_keyword",
        "question": "모델코드 16ZD90SP-KR0193 노트북의 정확한 무게, GPU, RAM 용량과 가격을 알려줘",
        "ground_truth": "LG전자 그램 프로 16 (모델코드 16ZD90SP-KR0193, 상품코드 SKU-0193-16ZD90SP)은 무게 1.19kg, 코어 울트라7, RTX4070 8GB, 64GB RAM, 512GB NVMe 스펙을 갖추고 있으며 가격은 1,500,000원이다.",
        "category": "노트북",
        "max_budget": 1800000,
        "activity_keywords": ["16ZD90SP-KR0193", "그램 프로 16 64GB"],
    },
    {
        "question_id": "QA-002",
        "query_type": "single_hop",
        "question": "50만원 이하 예산으로 맥북 연결 및 KVM 스위치, 피벗 스탠드가 지원되는 LG 27인치 4K 모니터 추천해줘",
        "ground_truth": "LG전자 울트라파인 4K UHD (모델코드 27UQ850V-KR0002, 가격 460,000원) 또는 27UQ850V-KR0058 (가격 350,000원) 모델이 27인치 4K IPS Black 패널과 피벗/엘리베이션 스탠드를 지원하여 적합하다.",
        "category": "모니터",
        "max_budget": 500000,
        "activity_keywords": ["27UQ850V-KR0002", "27인치 4K 피벗 모니터"],
    },
    {
        "question_id": "QA-003",
        "query_type": "multi_hop",
        "question": "노트북에 케이블 하나만 꽂아서 듀얼 모니터와 유선랜을 연결할 18포트 확장 칼디짓 TS4 도킹스테이션 추천해줘",
        "ground_truth": "칼디짓 TS4 썬더볼트4 독 라인업(예: TS4-US-AMZ-KR0032, TS4-US-AMZ-KR0064 등)은 18포트 확장, 썬더볼트4/USB4 40Gbps, 90W~98W PD 충전 및 듀얼 4K 60Hz 출력을 지원하여 케이블 하나로 모든 주변기기를 연결할 수 있다.",
        "category": "도킹스테이션",
        "max_budget": 450000,
        "activity_keywords": ["TS4-US-AMZ", "칼디짓 TS4 18포트"],
    },
]


"""
[평가 답안지 수집 작업 순서]
Golden QA 파일 ──▶ [load_or_create_golden_dataset] 평가 문항 3건 로드 (없으면 초기 JSON 자동 생성)
                      ▼
                   [collect_pipeline_outputs] 각 문항을 선택한 파이프라인에 통과시켜 답안지 수집
                      ├─▶ vector_only   (Baseline): 순수 벡터 검색 → 단순 LLM 답변
                      └─▶ hybrid_rerank (Improved): 질의 이원화 → 하이브리드 RRF → LLM 리랭킹
                      ▼
                   [RAGAS 입력 dict 리스트] question / contexts / answer / ground_truth 반환
"""


# 1. Golden QA 평가셋 로드 (최초 실행 시 자동 생성)
def load_or_create_golden_dataset() -> list[EvalQAItem] :
    """
    Golden QA 데이터셋 JSON 파일을 로드하거나, 파일이 없으면 기본 평가셋으로 초기 생성해 반환
    """
    EVAL_DATASET_PATH.parent.mkdir(exist_ok=True)

    # ensure_ascii=False: 한글이 \uXXXX로 깨지지 않고 읽기 쉬운 한글 그대로 JSON 파일에 저장됨
    if not EVAL_DATASET_PATH.exists() :
        EVAL_DATASET_PATH.write_text(
            json.dumps(DEFAULT_GOLDEN_QA, ensure_ascii=False, indent=2),
            encoding="utf-8",
        )

    raw_list : list[dict] = json.loads(EVAL_DATASET_PATH.read_text(encoding="utf-8"))

    # **item: 딕셔너리의 키=값을 EvalQAItem(...)의 키워드 인자로 펼쳐서 검증·변환
    return [EvalQAItem(**item) for item in raw_list]


# 2. 파이프라인 실행 및 RAGAS 채점용 답안지 수집
def collect_pipeline_outputs(
    pipeline_mode : str,
    top_k : int = 3,
) -> list[dict] :
    """
    평가셋의 각 질문을 지정된 파이프라인(vector_only / hybrid_rerank)에 통과시켜
    검색된 문맥(contexts)과 생성된 답변(answer)을 수집해 반환
    """
    qa_items = load_or_create_golden_dataset()
    collected : list[dict] = []
    llm = get_llm()

    for item in qa_items :
        if pipeline_mode == "vector_only" :
            # [Baseline] 활동 로그 변환·BM25·필터·리랭킹 없이 순수 Vector 검색만 수행
            # (1,000개 중 비슷한 파생 모델코드 구분이나 예산 제한에 취약한 기준선)
            vec_hits = search_vector_catalog(
                query=item.question,
                top_k=top_k,
            )
            contexts = [doc.page_content for doc, _ in vec_hits]

            prompt = ChatPromptTemplate.from_template(
                "아래 [상품 문맥]만 참고하여 질문에 답변하세요.\n\n"
                "[상품 문맥]\n{context}\n\n"
                "[질문]: {question}"
            )
            # prompt | llm | StrOutputParser(): 프롬프트 → LLM → 순수 문자열 추출까지 한 번에 연결
            chain = prompt | llm | StrOutputParser()
            answer = chain.invoke({
                "context": "\n\n".join(contexts) if contexts else "검색 결과 없음",
                "question": item.question,
            })
        else :
            # [Improved] 활동 로그 Query Rewrite + BM25/Vector 하이브리드 RRF + 메타데이터 필터 + LLM 리랭킹
            log = UserActivityLog(
                recent_searches=item.activity_keywords,
                clicked_products=[],
                preferred_category=item.category,
                max_budget=item.max_budget,
            )
            rewritten = rewrite_query_from_activity(
                user_request=item.question,
                activity_log=log,
            )
            candidates = hybrid_rrf_search(
                keyword_query=rewritten.keyword_query,
                semantic_query=rewritten.semantic_query,
                bm25_weight=0.6,
                vector_weight=0.4,
                top_k=top_k * 2,
                category=log.preferred_category,
                max_budget=log.max_budget,
            )
            reranked = rerank_and_compress_candidates(
                user_request=item.question,
                intent_summary=rewritten.intent_summary,
                hybrid_candidates=candidates,
                top_k=top_k,
            )

            # 답변은 리랭커가 고른 상품으로 만들어지므로, 채점용 문맥도 "실제로 선택된 상품"의 문서로 맞춰야 함
            # (단순히 candidates[:top_k]를 쓰면 리랭커가 4~6위 후보를 골랐을 때 답변 근거가 문맥에서 빠져
            #  faithfulness가 부당하게 낮게 측정되고, 실행할 때마다 점수가 크게 흔들림)
            doc_by_pid = {cand["document"].metadata.get("product_id"): cand["document"] for cand in candidates}
            contexts = [doc_by_pid[rec["product_id"]].page_content for rec in reranked if rec["product_id"] in doc_by_pid]
            answer = (
                "\n".join(
                    f"- {rec['title']} (모델코드: {rec['model_code']}, 가격: {rec['price']:,}원): "
                    f"{rec['compressed_spec']} / 추천사유: {rec['recommend_reason']}"
                    for rec in reranked
                )
                or "조건에 맞는 추천 상품이 없습니다."
            )

        # RAGAS는 contexts가 비어 있으면 에러가 나므로, 검색 결과가 없을 때 대체 문자열 1건을 넣어 방어
        collected.append({
            "question_id": item.question_id,
            "query_type": item.query_type,
            "question": item.question,
            "contexts": contexts if contexts else ["검색된 문맥 없음"],
            "answer": answer,
            "ground_truth": item.ground_truth,
        })

    return collected
