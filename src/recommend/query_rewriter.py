"""
get_llm()을 사용해 고객의 현재 요청과 최근 쇼핑 활동 로그를 분석하고,
BM25용 키워드 질의와 PGVector용 서술형 질의로 이원화 변환(Query Rewrite)하는 모듈
"""

# ── LangChain: 프롬프트 템플릿 ───────────────────────────
# ChatPromptTemplate: system/human 메시지 틀을 만들고 {변수} 자리에 고객 요청·활동 로그를 끼워 넣는 도구
from langchain_core.prompts import ChatPromptTemplate

# ── 프로젝트 내부 모듈 ───────────────────────────────────
from shared.core.vector_store import get_llm                        # 답변을 만드는 AI 팩토리 함수
from recommend.schemas import RewrittenQueryOutput, UserActivityLog  # 이원화 출력 틀 / 고객 활동 로그 스키마


"""
[Query 이원화 작업 순서]
고객 요청 + 활동 로그 ──▶ [ChatPromptTemplate] 현재 요청·최근 검색어·클릭 상품·예산을 프롬프트에 주입
                             ▼
                          [prompt | structured_llm] AI가 RewrittenQueryOutput 틀로 3가지 생성
                             ├─▶ keyword_query  (BM25용: 모델코드·브랜드·스펙 단어)
                             ├─▶ semantic_query (PGVector용: 사용 시나리오 서술형 문장)
                             └─▶ intent_summary (리랭커에 전달할 핵심 구매 의도 1줄 요약)
"""


# 1. 시스템 프롬프트 (질의 이원화 작성 규칙)
REWRITE_PROMPT = """당신은 한국어 IT·가전 이커머스 검색 최적화 AI입니다.
고객의 [현재 요청]과 [최근 쇼핑 활동 로그]를 종합 분석하여 하이브리드 검색기에 투입할 최적의 이원화 질의를 생성하세요.

[작성 규칙]
1. keyword_query: BM25 검색기가 상품명과 스펙에서 정확히 매칭할 수 있도록 활동 로그에 등장한 모델코드(예: 16ZD90SP, GU605MV), 브랜드, 하드웨어 스펙(RTX4060, RTX4070, 32GB, 64GB, 1.19kg 등) 핵심 명사만 공백으로 구분해 작성하세요.
2. semantic_query: PGVector가 상품 설명 및 구매자 리뷰와 의미적으로 매칭할 수 있도록 고객이 원하는 사용 시나리오(예: 외부 미팅 백팩 휴대, 도커 컨테이너 구동, 저소음 코딩 등)를 서술형 문장으로 작성하세요.
"""


# 2. 활동 로그 기반 검색 질의 이원화 변환
def rewrite_query_from_activity(
    user_request : str,
    activity_log : UserActivityLog,
) -> RewrittenQueryOutput :
    """
    고객의 현재 요청과 최근 쇼핑 활동 로그를 종합해
    BM25용 키워드 질의, Vector용 서술형 질의, 구매 의도 요약을 생성해 반환
    """
    # Step 1. system(작성 규칙) + human(고객 요청 및 활동 로그 요약) 프롬프트 틀 구성
    prompt = ChatPromptTemplate.from_messages([
        ("system", REWRITE_PROMPT),
        (
            "human",
            "[현재 요청]: {user_request}\n"
            "[최근 검색어]: {recent_searches}\n"
            "[최근 클릭 상품]: {clicked_products}\n"
            "[관심 카테고리]: {preferred_category}\n"
            "[최대 예산]: {max_budget}원",
        ),
    ])

    # Step 2. LLM에 RewrittenQueryOutput 출력 틀을 강제하고 프롬프트와 파이프(|)로 연결
    structured_llm = get_llm().with_structured_output(RewrittenQueryOutput)
    chain = prompt | structured_llm

    # Step 3. 리스트는 쉼표 문자열로 합치고, 비어 있거나 None인 항목은 기본 문구로 채워 체인 실행
    return chain.invoke({
        "user_request": user_request,
        "recent_searches": ", ".join(activity_log.recent_searches) or "없음",
        "clicked_products": ", ".join(activity_log.clicked_products) or "없음",
        "preferred_category": activity_log.preferred_category or "전체",
        "max_budget": activity_log.max_budget or "제한 없음",
    })
