"""
1,000건 규모의 data/korean_products.json 파일을 읽어들여
이미 적재된 product_id는 건너뛰고, 신규 상품만 배치(Batch) 단위로 분할해 PGVector에 증분 적재하는 모듈
"""

# ── 파이썬 표준 라이브러리 ──────────────────────────────
# json: JSON 형식 문자열을 파이썬 list[dict]로 파싱할 때 사용 (→ sync_korean_products)
import json
# Path: 파일 존재 여부를 안전하게 확인하고 텍스트를 읽을 때 사용 (→ sync_korean_products)
from pathlib import Path

# ── LangChain: 공통 문서 타입 ────────────────────────────
# Document: 검색 대상 본문(page_content)과 꼬리표(metadata)를 담는 표준 객체 (→ _item_to_document)
from langchain_core.documents import Document

# ── 프로젝트 내부 모듈 ───────────────────────────────────
from shared.core.config import settings                                     # RECOMMEND_COLLECTION 등 .env 설정값
from shared.core.exceptions import NotFoundException                        # JSON 파일 미존재 시 404 비즈니스 예외
from shared.core.logger import get_logger                                   # 공통 로거 생성 함수
from shared.core.vector_store import get_raw_db_connection, get_vector_store  # DB 직통 연결(SQL) / 벡터 창고
from recommend.schemas import KoreanProductMetadata                         # 상품 표준 꼬리표 스키마


logger = get_logger(__name__)


"""
[상품 카탈로그 동기화 작업 순서]
JSON 파일 ──▶ [파일 존재 확인 & json.loads] 1,000건 상품 dict 리스트 로드
                 ▼
              [_fetch_existing_product_ids] DB에서 이미 적재된 product_id 조회 (← get_raw_db_connection)
                 ▼
              [_item_to_document] 신규 상품만 검색용 텍스트(page_content) + 꼬리표(KoreanProductMetadata) 변환
                 ▼
              [배치 분할 적재] 100건씩 묶어 PGVector.add_documents() 호출 ──▶ 동기화 통계 반환
"""


# 1. 기존 적재 상품 ID 조회 (내부 보조 함수: DB 직통 SQL)
def _fetch_existing_product_ids() -> set[str] :
    """
    PGVector 상품 컬렉션(product_catalog)에 이미 저장된 product_id 집합(set)을 조회해 반환
    """
    # chatbot/indexer.py와 동일한 원리:
    # PGVector 내부 테이블을 JOIN해 JSONB(cmetadata)에서 product_id 문자열만 꺼내옴
    query = """
        SELECT e.cmetadata->>'product_id'
        FROM langchain_pg_embedding e
        JOIN langchain_pg_collection c ON e.collection_id = c.uuid
        WHERE c.name = %s
    """

    existing : set[str] = set()

    try :
        with get_raw_db_connection() as conn :
            with conn.cursor() as cur :
                # 튜플 원소가 1개일 때는 파이썬 문법상 뒤에 쉼표(,)를 반드시 붙여야 함
                cur.execute(query, (settings.RECOMMEND_COLLECTION,))
                existing = {row[0] for row in cur.fetchall() if row[0]}
    except Exception as exc :
        # 최초 실행으로 아직 테이블이 없거나 조회 실패 시, 전체를 신규로 처리하도록 빈 set 유지
        logger.debug("기존 상품 ID 조회 스킵: %s", exc)

    return existing


# 2. 상품 1건 JSON dict → LangChain Document 변환 (내부 보조 함수)
def _item_to_document(item : dict) -> Document :
    """
    korean_products.json의 단일 상품 객체를 검색용 텍스트(page_content)와
    필터링용 표준 꼬리표(KoreanProductMetadata)를 담은 Document로 변환
    """
    # BM25(모델코드·스펙 단어)와 Vector(상품설명·구매자리뷰 의미) 모두 잘 검색되도록
    # 핵심 정보를 한 덩어리의 읽기 좋은 텍스트로 조립 ({price:,}는 천 단위 콤마 포맷)
    page_content = (
        f"[상품코드: {item['product_id']} | 모델코드: {item['model_code']}] {item['title']}\n"
        f"브랜드: {item['brand']} | 카테고리: {item['category']} | 가격: {item['price']:,}원\n"
        f"상세스펙: {item['specs']}\n"
        f"상품설명: {item['description']}\n"
        f"구매자리뷰: {item['reviews']}"
    )

    meta = KoreanProductMetadata(
        product_id=item["product_id"],
        model_code=item["model_code"],
        title=item["title"],
        brand=item["brand"],
        category=item["category"],
        price=int(item["price"]),
    )

    return Document(
        page_content=page_content,
        metadata=meta.model_dump(),
    )


# 3. 한국어 상품 카탈로그 배치 증분 적재
def sync_korean_products(
    file_path : str = "data/korean_products.json",
    batch_size : int = 100,
) -> dict :
    """
    1,000건의 상품 JSON을 읽어 신규 상품만 배치(batch_size) 단위로 PGVector에 증분 적재
    """
    # Step 1. 상품 JSON 파일 존재 여부 확인 (없으면 404 비즈니스 예외 발생)
    path = Path(file_path)
    if not path.exists() :
        raise NotFoundException(f"상품 데이터셋 파일을 찾을 수 없습니다: {file_path}")

    # Step 2. JSON 파일 전체 로드 및 DB에 이미 존재하는 product_id 조회
    raw_items : list[dict] = json.loads(path.read_text(encoding="utf-8"))
    existing_ids = _fetch_existing_product_ids()

    # Step 3. DB에 없는 신규 상품만 추려내어 Document 객체 리스트로 변환
    new_docs = [
        _item_to_document(item)
        for item in raw_items
        if item["product_id"] not in existing_ids
    ]
    skipped_count = len(raw_items) - len(new_docs)

    # Step 4. 신규 상품이 있으면 batch_size(기본 100건)씩 나누어 임베딩 및 PGVector 적재
    # 1,000건을 한 번에 임베딩 API로 보내면 토큰 한도 초과나 타임아웃이 날 수 있어 배치 분할 필수!
    if new_docs :
        store = get_vector_store(settings.RECOMMEND_COLLECTION)

        for start in range(0, len(new_docs), batch_size) :
            batch = new_docs[start : start + batch_size]
            batch_ids = [doc.metadata["product_id"] for doc in batch]
            store.add_documents(batch, ids=batch_ids)

            logger.info(
                "상품 카탈로그 배치 적재 진행: %d / %d건 완료",
                start + len(batch),
                len(new_docs),
            )

    return {
        "file_path": file_path,
        "total_in_json": len(raw_items),
        "newly_inserted_count": len(new_docs),
        "skipped_existing_count": skipped_count,
    }