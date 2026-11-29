"use client";

import { useState } from "react";
import {
  BookOpenCheck,
  CheckCircle2,
  Database,
  FileText,
  Layers,
  Loader2,
  MessageSquare,
  Scissors,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
} from "lucide-react";
import { ApiErrorAlert } from "@/components/ApiErrorAlert";
import { chatbotApi } from "@/lib/api";
import type {
  ChatbotAskData,
  ChunkPreviewData,
  IndexDocumentData,
} from "@/types/rag";

interface ChatTurn {
  id: string;
  role: "user" | "assistant";
  content: string;
  department?: string | null;
  data?: ChatbotAskData;
  timestamp: string;
}

const DEPARTMENTS = [
  { label: "전체 부서", value: "" },
  { label: "인사팀", value: "인사팀" },
  { label: "정보보안팀", value: "정보보안팀" },
];

const SAMPLE_QUESTIONS = [
  {
    label: "재택근무 코어타임",
    question: "재택근무 코어타임은 몇 시부터 몇 시까지인가요?",
    department: "인사팀",
  },
  {
    label: "1년 미만 연차휴가",
    question: "입사 1년 미만 근로자의 연차휴가는 어떻게 발생하나요?",
    department: "인사팀",
  },
  {
    label: "VPN 오류 E-401",
    question: "외부 네트워크에서 사내 Git 접근 시 VPN 오류 E-401이 나면 어떻게 해야 하나요?",
    department: "정보보안팀",
  },
  {
    label: "무관 질문 (환각 차단 테스트)",
    question: "오늘 강남역 근처 점심 메뉴 추천해줘",
    department: "",
  },
];

const DOC_PRESETS = [
  {
    label: "인사 규정 (hr_policy.txt)",
    file_path: "data/hr_policy.txt",
    doc_id: "hr_policy_2026",
    department: "인사팀",
  },
  {
    label: "보안 가이드 (security_guide.txt)",
    file_path: "data/security_guide.txt",
    doc_id: "security_guide_2026",
    department: "정보보안팀",
  },
];

