import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  BookOpenCheck,
  Database,
  Layers,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
} from "lucide-react";

const DOMAINS = [
  {
    href: "/chatbot",
    badge: "Domain 01 · /v1/chatbot",
    title: "사내 규정 RAG 챗봇",
    description:
      "문서 청킹 전략 비교부터 SHA-256 해시 증분 인덱싱, 부서 필터·유사도 임계치 검색, Structured Output 기반 출처 검증 답변까지 테스트합니다.",
    highlights: [
      "RecursiveCharacterTextSplitter 전략 비교",
      "SHA-256 해시 대조 중복 청크 스킵",
      "원본 메타데이터 기반 [1] 출처 환각 차단",
    ],
    icon: BookOpenCheck,
    accent: {
      border: "hover:border-indigo-300",
      badgeBg: "bg-indigo-50 text-indigo-700 border-indigo-200/80",
      iconBg: "bg-indigo-600 text-white shadow-indigo-200",
      dot: "bg-indigo-500",
      cta: "text-indigo-600 group-hover:text-indigo-700",
    },
  },
  {
    href: "/recommend",
    badge: "Domain 02 · /v1/recommend",
    title: "하이브리드 상품 추천",
    description:
      "1,000건 상품 카탈로그 배치 적재, 모델코드 특화 BM25 + PGVector RRF 가중치 실험, 고객 활동 로그 기반 질의 이원화 및 2단계 LLM 리랭킹을 시연합니다.",
    highlights: [
      "100건 배치 분할 증분 적재 & 중복 스킵",
      "모델코드 BM25 + Vector RRF 가중치 튜닝",
      "활동 로그 이원화 질의 + 스펙 1줄 압축",
    ],
    icon: ShoppingBag,
    accent: {
      border: "hover:border-orange-300",
      badgeBg: "bg-orange-50 text-orange-700 border-orange-200/80",
      iconBg: "bg-orange-600 text-white shadow-orange-200",
      dot: "bg-orange-500",
      cta: "text-orange-600 group-hover:text-orange-700",
    },
  },
  {
    href: "/evaluation",
    badge: "Domain 03 · /v1/evaluations",
    title: "RAGAS 평가 · 회귀 검증",
    description:
      "Golden QA 3유형 평가셋으로 4대 핵심 지표를 정량 측정하고, 실패 원인 자동 처방전과 Baseline 대비 Improved A/B 회귀 검증 리포트를 확인합니다.",
    highlights: [
      "Precision · Recall · Faithfulness · Relevancy",
      "RETRIEVAL / HALLUCINATION 자동 원인 진단",
      "Baseline vs Improved Δ 및 회귀 통과 게이트",
    ],
    icon: BarChart3,
    accent: {
      border: "hover:border-purple-300",
      badgeBg: "bg-purple-50 text-purple-700 border-purple-200/80",
      iconBg: "bg-purple-600 text-white shadow-purple-200",
      dot: "bg-purple-500",
      cta: "text-purple-600 group-hover:text-purple-700",
    },
  },
];

const ARCHITECTURE_PILLARS = [
  {
    icon: Database,
    title: "PGVector + BM25 Hybrid",
    desc: "의미 유사도와 정확한 모델코드 키워드 매칭을 RRF로 결합",
  },
  {
    icon: ShieldCheck,
    title: "Hallucination Defense",
    desc: "Structured Output + 원본 메타데이터 후처리 매핑으로 출처·가격 위조 차단",
  },
  {
    icon: Layers,
    title: "Quantitative CI Gate",
    desc: "RAGAS 4대 지표와 A/B 회귀 비교(Δ ≥ -0.02)로 개선 효과를 수치로 증명",
  },
];

export default function OverviewPage() {
  return (
    <div className="space-y-8">
      {/* 히어로 배너 */}
      <section className="relative overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-7 shadow-xs sm:p-9">
        <div className="pointer-events-none absolute -top-24 -right-24 h-64 w-64 rounded-full bg-gradient-to-br from-indigo-100 via-purple-100 to-orange-100 opacity-70 blur-3xl" />
        <div className="relative max-w-3xl space-y-4">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-semibold text-slate-700">
            <Sparkles className="h-3.5 w-3.5 text-indigo-600" />
            FastAPI · LangChain · PostgreSQL pgvector · RAGAS
          </span>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
            Enterprise RAG 통합 실습 스튜디오
          </h1>
          <p className="text-sm leading-relaxed text-slate-600 sm:text-base">
            문서 청킹·증분 인덱싱부터 하이브리드 RRF 검색, 고객 활동 로그 기반 Query Rewrite,
            2단계 LLM 리랭킹, 그리고 RAGAS 정량 회귀 평가까지 3개 핵심 도메인의 전 과정을
            실시간으로 조작하고 검증할 수 있는 통합 대시보드입니다.
          </p>
        </div>

        {/* 핵심 엔지니어링 3축 */}
        <div className="relative mt-7 grid gap-3 sm:grid-cols-3">
          {ARCHITECTURE_PILLARS.map((pillar) => {
            const Icon = pillar.icon;
            return (
              <div
                key={pillar.title}
                className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4"
              >
                <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                  <Icon className="h-4 w-4 text-slate-700" />
                  {pillar.title}
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                  {pillar.desc}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* 3개 도메인 카드 */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-slate-900">서비스 도메인</h2>
            <p className="text-xs text-slate-500">
              원하는 도메인을 선택해 FastAPI 엔드포인트와 연동된 워크스페이스를 실행하세요.
            </p>
          </div>
        </div>

        <div className="grid gap-5 lg:grid-cols-3">
          {DOMAINS.map((domain) => {
            const Icon = domain.icon;
            return (
              <Link
                key={domain.href}
                href={domain.href}
                className={`group flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md ${domain.accent.border}`}
              >
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <div
                      className={`flex h-11 w-11 items-center justify-center rounded-xl shadow-sm ${domain.accent.iconBg}`}
                    >
                      <Icon className="h-5 w-5" />
                    </div>
                    <span
                      className={`rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-semibold ${domain.accent.badgeBg}`}
                    >
                      {domain.badge}
                    </span>
                  </div>

                  <div>
                    <h3 className="text-lg font-bold text-slate-900">{domain.title}</h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                      {domain.description}
                    </p>
                  </div>

                  <ul className="space-y-2 border-t border-slate-100 pt-4">
                    {domain.highlights.map((item) => (
                      <li
                        key={item}
                        className="flex items-center gap-2 text-xs font-medium text-slate-600"
                      >
                        <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${domain.accent.dot}`} />
                        {item}
                      </li>
                    ))}
                  </ul>
                </div>

                <div
                  className={`mt-6 flex items-center gap-1.5 text-sm font-semibold transition-colors ${domain.accent.cta}`}
                >
                  워크스페이스 열기
                  <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                </div>
              </Link>
            );
          })}
        </div>
      </section>
    </div>
  );
}
