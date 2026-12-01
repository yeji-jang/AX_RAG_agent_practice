# Enterprise RAG Studio & API

<p align="left">
  <img src="https://img.shields.io/badge/Python-3.13+-3776AB?style=flat-square&logo=python&logoColor=white" alt="Python" />
  <img src="https://img.shields.io/badge/FastAPI-0.162+-009688?style=flat-square&logo=fastapi&logoColor=white" alt="FastAPI" />
  <img src="https://img.shields.io/badge/Next.js-15-000000?style=flat-square&logo=nextdotjs&logoColor=white" alt="Next.js 15" />
  <img src="https://img.shields.io/badge/TypeScript-5.8-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/LangChain-1.5+-1C3C3C?style=flat-square&logo=langchain&logoColor=white" alt="LangChain" />
  <img src="https://img.shields.io/badge/PostgreSQL-pgvector-4169E1?style=flat-square&logo=postgresql&logoColor=white" alt="PostgreSQL pgvector" />
  <img src="https://img.shields.io/badge/RAGAS-0.4+-FF6F00?style=flat-square" alt="RAGAS" />
  <img src="https://img.shields.io/badge/uv-Package%20Manager-DE5FE9?style=flat-square" alt="uv" />
</p>

> **문서 적재(Indexing) → 하이브리드 검색(Hybrid Retrieval) → 정밀 리랭킹(Re-ranking) → 출처 검증(Citation) → 정량 회귀 평가(RAGAS)**까지,  
> 엔터프라이즈 환경에서 RAG 파이프라인을 설계·고도화·검증하는 **FastAPI + Next.js 풀스택 통합 RAG 스튜디오**입니다.

---

