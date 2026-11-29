"""
검색된 문맥에 번호([1], [2])를 부여하고,
get_llm()의 with_structured_output(CitedAnswerOutput)을 통해
인라인 인용 및 검증된 출처 목록을 생성하는 RAG 답변 생성 모듈
"""

# ── LangChain: 문서 타입 · 프롬프트 템플릿 ───────────────
# Document: 검색된 청크의 본문(page_content)과 꼬리표(metadata)를 담는 표준 객체
from langchain_core.documents import Document
# ChatPromptTemplate: system/human 역할별 메시지 틀을 만들고 {context}, {question} 자리에 값을 끼워 넣는 도구
from langchain_core.prompts import ChatPromptTemplate

# ── 프로젝트 내부 모듈 ───────────────────────────────────
from shared.core.logger import get_logger               # 공통 로거 생성 함수
from shared.core.vector_store import get_llm            # 답변을 만드는 AI 팩토리 함수
from chatbot.retriever import retrieve_policy_chunks    # 부서 필터·유사도 임계치 기반 검색 함수
from chatbot.schemas import CitedAnswerOutput           # AI 답변을 고정된 구조(answer, cited_numbers)로 강제하는 스키마


logger = get_logger(__name__)


"""
[RAG 답변 생성 순서]
사용자 질문 ──▶ [retrieve_policy_chunks] 관련 규정 청크 검색 (0건이면 AI 호출 없이 즉시 종료)
                   ▼
                [_format_numbered_context] 검색된 조각에 [1], [2] 번호와 꼬리표 헤더 붙이기
                   ▼
                [prompt | structured_llm] 프롬프트 완성 → AI가 CitedAnswerOutput 틀로 답변 생성
                   ▼
                [출처 후처리 검증] AI가 말한 번호(cited_numbers)만 원본 메타데이터와 대조 ──▶ 최종 응답 반환
"""


# 1. 시스템 프롬프트 (AI 행동 지침)
# {context} 자리에는 아래에서 만든 번호 매겨진 참고 문맥 문자열이 자동으로 들어감
SYSTEM_PROMPT = """당신은 사내 규정을 안내하는 AI 어시스턴트입니다.
반드시 아래 제공된 [참고 규정 문맥]에 포함된 사실만을 근거로 답변하세요.

[작성 규칙]
1. 문맥에 근거가 전혀 없다면 추측하지 말고 answer에 "제공된 사내 규정에서 관련 내용을 찾을 수 없습니다."라고 작성하고 cited_numbers는 빈 리스트([])로 반환하세요.
2. 답변 문장 끝에는 반드시 근거가 된 문맥 번호(예: [1], [2])를 표기하세요.
3. 실제 인용한 문맥 번호만 cited_numbers에 정수로 포함하세요.

[참고 규정 문맥]
{context}
"""


# 2. 검색 문맥 번호 매기기 (내부 보조 함수)
def _format_numbered_context(docs : list[Document]) -> str :
    """
    검색된 Document 리스트에 [1], [2] 번호와 메타데이터 헤더를 붙여
    프롬프트의 {context}에 넣을 하나의 문자열로 정리해 반환
    """
    blocks : list[str] = []

    # start=1: 사람이 읽는 인용 번호에 맞춰 0이 아닌 1부터 시작 ([1], [2], ...)
    for idx, doc in enumerate(docs, start=1) :
        meta = doc.metadata
        header = (
            f"[{idx}] 문서ID: {meta.get('doc_id')} "
            f"| 부서: {meta.get('department')} "
            f"| 페이지: {meta.get('page')}p"
        )
        blocks.append(f"{header}\n{doc.page_content}")

    # 각 문서 블록 사이를 구분선(---)으로 띄워서 AI가 문맥 경계를 헷갈리지 않게 함
    return "\n\n---\n\n".join(blocks)


# 3. 사내 규정 질의응답 파이프라인 (검색 → 생성 → 출처 검증)
def ask_policy_chatbot(
    question : str,
    department : str | None = None,
    top_k : int = 4,
    score_threshold : float = 0.35,
) -> dict :
    """
    검색 → 문맥 주입 → LLM 구조화 생성 → 출처 후처리 검증을 순서대로 수행해 답변 반환
    """
    # Step 1. 관련 사내 규정 청크 검색
    docs = retrieve_policy_chunks(
        question=question,
        department=department,
        top_k=top_k,
        score_threshold=score_threshold,
    )

    # 검색 결과가 0건이면 LLM을 아예 호출하지 않고 즉시 반환 (API 비용 절약 + 환각 원천 차단)
    if not docs :
        return {
            "question": question,
            "answer": "제공된 사내 규정에서 관련 내용을 찾을 수 없습니다.",
            "citations": [],
            "retrieved_count": 0,
        }

    # Step 2. 프롬프트 템플릿 구성 (system: 규칙 + 참고 문맥 / human: 사용자 질문)
    prompt = ChatPromptTemplate.from_messages([
        ("system", SYSTEM_PROMPT),
        ("human", "{question}"),
    ])

    # Step 3. LLM에 출력 틀(CitedAnswerOutput)을 강제하고 파이프(|)로 체인 연결
    # prompt | structured_llm: "프롬프트가 완성된 결과를 그대로 structured_llm에 넘긴다"는 LCEL 문법
    structured_llm = get_llm().with_structured_output(CitedAnswerOutput)
    chain = prompt | structured_llm

    # Step 4. 체인 실행 → 일반 문자열이 아닌 CitedAnswerOutput 객체(result.answer, result.cited_numbers) 반환
    result : CitedAnswerOutput = chain.invoke({
        "context": _format_numbered_context(docs),
        "question": question,
    })

    # Step 5. 출처 후처리 검증
    # AI가 파일명이나 페이지를 지어내지 못하도록, AI가 밝힌 번호(cited_numbers)만 받아
    # 실제 검색된 docs에서 원본 메타데이터를 직접 꺼내 매핑
    citations : list[dict] = []
    for num in result.cited_numbers :
        # AI가 실수로 존재하지 않는 번호(예: 0 또는 99)를 넣었을 때 IndexError 방지
        if 1 <= num <= len(docs) :
            # 인용 번호는 1부터 시작하지만 파이썬 리스트 인덱스는 0부터 시작하므로 num - 1 사용
            meta = docs[num - 1].metadata
            citations.append({
                "ref_number": num,
                "doc_id": meta.get("doc_id"),
                "department": meta.get("department"),
                "page": meta.get("page"),
            })

    return {
        "question": question,
        "answer": result.answer,
        "citations": citations,
        "retrieved_count": len(docs),
    }
