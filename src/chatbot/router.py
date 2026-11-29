"""
/v1/chatbot/... 프리픽스를 사용하는 사내 규정 챗봇 REST API 라우터
(외부 HTTP 요청을 받아 각 서비스 함수를 호출하고 표준 APIResponse로 감싸 반환)
"""

# ── 외부 라이브러리: FastAPI ──────────────────────────────
# APIRouter: 도메인별 API 경로(/v1/chatbot/...)를 한데 묶어 main.py에 등록하기 위한 라우터
from fastapi import APIRouter

# ── 프로젝트 내부 모듈 ───────────────────────────────────
from shared.core.schemas import APIResponse         # 모든 응답을 통일된 JSON 형식으로 감싸는 표준 응답 스키마
from chatbot.chunker import preview_chunking        # 청킹 크기별 비교 실험 함수
from chatbot.indexer import index_policy_document   # SHA-256 해시 기반 PGVector 증분 인덱싱 함수
from chatbot.generator import ask_policy_chatbot    # 검색 → LLM 구조화 생성 → 출처 검증 파이프라인 함수
from chatbot.schemas import (                       # 각 엔드포인트의 입력값을 검증하는 요청 DTO
    ChatbotAskRequest,
    ChunkPreviewRequest,
    IndexDocumentRequest,
)


# 이 파일에 등록되는 모든 API 경로 앞에 자동으로 "/v1/chatbot"이 붙고,
# Swagger UI(/docs)에서는 "[실습 1] 사내 규정 챗봇" 그룹 아래에 묶여 표시됨
router = APIRouter(
    prefix="/v1/chatbot",
    tags=["[실습 1] 사내 규정 챗봇"],
)


"""
[API 엔드포인트 구조]
1. POST /v1/chatbot/chunks/preview   ──▶ [chunker.py]   청킹 전략 비교 실험
2. POST /v1/chatbot/documents/index  ──▶ [indexer.py]   문서 청킹 + 해시 기반 증분 적재
3. POST /v1/chatbot/ask              ──▶ [generator.py] 부서 필터 검색 + 출처 표기 답변 생성
"""


# 1. 청킹 전략 비교 실험 API
@router.post("/chunks/preview", response_model=APIResponse[dict])
def preview_chunks_endpoint(req : ChunkPreviewRequest) -> APIResponse[dict] :
    """
    청킹 사이즈 전략별(small vs large) 분할 결과를 비교해 반환
    """
    data = preview_chunking(
        file_path=req.file_path,
        small_size=req.small_chunk_size,
        large_size=req.large_chunk_size,
        overlap=req.chunk_overlap,
    )
    return APIResponse.ok(
        data=data,
        message="청킹 전략 비교 실험이 완료되었습니다.",
    )


# 2. 사내 규정 문서 증분 인덱싱 API
@router.post("/documents/index", response_model=APIResponse[dict])
def index_document_endpoint(req : IndexDocumentRequest) -> APIResponse[dict] :
    """
    문서를 청킹하고 SHA-256 해시 기반으로 PGVector에 증분 적재한 결과를 반환
    """
    data = index_policy_document(
        file_path=req.file_path,
        doc_id=req.doc_id,
        department=req.department,
        chunk_size=req.chunk_size,
        chunk_overlap=req.chunk_overlap,
    )
    return APIResponse.ok(
        data=data,
        message="사내 규정 문서 증분 인덱싱이 완료되었습니다.",
    )


# 3. 사내 규정 질의응답 API
@router.post("/ask", response_model=APIResponse[dict])
def ask_chatbot_endpoint(req : ChatbotAskRequest) -> APIResponse[dict] :
    """
    부서 필터링 검색과 출처 표기 검증을 거쳐 생성한 사내 규정 답변을 반환
    """
    data = ask_policy_chatbot(
        question=req.question,
        department=req.department,
        top_k=req.top_k,
        score_threshold=req.score_threshold,
    )
    return APIResponse.ok(
        data=data,
        message="사내 규정 질의응답 생성이 완료되었습니다.",
    )
