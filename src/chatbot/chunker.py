"""
문서를 로딩하고 청킹 파라미터(chunk_size, chunk_overlap)에 따른 분할 결과를 비교하며,
각 청크에 표준 메타데이터(PolicyMetadata)와 SHA-256 해시를 부여하는 모듈
"""

# ── 파이썬 표준 라이브러리 ──────────────────────────────
# hashlib: 텍스트 내용을 고유한 64자리 해시값(SHA-256)으로 변환할 때 사용 (→ compute_sha256)
import hashlib
# Path: 파일 경로를 객체로 다루어 존재 여부·확장자 등을 안전하게 확인 (→ load_document)
from pathlib import Path

# ── LangChain: 문서 로더 · 텍스트 분할기 · 공통 문서 타입 ──
# PyPDFLoader / TextLoader: .pdf 또는 .txt 파일을 LangChain Document 객체 리스트로 읽어 옴 (→ load_document)
from langchain_community.document_loaders import PyPDFLoader, TextLoader
# Document: 본문(page_content)과 꼬리표(metadata)를 함께 담는 LangChain 표준 문서 객체
from langchain_core.documents import Document
# RecursiveCharacterTextSplitter: 문단 → 줄 → 문장 → 단어 순으로 자연스럽게 텍스트를 자르는 분할기
from langchain_text_splitters import RecursiveCharacterTextSplitter

# ── 프로젝트 내부 모듈 ───────────────────────────────────
from shared.core.exceptions import NotFoundException    # 파일이 없을 때 404 비즈니스 예외 발생
from shared.core.logger import get_logger               # 공통 로거 생성 함수
from chatbot.schemas import PolicyMetadata              # PGVector JSONB에 넣을 표준 꼬리표 스키마


logger = get_logger(__name__)

# 텍스트를 자를 때 우선적으로 시도할 구분자 순서 (큰 단위 → 작은 단위)
# 1) 빈 줄(문단) → 2) 줄바꿈 → 3) 마침표+공백(문장) → 4) 띄어쓰기(단어) → 5) 글자 단위
DEFAULT_SEPARATORS : list[str] = ["\n\n", "\n", ". ", " ", ""]


"""
[청킹 작업 순서]
파일 경로 ──▶ [load_document] .pdf / .txt 파일 읽기 (없으면 404 예외)
                 ▼
              [RecursiveCharacterTextSplitter] 문단·문장 단위로 적당한 크기로 분할
                 ▼
              [compute_sha256] 각 조각 본문의 고유 지문(해시) 생성
                 ▼
              [PolicyMetadata] 문서ID·부서·페이지·순번·해시 꼬리표 부착 ──▶ list[Document]
"""


# 1. 텍스트 지문(SHA-256) 생성기
def compute_sha256(text : str) -> str :
    """
    텍스트를 UTF-8 바이트로 인코딩한 뒤 64자리 SHA-256 16진수 해시 문자열로 반환
    (내용이 1글자라도 바뀌면 해시값이 달라져 중복·수정 여부를 판별할 수 있음)
    """
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


# 2. 문서 파일 로더
def load_document(file_path : str) -> list[Document] :
    """
    파일 존재 여부를 확인한 뒤 확장자에 맞는 로더로 문서를 읽어 반환
    """
    path = Path(file_path)

    # 파일이 없으면 전역 예외 처리기(exception_handlers.py)가 404 JSON 응답을 만들도록 예외 발생
    if not path.exists() :
        raise NotFoundException(f"지정한 문서 파일을 찾을 수 없습니다: {file_path}")

    # 확장자를 소문자로 통일해 비교 (.PDF도 정상 처리)
    if path.suffix.lower() == ".pdf" :
        loader = PyPDFLoader(str(path))
    else :
        loader = TextLoader(str(path), encoding="utf-8")

    return loader.load()


# 3. 청킹 전략 비교 실험
def preview_chunking(
    file_path : str,
    small_size : int,
    large_size : int,
    overlap : int,
) -> dict :
    """
    작은 청크 크기 vs 큰 청크 크기 두 가지 전략으로 분할 결과를 비교해 반환
    (실제 DB 저장 없이 청킹 품질을 눈으로 확인하는 실험용 함수)
    """
    raw_docs = load_document(file_path)

    # 작은 청크는 overlap이 청크 크기보다 과도하게 커지지 않도록 최대 20자로 제한
    small_splitter = RecursiveCharacterTextSplitter(
        chunk_size=small_size,
        chunk_overlap=min(20, overlap),
        separators=DEFAULT_SEPARATORS,
    )
    small_chunks = small_splitter.split_documents(raw_docs)

    large_splitter = RecursiveCharacterTextSplitter(
        chunk_size=large_size,
        chunk_overlap=overlap,
        separators=DEFAULT_SEPARATORS,
    )
    large_chunks = large_splitter.split_documents(raw_docs)

    return {
        "small_strategy": {
            "chunk_size": small_size,
            "count": len(small_chunks),
            "sample": small_chunks[0].page_content if small_chunks else "",
        },
        "large_strategy": {
            "chunk_size": large_size,
            "count": len(large_chunks),
            "sample": large_chunks[0].page_content if large_chunks else "",
        },
    }


# 4. 문서 분할 + 꼬리표(메타데이터) 부착
def split_and_enrich(
    file_path : str,
    doc_id : str,
    department : str,
    chunk_size : int,
    chunk_overlap : int,
) -> list[Document] :
    """
    문서를 재귀적으로 청킹하고 각 청크에 표준 메타데이터(PolicyMetadata)를 주입해 반환
    """
    raw_docs = load_document(file_path)

    splitter = RecursiveCharacterTextSplitter(
        chunk_size=chunk_size,
        chunk_overlap=chunk_overlap,
        separators=DEFAULT_SEPARATORS,
    )
    chunks = splitter.split_documents(raw_docs)

    enriched : list[Document] = []

    for idx, chunk in enumerate(chunks) :
        # 앞뒤 공백·줄바꿈을 제거하고, 내용이 비어 있는 청크는 건너뜀
        text = chunk.page_content.strip()
        if not text :
            continue

        # PyPDFLoader는 페이지를 0부터 세고, TextLoader는 page 키가 없으므로 기본값 0에 +1을 더해 1페이지부터 표기
        meta = PolicyMetadata(
            doc_id=doc_id,
            department=department,
            page=chunk.metadata.get("page", 0) + 1,
            chunk_index=idx,
            content_hash=compute_sha256(text),
        )

        # Pydantic 모델을 일반 dict로 변환(model_dump)해 LangChain Document의 metadata에 담아 추가
        enriched.append(
            Document(
                page_content=text,
                metadata=meta.model_dump(),
            )
        )

    return enriched
