"""
사내 규정 메타데이터 스키마(PolicyMetadata), REST API 요청 DTO,
그리고 LLM의 구조화된 출력(CitedAnswerOutput) 스키마를 정의
"""

# ── 외부 라이브러리 : Pydantic ─────────────────────────────
# BaseModel : 데이터 구조를 클래스로 정의하고 타입·값 범위 검증을 자동 수행
# Field : 각 필드의 기본값(default), 허용 범위(ge/le), 설명(description)을 지정
from pydantic import BaseModel, Field


"""
[스키마 역할 분류]
1. DB 저장용 꼬리표    ──▶ PolicyMetadata (PGVector JSONB 컬럼에 저장)
2. API 요청서 (DTO)   ──▶ ChunkPreviewRequest   (청킹 비교 실험 요청)
                    ──▶ IndexDocumentRequest  (문서 증분 인덱싱 요청)
                    ──▶ ChatbotAskRequest     (사내 규정 질문 요청)
3. AI 답변 출력 틀   ──▶ CitedAnswerOutput     (LLM with_structured_output 전용)
"""


# 1. DB 저장용 꼬리표
class PolicyMetadata(BaseModel) :
    """
    PGVector JSONB 컬럼(cmetadata)에 저장할 사내 규정 표준 메타데이터 스키마
    """
    doc_id : str = Field(
        description="원본 문서 고유 식별자 (예: hr_policy_2026)"
    )
    department : str = Field(
        description="소관 부서 (예: 인사팀, 정보보안팀)"
    )
    page : int = Field(
        default=1,
        description="원본 문서 페이지 번호"
    )
    chunk_index : int = Field(
        description="문서 내 청크 순번"
    )
    content_hash : str = Field(
        description="증분 인덱싱 판별을 위한 SHA-256 해시값"
    )


# 2. API 요청서 (DTO)
class ChunkPreviewRequest(BaseModel) :
    """
    청킹 사이즈 전략별 비교 실험 요청 스키마 (→ POST /v1/chatbot/chunks/preview)
    """
    file_path : str = Field(
        default="data/hr_policy.txt",
        description="대상 문서 경로"
    )
    small_chunk_size : int = Field(
        default=100,
        ge=50,
        le=1000,
        description="비교용 작은 청크 크기"
    )
    large_chunk_size : int = Field(
        default=500,
        ge=100,
        le=2000,
        description="비교용 큰 청크 크기"
    )
    chunk_overlap : int = Field(
        default=50,
        ge=0,
        le=500,
        description="청크 간 겹침(오버랩) 길이"
    )


class IndexDocumentRequest(BaseModel) :
    """
    사내 규정 문서 증분 인덱싱 요청 스키마 (→ POST /v1/chatbot/documents/index)
    """
    file_path : str = Field(
        default="data/hr_policy.txt",
        description="인덱싱할 문서 경로"
    )
    doc_id : str = Field(
        default="hr_policy_2026",
        description="문서 고유 식별자"
    )
    department : str = Field(
        default="인사팀",
        description="소관 부서명"
    )
    chunk_size : int = Field(
        default=500,
        ge=100,
        le=2000,
        description="청크 최대 글자 수"
    )
    chunk_overlap : int = Field(
        default=50,
        ge=0,
        le=500,
        description="청크 간 겹침(오버랩) 길이"
    )


class ChatbotAskRequest(BaseModel) :
    """
    사내 규정 질의응답 요청 스키마 (→ POST /v1/chatbot/ask)
    """
    question : str = Field(
        default="재택근무 코어타임은 몇 시부터 몇 시까지인가요?",
        description="사용자 질문"
    )
    department : str | None = Field(
        default="인사팀",
        description="부서 필터 (선택, None이면 전체 부서 대상 검색)"
    )
    top_k : int = Field(
        default=4,
        ge=1,
        le=10,
        description="검색해 올 최대 청크 개수"
    )
    score_threshold : float = Field(
        default=0.35,
        ge=0.0,
        le=1.0,
        description="최소 유사도 임계치 (이 값 미만인 문서는 제외)"
    )


# 3. AI 답변 출력 틀
class CitedAnswerOutput(BaseModel) :
    """
    LLM 모델 Structured Output 전용 응답 스키마 (→ generator.py)
    """
    answer : str = Field(
        description="제공된 문맥만을 근거로 작성된 답변 (문장 끝에 [1], [2] 인용 표기)"
    )
    cited_numbers : list[int] = Field(
        default_factory=list,
        description="실제 인용된 문맥 번호 배열"
    )
