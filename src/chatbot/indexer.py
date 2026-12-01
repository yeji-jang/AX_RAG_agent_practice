"""
PGVector에 저장된 기존 content_hash를 조회하여
신규 또는 수정된 청크만 임베딩 및 적재(증분 갱신)하는 모듈
"""

# ── 프로젝트 내부 모듈 ───────────────────────────────────
from shared.core.config import settings                                     # 컬렉션 이름 등 .env 설정값
from shared.core.logger import get_logger                                   # 공통 로거 생성 함수
from shared.core.vector_store import get_raw_db_connection, get_vector_store  # DB 직통 연결(SQL) / 벡터 창고
from chatbot.chunker import split_and_enrich                                # 문서 분할 + 메타데이터·해시 부착 함수


logger = get_logger(__name__)


"""
[증분 인덱싱 작업 순서]
문서 파일 ──▶ [split_and_enrich] 문서 분할 + 조각별 SHA-256 해시 생성
                 ▼
              [_fetch_existing_hashes] DB에서 이미 저장된 해시 목록 조회 (← get_raw_db_connection)
                 ▼
              [해시 대조] DB에 없는 신규·수정 청크만 선별 (기존 청크는 스킵 → 임베딩 비용 절약)
                 ▼
              [get_vector_store] 신규 청크만 임베딩 변환 후 PGVector에 적재 ──▶ 적재 통계 반환
"""


# 1. 기존 해시 조회 (내부 보조 함수: DB 직통 SQL)
def _fetch_existing_hashes(doc_id : str) -> set[str] :
    """
    PGVector 내부 테이블을 직접 SQL로 조회해,
    현재 컬렉션과 doc_id에 이미 적재된 content_hash 집합(set)을 반환
    """
    # langchain_pg_embedding(임베딩·메타데이터 테이블)과 langchain_pg_collection(컬렉션 이름 테이블)을 JOIN
    # e.cmetadata->>'키': PostgreSQL JSONB 컬럼에서 해당 키의 값을 문자열(text)로 꺼내는 연산자
    # %s: SQL 인젝션을 막기 위해 값을 직접 이어 붙이지 않고 파라미터로 안전하게 바인딩하는 자리표시자
    query = """
        SELECT e.cmetadata->>'content_hash'
        FROM langchain_pg_embedding e
        JOIN langchain_pg_collection c ON e.collection_id = c.uuid
        WHERE c.name = %s AND e.cmetadata->>'doc_id' = %s
    """

    # 중복 없이 O(1) 속도로 포함 여부(in)를 확인하기 위해 list 대신 set 사용
    existing : set[str] = set()

    try :
        # with 구문: 블록이 끝나면 DB 연결(conn)과 커서(cur)를 자동으로 정리(close)
        with get_raw_db_connection() as conn :
            with conn.cursor() as cur :
                cur.execute(query, (settings.CHATBOT_COLLECTION, doc_id))
                # fetchall() 결과는 [(해시1,), (해시2,), ...] 형태의 튜플 리스트 → None 제외하고 첫 번째 값만 추출
                existing = {row[0] for row in cur.fetchall() if row[0]}
    except Exception as exc :
        # 최초 실행으로 아직 테이블이 없거나 조회 실패 시, 전체를 신규로 처리하도록 빈 set 유지
        logger.debug("기존 해시 조회 스킵: %s", exc)

    return existing


# 2. 사내 규정 문서 증분 인덱싱
def index_policy_document(
    file_path : str,
    doc_id : str,
    department : str,
    chunk_size : int = 500,
    chunk_overlap : int = 50,
) -> dict :
    """
    SHA-256 해시 대조를 통해 변경되거나 새로 추가된 청크만 PGVector에 증분 인덱싱
    """
    # Step 1. 문서를 청킹하고 각 청크에 메타데이터(content_hash 포함)를 주입
    chunks = split_and_enrich(
        file_path=file_path,
        doc_id=doc_id,
        department=department,
        chunk_size=chunk_size,
        chunk_overlap=chunk_overlap,
    )

    # Step 2. DB에 이미 저장되어 있는 이 문서의 해시 목록을 조회
    existing_hashes = _fetch_existing_hashes(doc_id)

    # Step 3. DB에 없는 해시를 가진 신규·수정 청크만 필터링
    new_chunks = [
        chunk
        for chunk in chunks
        if chunk.metadata["content_hash"] not in existing_hashes
    ]
    skipped_count = len(chunks) - len(new_chunks)

    # Step 4. 신규 청크가 있을 때만 벡터 스토어에 임베딩 및 적재
    if new_chunks :
        vector_store = get_vector_store(settings.CHATBOT_COLLECTION)

        # 청크마다 추적이 쉬운 고유 ID 생성 (예: hr_policy_2026_0_a1b2c3d4)
        custom_ids = [
            f"{doc_id}_{chunk.metadata['chunk_index']}_{chunk.metadata['content_hash'][:8]}"
            for chunk in new_chunks
        ]

        # add_documents 호출 시 내부적으로 get_embeddings()가 자동 실행되어 벡터로 저장됨
        vector_store.add_documents(new_chunks, ids=custom_ids)
        logger.info(
            "[%s] 신규 청크 %d건 적재 완료 (스킵: %d건)",
            doc_id,
            len(new_chunks),
            skipped_count,
        )
    else :
        # 2차 호출처럼 모든 청크의 해시가 이미 DB에 있으면 임베딩 API를 호출하지 않고 전부 스킵
        logger.info(
            "[%s] 변경된 청크 없음 → 임베딩 생략 (전체 %d건 스킵)",
            doc_id,
            skipped_count,
        )

    return {
        "doc_id": doc_id,
        "department": department,
        "total_chunks": len(chunks),
        "inserted_chunks": len(new_chunks),
        "skipped_chunks": skipped_count,
    }