function renderAnswerWithCitations(answer: string) {
  const parts = answer.split(/(\[\d+\])/g);
  return parts.map((part, idx) => {
    if (/^\[\d+\]$/.test(part)) {
      return (
        <span
          key={idx}
          className="mx-0.5 inline-flex items-center rounded-md bg-indigo-100 px-1.5 py-0.5 font-mono text-xs font-bold text-indigo-700"
        >
          {part}
        </span>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

export default function ChatbotPage() {
  const [activeTab, setActiveTab] = useState<"chat" | "index">("chat");
  const [error, setError] = useState<unknown>(null);

  // ── 탭 1: 질의응답 상태 ──
  const [question, setQuestion] = useState(
    "재택근무 코어타임은 몇 시부터 몇 시까지인가요?"
  );
  const [department, setDepartment] = useState("인사팀");
  const [topK, setTopK] = useState(4);
  const [scoreThreshold, setScoreThreshold] = useState(0.35);
  const [asking, setAsking] = useState(false);
  const [messages, setMessages] = useState<ChatTurn[]>([]);

  // ── 탭 2: 인덱싱 & 청킹 프리뷰 상태 ──
  const [indexFilePath, setIndexFilePath] = useState("data/hr_policy.txt");
  const [docId, setDocId] = useState("hr_policy_2026");
  const [indexDept, setIndexDept] = useState("인사팀");
  const [chunkSize, setChunkSize] = useState(500);
  const [chunkOverlap, setChunkOverlap] = useState(50);
  const [indexing, setIndexing] = useState(false);
  const [indexHistory, setIndexHistory] = useState<
    Array<{ run: number; result: IndexDocumentData; message: string }>
  >([]);

  const [previewPath, setPreviewPath] = useState("data/hr_policy.txt");
  const [smallSize, setSmallSize] = useState(100);
  const [largeSize, setLargeSize] = useState(500);
  const [previewOverlap, setPreviewOverlap] = useState(50);
  const [previewing, setPreviewing] = useState(false);
  const [previewData, setPreviewData] = useState<ChunkPreviewData | null>(null);

  const handleAsk = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const trimmed = question.trim();
    if (!trimmed || asking) return;

    setError(null);
    setAsking(true);

    const now = new Date().toLocaleTimeString("ko-KR", {
      hour: "2-digit",
      minute: "2-digit",
    });

    setMessages((prev) => [
      ...prev,
      {
        id: `u-${Date.now()}`,
        role: "user",
        content: trimmed,
        department: department || null,
        timestamp: now,
      },
    ]);

    try {
      const res = await chatbotApi.ask({
        question: trimmed,
        department: department || null,
        top_k: topK,
        score_threshold: scoreThreshold,
      });

      if (res.data) {
        setMessages((prev) => [
          ...prev,
          {
            id: `a-${Date.now()}`,
            role: "assistant",
            content: res.data!.answer,
            data: res.data!,
            timestamp: new Date().toLocaleTimeString("ko-KR", {
              hour: "2-digit",
              minute: "2-digit",
            }),
          },
        ]);
      }
      setQuestion("");
    } catch (err) {
      setError(err);
    } finally {
      setAsking(false);
    }
  };

  const handleIndexDocument = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIndexing(true);
    try {
      const res = await chatbotApi.indexDocument({
        file_path: indexFilePath,
        doc_id: docId,
        department: indexDept,
        chunk_size: chunkSize,
        chunk_overlap: chunkOverlap,
      });
      if (res.data) {
        setIndexHistory((prev) => [
          {
            run: prev.length + 1,
            result: res.data!,
            message: res.message || "증분 인덱싱 완료",
          },
          ...prev,
        ]);
      }
    } catch (err) {
      setError(err);
    } finally {
      setIndexing(false);
    }
  };

  const handlePreviewChunks = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setPreviewing(true);
    try {
      const res = await chatbotApi.previewChunks({
        file_path: previewPath,
        small_chunk_size: smallSize,
        large_chunk_size: largeSize,
        chunk_overlap: previewOverlap,
      });
      if (res.data) {
        setPreviewData(res.data);
      }
    } catch (err) {
      setError(err);
    } finally {
      setPreviewing(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* 상단 페이지 헤더 */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div className="space-y-1.5">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200 bg-indigo-50 px-3 py-0.5 font-mono text-xs font-semibold text-indigo-700">
            <BookOpenCheck className="h-3.5 w-3.5" />
            Domain 01 · /v1/chatbot
          </span>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
            사내 규정 RAG 챗봇
          </h1>
          <p className="text-sm text-slate-600">
            부서 메타데이터 필터와 유사도 임계치를 적용하고, 원본 메타데이터와 대조된 인라인 출처([1])를 제공합니다.
          </p>
        </div>

        {/* 탭 스위처 */}
        <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-xs">
          <button
            type="button"
            onClick={() => setActiveTab("chat")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
              activeTab === "chat"
                ? "bg-indigo-600 text-white shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <MessageSquare className="h-3.5 w-3.5" />
            질의응답 & 출처 검증
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("index")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
              activeTab === "index"
                ? "bg-indigo-600 text-white shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <Database className="h-3.5 w-3.5" />
            증분 인덱싱 & 청킹 실험
          </button>
        </div>
      </div>

      <ApiErrorAlert error={error} onDismiss={() => setError(null)} />

      {/* ── 탭 1: 질의응답 워크스페이스 ── */}
      {activeTab === "chat" && (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* 좌측 채팅 영역 */}
          <div className="flex h-[620px] flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs lg:col-span-8">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
              <div className="flex items-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
                  <Sparkles className="h-4 w-4" />
                </span>
                <div>
                  <h2 className="text-sm font-bold text-slate-900">규정 안내 어시스턴트</h2>
                  <p className="text-[11px] text-slate-500">
                    POST /v1/chatbot/ask · Structured Output 출처 검증
                  </p>
                </div>
              </div>
              {messages.length > 0 && (
                <button
                  type="button"
                  onClick={() => setMessages([])}
                  className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium text-slate-500 transition hover:bg-slate-100 hover:text-slate-700"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  대화 초기화
                </button>
              )}
            </div>

            {/* 메시지 타임라인 */}
            <div className="flex-1 space-y-4 overflow-y-auto p-5">
              {messages.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center text-center">
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
                    <BookOpenCheck className="h-6 w-6" />
                  </div>
                  <h3 className="mt-3 text-sm font-bold text-slate-900">
                    사내 규정에 대해 무엇이든 물어보세요
                  </h3>
                  <p className="mt-1 max-w-sm text-xs leading-relaxed text-slate-500">
                    먼저 &ldquo;증분 인덱싱 &amp; 청킹 실험&rdquo; 탭에서 규정 문서를 적재한 뒤 질문하면,
                    검색된 문맥 번호와 원본 출처가 함께 표시됩니다.
                  </p>
                  <div className="mt-5 flex flex-wrap justify-center gap-2">
                    {SAMPLE_QUESTIONS.map((sample) => (
                      <button
                        key={sample.label}
                        type="button"
                        onClick={() => {
                          setQuestion(sample.question);
                          setDepartment(sample.department);
                        }}
                        className="rounded-full border border-indigo-200/80 bg-indigo-50/60 px-3 py-1.5 text-xs font-medium text-indigo-700 transition hover:bg-indigo-100"
                      >
                        {sample.label}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                messages.map((msg) =>
                  msg.role === "user" ? (
                    <div key={msg.id} className="flex justify-end">
                      <div className="max-w-[82%] space-y-1">
                        <div className="rounded-2xl rounded-tr-sm bg-indigo-600 px-4 py-3 text-sm text-white shadow-xs">
                          {msg.content}
                        </div>
                        <div className="flex items-center justify-end gap-1.5 text-[11px] text-slate-400">
                          <span>부서: {msg.department || "전체"}</span>
                          <span>·</span>
                          <span>{msg.timestamp}</span>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div key={msg.id} className="flex justify-start">
                      <div className="max-w-[90%] space-y-2.5">
                        <div className="rounded-2xl rounded-tl-sm border border-slate-200/90 bg-slate-50/70 px-4 py-3.5 text-sm leading-relaxed text-slate-800">
                          <div className="whitespace-pre-wrap">
                            {renderAnswerWithCitations(msg.content)}
                          </div>

                          {/* 검증된 출처 메타데이터 영역 */}
                          {msg.data && (
                            <div className="mt-3.5 border-t border-slate-200/80 pt-3">
                              <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
                                <span className="inline-flex items-center gap-1 text-indigo-700">
                                  <ShieldCheck className="h-3.5 w-3.5" />
                                  검증된 원본 출처 ({msg.data.citations.length}건)
                                </span>
                                <span className="font-mono text-slate-400">
                                  retrieved_count: {msg.data.retrieved_count}
                                </span>
                              </div>

                              {msg.data.citations.length > 0 ? (
                                <div className="mt-2 grid gap-2 sm:grid-cols-2">
                                  {msg.data.citations.map((cit) => (
                                    <div
                                      key={`${cit.ref_number}-${cit.doc_id}`}
                                      className="flex items-center gap-2 rounded-xl border border-indigo-100 bg-white px-3 py-2 text-xs shadow-2xs"
                                    >
                                      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-indigo-600 font-mono text-[11px] font-bold text-white">
                                        {cit.ref_number}
                                      </span>
                                      <div className="min-w-0">
                                        <p className="truncate font-mono font-semibold text-slate-800">
                                          {cit.doc_id}
                                        </p>
                                        <p className="text-[11px] text-slate-500">
                                          {cit.department} · {cit.page}p
                                        </p>
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              ) : (
                                <p className="mt-1.5 text-xs text-slate-500">
                                  인용된 규정 문서 없음 (유사도 임계치 미달 또는 근거 없음)
                                </p>
                              )}
                            </div>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-400">{msg.timestamp}</div>
                      </div>
                    </div>
                  )
                )
              )}
              {asking && (
                <div className="flex items-center gap-2 text-xs font-medium text-indigo-600">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  PGVector 검색 및 출처 검증 답변 생성 중...
                </div>
              )}
            </div>

            {/* 입력 바 */}
            <form
              onSubmit={handleAsk}
              className="border-t border-slate-100 bg-slate-50/70 p-3.5"
            >
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  placeholder="사내 규정에 대해 질문하세요..."
                  className="flex-1 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={asking || !question.trim()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {asking ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Send className="h-4 w-4" />
                  )}
                  전송
                </button>
              </div>
            </form>
          </div>

          {/* 우측 검색 파라미터 패널 */}
          <div className="space-y-4 lg:col-span-4">
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs space-y-5">
              <div>
                <h3 className="text-sm font-bold text-slate-900">검색 파라미터 설정</h3>
                <p className="text-xs text-slate-500">
                  Retriever의 사전 필터링과 임계치를 실시간으로 조절합니다.
                </p>
              </div>

              {/* 부서 필터 */}
              <div className="space-y-2">
                <label className="text-xs font-semibold text-slate-700">
                  부서 필터 (department)
                </label>
                <div className="flex flex-wrap gap-2">
                  {DEPARTMENTS.map((dept) => (
                    <button
                      key={dept.label}
                      type="button"
                      onClick={() => setDepartment(dept.value)}
                      className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                        department === dept.value
                          ? "border-indigo-600 bg-indigo-600 text-white"
                          : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                      }`}
                    >
                      {dept.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* top_k */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <label className="font-semibold text-slate-700">검색 청크 개수 (top_k)</label>
                  <span className="rounded bg-indigo-50 px-2 py-0.5 font-mono font-bold text-indigo-700">
                    {topK}
                  </span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={10}
                  step={1}
                  value={topK}
                  onChange={(e) => setTopK(Number(e.target.value))}
                  className="w-full accent-indigo-600"
                />
              </div>

              {/* score_threshold */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <label className="font-semibold text-slate-700">
                    유사도 임계치 (score_threshold)
                  </label>
                  <span className="rounded bg-indigo-50 px-2 py-0.5 font-mono font-bold text-indigo-700">
                    {scoreThreshold.toFixed(2)}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={scoreThreshold}
                  onChange={(e) => setScoreThreshold(Number(e.target.value))}
                  className="w-full accent-indigo-600"
                />
                <p className="text-[11px] text-slate-400">
                  이 점수 미만인 문서는 탈락되며, 0건이면 LLM을 호출하지 않습니다.
                </p>
              </div>
            </div>

            {/* 빠른 샘플 질문 */}
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs space-y-3">
              <h3 className="text-sm font-bold text-slate-900">빠른 테스트 질문</h3>
              <div className="space-y-2">
                {SAMPLE_QUESTIONS.map((sample) => (
                  <button
                    key={sample.label}
                    type="button"
                    onClick={() => {
                      setQuestion(sample.question);
                      setDepartment(sample.department);
                    }}
                    className="w-full rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 text-left transition hover:border-indigo-300 hover:bg-indigo-50/50"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-800">{sample.label}</span>
                      <span className="rounded bg-white px-1.5 py-0.5 text-[10px] font-semibold text-indigo-600">
                        {sample.department || "전체"}
                      </span>
                    </div>
                    <p className="mt-1 line-clamp-2 text-xs text-slate-500">
                      {sample.question}
                    </p>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── 탭 2: 증분 인덱싱 & 청킹 전략 비교 ── */}
      {activeTab === "index" && (
        <div className="grid gap-6 lg:grid-cols-2">
          {/* 좌측: SHA-256 증분 인덱싱 */}
          <div className="space-y-5 rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                <Database className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900">SHA-256 증분 인덱싱</h2>
                <p className="font-mono text-xs text-slate-500">
                  POST /v1/chatbot/documents/index
                </p>
              </div>
            </div>

            {/* 프리셋 버튼 */}
            <div className="flex flex-wrap gap-2">
              {DOC_PRESETS.map((preset) => (
                <button
                  key={preset.doc_id}
                  type="button"
                  onClick={() => {
                    setIndexFilePath(preset.file_path);
                    setDocId(preset.doc_id);
                    setIndexDept(preset.department);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50/70 px-3 py-1.5 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100"
                >
                  <FileText className="h-3.5 w-3.5" />
                  {preset.label}
                </button>
              ))}
            </div>

            <form onSubmit={handleIndexDocument} className="space-y-3.5">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="text-xs font-semibold text-slate-700">파일 경로</label>
                  <input
                    type="text"
                    value={indexFilePath}
                    onChange={(e) => setIndexFilePath(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 font-mono text-xs focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-700">문서 ID (doc_id)</label>
                  <input
                    type="text"
                    value={docId}
                    onChange={(e) => setDocId(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 font-mono text-xs focus:border-indigo-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="text-xs font-semibold text-slate-700">소관 부서</label>
                  <input
                    type="text"
                    value={indexDept}
                    onChange={(e) => setIndexDept(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-700">청크 크기</label>
                  <input
                    type="number"
                    min={100}
                    max={2000}
                    value={chunkSize}
                    onChange={(e) => setChunkSize(Number(e.target.value))}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 font-mono text-xs focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-700">오버랩</label>
                  <input
                    type="number"
                    min={0}
                    max={500}
                    value={chunkOverlap}
                    onChange={(e) => setChunkOverlap(Number(e.target.value))}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 font-mono text-xs focus:border-indigo-500 focus:outline-none"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={indexing}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-indigo-700 disabled:opacity-50"
              >
                {indexing ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Layers className="h-4 w-4" />
                )}
                PGVector 증분 인덱싱 실행 (2회 호출 시 스킵 확인)
              </button>
            </form>

            {/* 실행 이력 (1차 적재 vs 2차 스킵 비교에 최적화) */}
            {indexHistory.length > 0 && (
              <div className="space-y-3 border-t border-slate-100 pt-4">
                <h3 className="text-xs font-bold text-slate-700">실행 이력</h3>
                {indexHistory.map((item) => (
                  <div
                    key={item.run}
                    className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2.5"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="inline-flex items-center gap-1.5 font-bold text-slate-800">
                        <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                        {item.run}회차 · {item.result.doc_id} ({item.result.department})
                      </span>
                      <span className="text-[11px] text-slate-500">{item.message}</span>
                    </div>
                    <div className="grid grid-cols-3 gap-2 text-center">
                      <div className="rounded-lg bg-white p-2 border border-slate-100">
                        <p className="text-[11px] text-slate-500">전체 청크</p>
                        <p className="font-mono text-base font-bold text-slate-900">
                          {item.result.total_chunks}
                        </p>
                      </div>
                      <div className="rounded-lg bg-emerald-50 p-2 border border-emerald-100">
                        <p className="text-[11px] text-emerald-700">신규 적재</p>
                        <p className="font-mono text-base font-bold text-emerald-700">
                          {item.result.inserted_chunks}
                        </p>
                      </div>
                      <div className="rounded-lg bg-amber-50 p-2 border border-amber-100">
                        <p className="text-[11px] text-amber-700">중복 스킵</p>
                        <p className="font-mono text-base font-bold text-amber-700">
                          {item.result.skipped_chunks}
                        </p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 우측: 청킹 전략 비교 실험 */}
          <div className="space-y-5 rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                <Scissors className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900">청킹 사이즈 전략 비교</h2>
                <p className="font-mono text-xs text-slate-500">
                  POST /v1/chatbot/chunks/preview
                </p>
              </div>
            </div>

            <form onSubmit={handlePreviewChunks} className="space-y-3.5">
              <div>
                <label className="text-xs font-semibold text-slate-700">대상 문서 경로</label>
                <input
                  type="text"
                  value={previewPath}
                  onChange={(e) => setPreviewPath(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 font-mono text-xs focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="text-xs font-semibold text-slate-700">Small 크기</label>
                  <input
                    type="number"
                    min={50}
                    max={1000}
                    value={smallSize}
                    onChange={(e) => setSmallSize(Number(e.target.value))}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 font-mono text-xs focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-700">Large 크기</label>
                  <input
                    type="number"
                    min={100}
                    max={2000}
                    value={largeSize}
                    onChange={(e) => setLargeSize(Number(e.target.value))}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 font-mono text-xs focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-700">오버랩</label>
                  <input
                    type="number"
                    min={0}
                    max={500}
                    value={previewOverlap}
                    onChange={(e) => setPreviewOverlap(Number(e.target.value))}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 font-mono text-xs focus:border-indigo-500 focus:outline-none"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={previewing}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-indigo-600 bg-white px-4 py-2.5 text-sm font-semibold text-indigo-600 transition hover:bg-indigo-50 disabled:opacity-50"
              >
                {previewing ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Scissors className="h-4 w-4" />
                )}
                청킹 분할 결과 비교 실행
              </button>
            </form>

            {previewData && (
              <div className="grid gap-3 border-t border-slate-100 pt-4 sm:grid-cols-2">
                {[
                  { title: "Small Strategy", info: previewData.small_strategy },
                  { title: "Large Strategy", info: previewData.large_strategy },
                ].map(({ title, info }) => (
                  <div
                    key={title}
                    className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-2"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-indigo-700">{title}</span>
                      <span className="rounded-full bg-indigo-100 px-2 py-0.5 font-mono text-[11px] font-bold text-indigo-700">
                        {info.count} chunks
                      </span>
                    </div>
                    <p className="font-mono text-[11px] text-slate-500">
                      chunk_size: {info.chunk_size}
                    </p>
                    <div className="rounded-lg border border-slate-200/80 bg-white p-2.5 text-xs leading-relaxed text-slate-700">
                      {info.sample || "(샘플 없음)"}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