## 목차
- [시스템 아키텍처](#시스템-아키텍처)
- [UI 미리보기](#ui-미리보기)
- [과제별 실행 결과](#과제별-실행-결과)
- [핵심 도메인 및 구현 기능](#핵심-도메인-및-구현-기능)
- [기술 스택](#기술-스택)
- [폴더 구조](#폴더-구조)
- [API 명세 요약](#api-명세-요약)
- [실행 방법](#실행-방법)
- [트러블슈팅 및 설계 포인트](#트러블슈팅-및-설계-포인트)

---

## 시스템 아키텍처

<p align="center">
  <img src="docs/images/architecture.svg" alt="Enterprise RAG Studio System Architecture" width="100%" />
</p>

---

## UI 미리보기

| Overview 통합 대시보드 (`/`) | 사내 규정 RAG 챗봇 (`/chatbot`) |
| :---: | :---: |
| ![Overview](docs/images/ui-overview.png) | ![Chatbot](docs/images/ui-chatbot.png) |
| **하이브리드 상품 추천 (`/recommend`)** | **RAGAS 평가 · 회귀 검증 (`/evaluation`)** |
| ![Recommend](docs/images/ui-recommend.png) | ![Evaluation](docs/images/ui-evaluation.png) |

---

## 과제별 실행 결과

> 아래 화면은 모두 로컬 서버를 실제로 실행해 Swagger UI(`/docs`)에서 **Try it out → Execute**한 응답과, 같은 시점의 서버 터미널 로그입니다.

### 1. 공통 인프라 및 애플리케이션 뼈대

**① 서버 시작 시 lifespan 초기화 로그** — 샘플 텍스트 생성 및 PGVector 컬렉션 초기화

![lifespan 초기화 로그](docs/images/01-lifespan.png)

**② 유효성 검증 실패(422) → `APIResponse.fail` 표준 포맷** — `small_chunk_size: 10` (최소값 50 미만) 입력

![422 APIResponse.fail](docs/images/02-validation-422.png)

### 2. 임베딩을 이용한 사내 규정 챗봇

**① 청킹 프리뷰** (`POST /v1/chatbot/chunks/preview`) — 100자 전략은 2개, 500자 전략은 1개 청크로 분할

![청킹 프리뷰](docs/images/03-chunk-preview.png)

**② 증분 인덱싱** (`POST /v1/chatbot/documents/index`)

| 1차 호출 — 신규 1건 적재 (`inserted_chunks: 1`) | 2차 호출 — 해시 일치로 스킵 (`skipped_chunks: 1`) |
| :---: | :---: |
| ![인덱싱 1차](docs/images/04a-index-1st.png) | ![인덱싱 2차](docs/images/04b-index-2nd-skip.png) |

서버 로그 — 2차 호출 시 임베딩 API를 호출하지 않고 스킵

![인덱싱 서버 로그](docs/images/04c-index-log.png)

**③ 출처 표기 질의응답** (`POST /v1/chatbot/ask`) — 답변 내 `[1]` 인용 번호와 원본 메타데이터(`doc_id`, `department`, `page`) 매핑

![출처 표기 질의응답](docs/images/05-ask-citation.png)

### 3. 고객 활동 로그를 통한 하이브리드 상품 추천

**① 카탈로그 배치 증분 적재** (`POST /v1/recommend/catalog/sync`)

| 1차 호출 — 1,000건 신규 적재 | 2차 호출 — 기존 1,000건 전체 스킵 |
| :---: | :---: |
| ![카탈로그 1차](docs/images/06a-catalog-sync-1st.png) | ![카탈로그 2차](docs/images/06b-catalog-sync-2nd-skip.png) |

서버 로그 — 100건 단위 배치 적재

![카탈로그 배치 로그](docs/images/06c-catalog-log.png)

**② 특정 모델코드 최상단 검색** (`POST /v1/recommend/search/hybrid`) — `16ZD90SP-KR0193`이 BM25 1위 · 최종 RRF 1위

![모델코드 하이브리드 검색](docs/images/07-hybrid-modelcode.png)

**③ 개인화 추천** (`POST /v1/recommend/personalized`) — 키워드/시맨틱 이원화 질의, 1줄 스펙(`compressed_spec`), 맞춤 사유(`recommend_reason`)

![개인화 추천](docs/images/08-personalized.png)

### 4. RAGAS 기반 RAG 정량 평가 및 회귀 검증

**① Golden QA 평가셋 조회** (`GET /v1/evaluations/dataset`)

![Golden QA 조회](docs/images/09-golden-qa.png)

**② `vector_only` 실행 시 `RETRIEVAL_FAILURE` 진단** (`POST /v1/evaluations/run`) — QA-002, QA-003이 `context_recall: 0`으로 검색 실패 판정 및 처방전 발급

![vector_only RETRIEVAL_FAILURE](docs/images/10-vector-only-retrieval-failure.png)

**③ 회귀 검증 통과 리포트** (`POST /v1/evaluations/regression`) — `regression_passed: true`

![회귀 검증 통과](docs/images/11-regression-passed.png)

---

## 핵심 도메인 및 구현 기능

### 1. 사내 규정 RAG 챗봇 (`src/chatbot`)
- **청킹 전략 비교 & 표준 메타데이터 주입 (`chunker.py`)**: `PyPDFLoader` / `TextLoader`로 문서를 로드하고 `RecursiveCharacterTextSplitter` 기반 분할 품질 비교(`preview_chunking`) 및 청크별 `PolicyMetadata` + SHA-256 지문 부여
- **SHA-256 해시 기반 증분 인덱싱 (`indexer.py`)**: PGVector JSONB(`cmetadata->>'content_hash'`)를 SQL로 직접 대조해 신규·수정 청크만 임베딩·적재함으로써 중복 저장과 API 비용 절감
- **부서 필터 & 유사도 임계치 검색 (`retriever.py`)**: `similarity_score_threshold`(기본 `0.35`)와 JSONB 부서 필터(`$eq`)로 타 부서 규정 혼입 및 무관 문서 검색 차단
- **Structured Output & 출처 후처리 검증 (`generator.py`)**: `with_structured_output(CitedAnswerOutput)`으로 인라인 인용(`[1]`)을 강제하고, 실제 출처(`doc_id`, `department`, `page`)는 LLM 생성 텍스트가 아닌 원본 메타데이터에서 매핑해 출처 환각 방지

### 2. 고객 활동 로그 기반 하이브리드 상품 추천 (`src/recommend`)
- **대량 카탈로그 배치 증분 적재 (`catalog_loader.py`)**: 1,000건 규모 상품 JSON에서 기적재 `product_id`를 제외하고 `batch_size`(기본 100건) 단위로 분할 임베딩·적재
- **모델코드 특화 BM25 키워드 검색 (`bm25_retriever.py`)**: 하이픈·슬래시 모델코드(`16ZD90SP-KR0193`) 및 베이스 모델명(`16zd90sp`) 보조 토큰을 보존하는 한국어 카탈로그 토크나이저와 `BM25Okapi` 구현
- **가중치 기반 RRF 하이브리드 순위 통합 (`hybrid_rrf.py`)**: 스케일이 다른 BM25 점수와 PGVector 코사인 유사도를 순위 기반 RRF 수식(`weight * 1 / (k + rank)`)으로 통합하고 카테고리(`$eq`)·예산(`$lte`) 사전 필터링 적용
- **질의 이원화 + 2단계 LLM 리랭킹 (`query_rewriter.py`, `reranker.py`)**:
  - 고객 요청과 최근 검색·클릭 로그를 **BM25용 키워드 질의(`keyword_query`)**와 **Vector용 서술형 질의(`semantic_query`)**로 이원화 변환
  - 1차 RRF 후보(`top_k * 2`)를 LLM 리랭커로 정밀 재정렬하고 핵심 스펙 1줄 압축 + 개인화 추천 사유 생성(상품명·모델코드·가격은 원본 메타데이터 대조 매핑)

### 3. RAGAS 정량 평가 및 회귀 검증 (`src/evaluation`)
- **Golden QA 평가셋 & 파이프라인 비교 수집 (`dataset_builder.py`)**: `exact_keyword` · `single_hop` · `multi_hop` 3유형 평가셋으로 `vector_only`(Baseline)와 `hybrid_rerank`(Improved) 답안지 자동 수집
- **RAGAS 4대 핵심 지표 자동 채점 (`metrics_runner.py`)**: `context_precision`, `context_recall`, `faithfulness`, `answer_relevancy` 측정 및 `NaN` 안전 치환
- **우선순위 기반 실패 원인 자동 진단 (`failure_analyzer.py`)**: `검색(Recall → Precision)` → `충실성(Faithfulness)` → `관련성(Relevancy)` 순서로 실패 유형(`RETRIEVAL_FAILURE` / `HALLUCINATION_FAILURE` / `IRRELEVANT_ANSWER` / `PASS`) 분류 및 엔지니어링 처방전 제시
- **A/B 회귀 검증 게이트 (`regression_service.py`)**: Baseline 대비 개선 폭(`Δ = Improved - Baseline`)을 산출하고 4대 지표 모두 허용 오차(`-0.1`, 3문항 LLM 채점 노이즈 고려) 이내 유지 시 `regression_passed: true` 판정

### 4. 공통 아키텍처 (`src/shared/core`)
- **추상 인터페이스 기반 팩토리 (`vector_store.py`)**: 반환 타입을 `BaseChatModel`, `Embeddings`, `VectorStore`, `DBConnection(Protocol)`로 추상화해 모델·DB 교체 시 도메인 코드 변경 최소화
- **표준 응답 & 전역 예외 처리 (`schemas.py`, `exceptions.py`, `exception_handlers.py`)**: 제네릭 `APIResponse[T]` 포맷 통일 및 비즈니스 예외(`SharedException`)·요청 검증 오류(`422`)·시스템 오류(`500`) 일괄 처리

### 5. 프론트엔드 대시보드 (`frontend/`)
- **통합 SaaS 워크스페이스 (`AppShell.tsx`, `app/page.tsx`)**: 도메인별 컬러 아이덴티티(인디고 챗봇 · 오렌지 추천 · 퍼플 평가)가 반영된 반응형 사이드바와 FastAPI 실시간 Online/Offline 헬스 체크
- **사내 규정 챗봇 UI (`/chatbot`)**: 인라인 `[1]` 인용 하이라이트·원본 출처 카드 채팅 화면, 부서 필터·유사도 임계치 슬라이더, 증분 인덱싱 실행 이력(1차 적재 vs 2차 스킵) & 청킹 전략 비교
- **하이브리드 추천 UI (`/recommend`)**: 고객 활동 로그 태그 편집, AI 이원화 질의(BM25 vs Vector) 시각화, 리랭킹 추천 카드, RRF 가중치 실험 슬라이더 & 순위 테이블, 1,000건 배치 동기화 패널
- **RAGAS 평가 UI (`/evaluation`)**: Baseline vs Improved 나란히 비교 바 차트 & `Δ` 회귀 게이트 배너, 문항별 `RETRIEVAL_FAILURE` / `HALLUCINATION_FAILURE` 진단 처방전 카드, Golden QA 조회
- **API 프록시 & 표준 에러 시각화 (`next.config.ts`, `lib/api.ts`, `ApiErrorAlert.tsx`)**: Next.js Rewrites(`/api/backend/* → 127.0.0.1:8000/*`) 연동 및 FastAPI 404/422 에러 코드·필드별 메시지 표시

---

## 기술 스택

| 구분 | 스택 |
| :--- | :--- |
| **Frontend** | ![Next.js](https://img.shields.io/badge/Next.js%2015-000000?style=flat-square&logo=nextdotjs&logoColor=white) ![React](https://img.shields.io/badge/React%2019-20232A?style=flat-square&logo=react&logoColor=61DAFB) ![TypeScript](https://img.shields.io/badge/TypeScript%205.8-3178C6?style=flat-square&logo=typescript&logoColor=white) ![Tailwind CSS](https://img.shields.io/badge/Tailwind%20CSS%20v4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white) ![Lucide](https://img.shields.io/badge/Lucide%20Icons-F56565?style=flat-square) |
| **Language & Runtime** | ![Python](https://img.shields.io/badge/Python%203.13+-3776AB?style=flat-square&logo=python&logoColor=white) ![uv](https://img.shields.io/badge/uv-DE5FE9?style=flat-square&logo=uv&logoColor=white) |
| **Web Framework** | ![FastAPI](https://img.shields.io/badge/FastAPI-009688?style=flat-square&logo=fastapi&logoColor=white) ![Uvicorn](https://img.shields.io/badge/Uvicorn-2C5BB4?style=flat-square&logoColor=white) ![Pydantic](https://img.shields.io/badge/Pydantic%20v2-E92063?style=flat-square&logo=pydantic&logoColor=white) |
| **LLM & RAG** | ![LangChain](https://img.shields.io/badge/LangChain-1C3C3C?style=flat-square&logo=langchain&logoColor=white) ![OpenAI](https://img.shields.io/badge/OpenAI-412991?style=flat-square&logo=openai&logoColor=white) ![TextSplitters](https://img.shields.io/badge/Text%20Splitters-0F766E?style=flat-square) |
| **Search & Vector DB** | ![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169E1?style=flat-square&logo=postgresql&logoColor=white) ![pgvector](https://img.shields.io/badge/pgvector-336791?style=flat-square) ![psycopg3](https://img.shields.io/badge/psycopg3-2563EB?style=flat-square) ![rank-bm25](https://img.shields.io/badge/rank--bm25-EA580C?style=flat-square) |
| **Evaluation** | ![RAGAS](https://img.shields.io/badge/RAGAS-FF6F00?style=flat-square) ![HuggingFace Datasets](https://img.shields.io/badge/HuggingFace%20Datasets-FFD21E?style=flat-square&logo=huggingface&logoColor=black) |
| **Document & Config** | ![PyPDF](https://img.shields.io/badge/PyPDF-DC2626?style=flat-square) ![python-dotenv](https://img.shields.io/badge/python--dotenv-475569?style=flat-square) |

---

## 폴더 구조

```text
AX_RAG_agent_practice/
├── pyproject.toml
├── uv.lock
├── README.md
├── docs/
│   └── images/                           # 시스템 아키텍처 SVG 및 UI 실행 스크린샷
├── src/
│   ├── main.py                           # FastAPI lifespan, CORS, 예외 핸들러, 3개 도메인 라우터 등록
│   ├── shared/
│   │   └── core/
│   │       ├── config.py                 # .env 기반 모델·DB·컬렉션 설정 관리
│   │       ├── logger.py                 # 전역 로깅 포맷 및 레벨 설정
│   │       ├── schemas.py                # 제네릭 표준 응답 스키마 APIResponse[T]
│   │       ├── exceptions.py             # SharedException / BadRequest / NotFound 비즈니스 예외
│   │       ├── exception_handlers.py     # FastAPI 전역 예외 핸들러 등록
│   │       └── vector_store.py           # LLM · Embeddings · PGVector · DB 직통 연결 팩토리
│   ├── chatbot/                          # [도메인 1] 사내 규정 RAG 챗봇
│   │   ├── schemas.py
│   │   ├── chunker.py
│   │   ├── indexer.py
│   │   ├── retriever.py
│   │   ├── generator.py
│   │   └── router.py
│   ├── recommend/                        # [도메인 2] 하이브리드 상품 추천
│   │   ├── schemas.py
│   │   ├── catalog_loader.py
│   │   ├── bm25_retriever.py
│   │   ├── hybrid_rrf.py
│   │   ├── query_rewriter.py
│   │   ├── reranker.py
│   │   └── router.py
│   └── evaluation/                       # [도메인 3] RAGAS 정량 평가 · 회귀 검증
│       ├── schemas.py
│       ├── dataset_builder.py
│       ├── metrics_runner.py
│       ├── failure_analyzer.py
│       ├── regression_service.py
│       └── router.py
└── frontend/                             # Next.js 15 + TypeScript + Tailwind CSS v4 UI
    ├── next.config.ts                    # /api/backend/* → FastAPI 프록시 설정
    └── src/
        ├── types/rag.ts                  # 백엔드 APIRequest/Response 1:1 타입 정의
        ├── lib/api.ts                    # 공통 API 클라이언트 & 헬스 체크
        ├── components/                   # AppShell(사이드바), ApiErrorAlert(404/422 표시)
        └── app/
            ├── page.tsx                  # Overview 통합 대시보드
            ├── chatbot/page.tsx          # 사내 규정 챗봇 · 증분 인덱싱 · 청킹 비교
            ├── recommend/page.tsx        # 초개인화 추천 · RRF 가중치 실험 · 카탈로그 동기화
            └── evaluation/page.tsx       # A/B 회귀 검증 · 단일 평가 진단 · Golden QA 셋
```

---

## API 명세 요약

모든 API는 공통 응답 스키마 `APIResponse[T]`와 전역 예외 처리기를 통해 일관된 형식으로 응답합니다.

<p align="left">
  <img src="https://img.shields.io/badge/200-OK-10B981?style=flat-square" alt="200 OK" />
  <img src="https://img.shields.io/badge/404-NOT__FOUND-F97316?style=flat-square" alt="404 NOT_FOUND" />
  <img src="https://img.shields.io/badge/422-REQUEST__VALIDATION__ERROR-F59E0B?style=flat-square" alt="422 VALIDATION_ERROR" />
  <img src="https://img.shields.io/badge/500-INTERNAL__SERVER__ERROR-EF4444?style=flat-square" alt="500 INTERNAL_SERVER_ERROR" />
</p>

<details>
<summary>공통 응답 포맷 (APIResponse[T]) 보기</summary>

```json
{
  "success": true,
  "code": "OK",
  "message": "요청이 성공적으로 처리되었습니다.",
  "errors": null,
  "data": {},
  "responded_at": "2026-11-29T06:00:00Z"
}
```

</details>

<br />

| 도메인 | Method | Endpoint | 설명 |
| :---: | :---: | :--- | :--- |
| ![Chatbot](https://img.shields.io/badge/Chatbot-4F46E5?style=flat-square) | ![POST](https://img.shields.io/badge/POST-10B981?style=flat-square) | `/v1/chatbot/chunks/preview` | 작은 청크 vs 큰 청크 전략별 분할 결과 비교 실험 |
| ![Chatbot](https://img.shields.io/badge/Chatbot-4F46E5?style=flat-square) | ![POST](https://img.shields.io/badge/POST-10B981?style=flat-square) | `/v1/chatbot/documents/index` | 사내 규정 문서 청킹 및 SHA-256 해시 기반 증분 인덱싱 |
| ![Chatbot](https://img.shields.io/badge/Chatbot-4F46E5?style=flat-square) | ![POST](https://img.shields.io/badge/POST-10B981?style=flat-square) | `/v1/chatbot/ask` | 부서 필터링 + 유사도 임계치 검색 및 출처 검증 답변 생성 |
| ![Recommend](https://img.shields.io/badge/Recommend-EA580C?style=flat-square) | ![POST](https://img.shields.io/badge/POST-10B981?style=flat-square) | `/v1/recommend/catalog/sync` | `data/korean_products.json`(1,000건) 배치 증분 적재 |
| ![Recommend](https://img.shields.io/badge/Recommend-EA580C?style=flat-square) | ![POST](https://img.shields.io/badge/POST-10B981?style=flat-square) | `/v1/recommend/search/hybrid` | BM25·Vector 가중치 튜닝 및 RRF 결합 순위 비교 실험 |
| ![Recommend](https://img.shields.io/badge/Recommend-EA580C?style=flat-square) | ![POST](https://img.shields.io/badge/POST-10B981?style=flat-square) | `/v1/recommend/personalized` | Query 이원화 → 하이브리드 RRF → LLM 리랭킹 초개인화 추천 |
| ![Evaluation](https://img.shields.io/badge/Evaluation-9333EA?style=flat-square) | ![GET](https://img.shields.io/badge/GET-3B82F6?style=flat-square) | `/v1/evaluations/dataset` | Golden QA 평가셋 목록 조회 (최초 실행 시 자동 생성) |
| ![Evaluation](https://img.shields.io/badge/Evaluation-9333EA?style=flat-square) | ![POST](https://img.shields.io/badge/POST-10B981?style=flat-square) | `/v1/evaluations/run` | 단일 파이프라인 RAGAS 4대 지표 측정 및 실패 원인 자동 진단 |
| ![Evaluation](https://img.shields.io/badge/Evaluation-9333EA?style=flat-square) | ![POST](https://img.shields.io/badge/POST-10B981?style=flat-square) | `/v1/evaluations/regression` | Baseline(`vector_only`) 대비 Improved(`hybrid_rerank`) A/B 회귀 비교 |

---

## 실행 방법

### 1. 사전 준비 (PostgreSQL + pgvector)

```bash
docker run -d \
  --name rag-pgvector \
  -e POSTGRES_USER=postgres \
  -e POSTGRES_PASSWORD=postgres \
  -e POSTGRES_DB=rag_db \
  -p 5432:5432 \
  pgvector/pgvector:pg16
```

### 2. 의존성 설치

```bash
uv sync
```

### 3. 환경 변수 설정 (`.env`)

프로젝트 루트에 `.env` 파일을 생성하고 아래 값을 설정합니다.

```env
OPENAI_API_KEY=your-openai-api-key
EMBEDDING_MODEL=text-embedding-3-small
LLM_PROVIDER=openai
LLM_MODEL=gpt-6-luna
REASONING_EFFORT=low

DATABASE_URL=postgresql+psycopg://postgres:postgres@localhost:5432/rag_db
CHATBOT_COLLECTION=company_policies
RECOMMEND_COLLECTION=product_catalog

LOGGING_MODE=info
LOGGER_NAME=rag-api
```

### 4. 백엔드 서버 실행 (FastAPI)

```bash
uv run uvicorn main:app --app-dir src --reload
```

서버 시작 시 `lifespan`에서 사내 규정 샘플 파일(`data/hr_policy.txt`, `data/security_guide.txt`)과 PGVector 컬렉션이 자동 초기화됩니다. (`http://127.0.0.1:8000/docs`에서 Swagger UI 확인 가능)

### 5. 프론트엔드 실행 (Next.js)

새 터미널에서 아래 명령으로 프론트엔드를 실행합니다.

```bash
npm install --prefix frontend
npm run dev --prefix frontend
```

브라우저에서 `http://localhost:3000`에 접속해 아래 순서대로 전체 워크플로우를 체험할 수 있습니다.

1. **사내 규정 챗봇 (`/chatbot`)**: 증분 인덱싱 실행(1차 적재 · 2차 스킵 확인) → 부서 필터 질의응답 & 출처 검증
2. **하이브리드 상품 추천 (`/recommend`)**: `data/korean_products.json` 배치 후 카탈로그 동기화 → RRF 가중치 실험 & 초개인화 추천
3. **RAGAS 평가 (`/evaluation`)**: Golden QA 셋 조회 → 단일 파이프라인 진단(`vector_only` vs `hybrid_rerank`) → A/B 회귀 검증

---

## 트러블슈팅 및 설계 포인트

1. **LLM 환각으로 인한 출처·가격 왜곡 원천 차단**
   - `chatbot/generator.py`와 `recommend/reranker.py`에서 LLM에게는 인용 번호(`cited_numbers`)나 후보 번호(`doc_index`)만 반환하도록 `with_structured_output()` 스키마를 강제하고, 실제 문서 ID·페이지·가격·모델코드는 DB에서 가져온 원본 메타데이터를 직접 매핑했습니다.
2. **단위 불일치 해결을 위한 순위 기반 RRF 결합**
   - BM25 점수(`0 ~ 20+`)와 코사인 유사도(`0 ~ 1`)를 그대로 합산하면 한쪽 점수에 편향되는 문제를 해결하기 위해 `1 / (rrf_k + rank)` 순위 역수 합산 방식과 가중치 파라미터를 도입했습니다.
3. **RAGAS 호환성 패치 및 `NaN` 직렬화 방어**
   - 최신 `langchain-community` 환경에서 제거된 `vertexai` 모듈을 `ragas`가 참조하는 문제를 모듈 스텁 패치로 해결했고, `raise_exceptions=False` 시 pandas에 남는 `NaN` 값이 FastAPI JSON 응답 에러를 일으키지 않도록 `math.isnan()` 안전 치환 함수를 구현했습니다.
4. **인프라 의존성 분리**
   - `shared/core/vector_store.py`에서 `BaseChatModel`, `Embeddings`, `VectorStore`, `DBConnection(Protocol)` 추상 타입을 반환하도록 설계하여, 향후 모델 제공자나 벡터 DB를 교체하더라도 도메인 로직은 수정 없이 재사용할 수 있습니다.
5. **추론형 모델에서 RAGAS 점수가 전부 0.0으로 나오던 문제**
   - RAGAS의 `LangchainLLMWrapper`가 채점 시 `temperature=0.3`을 강제로 주입하는데, 추론형 모델(`gpt-6-luna`)은 기본값(1)만 허용해 모든 채점 호출이 400 에러로 실패했습니다. `raise_exceptions=False` 때문에 에러 없이 전 지표가 0.0으로 기록되어 원인 파악이 어려웠고, 서버 로그의 `ragas.executor` 에러로 원인을 찾아 `bypass_temperature=True`, `bypass_n=True` 옵션으로 해결했습니다.
6. **hybrid_rerank 평가 문맥(contexts) 불일치**
   - 답변은 리랭커가 후보 6개 중 고른 상품으로 만들면서, 채점용 문맥은 후보 앞 3개(`candidates[:top_k]`)만 넘기고 있었습니다. 리랭커가 4~6위 후보를 고르면 답변 근거가 문맥에서 빠져 faithfulness가 0.55까지 떨어졌기 때문에, 문맥을 "리랭커가 실제로 선택한 상품의 문서"로 맞췄습니다.
7. **회귀 허용 오차(`REGRESSION_TOLERANCE = -0.1`) 설정 근거**
   - Golden QA가 3문항이고 채점관이 LLM이라, 같은 파이프라인을 재실행해도 지표가 ±0.05 안팎으로 흔들립니다 (실측: hybrid_rerank faithfulness 0.84 ~ 0.93). 초기 기준 `-0.02`는 이 노이즈보다 작아 통과 여부가 실행마다 바뀌었으므로, 노이즈는 흡수하되 실제 퇴보(예: 위 6번 버그로 인한 `-0.36` 하락)는 확실히 잡아내는 `-0.1`로 조정했습니다. README의 리포트에서도 `answer_relevancy`는 `-0.0498`로, 초기 기준이었다면 실패였을 값입니다. 평가셋을 늘리면 허용 오차를 다시 좁힐 수 있습니다.
