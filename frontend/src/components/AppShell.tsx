"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import {
  Activity,
  BarChart3,
  BookOpenCheck,
  LayoutDashboard,
  Menu,
  ShoppingBag,
  Sparkles,
  X,
} from "lucide-react";
import { checkBackendHealth } from "@/lib/api";

interface NavItem {
  href: string;
  label: string;
  sublabel: string;
  icon: React.ComponentType<{ className?: string }>;
  activeClass: string;
  badgeClass: string;
  dotClass: string;
}

const NAV_ITEMS: NavItem[] = [
  {
    href: "/",
    label: "Overview",
    sublabel: "통합 대시보드",
    icon: LayoutDashboard,
    activeClass: "bg-slate-900 text-white shadow-xs",
    badgeClass: "bg-slate-100 text-slate-700",
    dotClass: "bg-slate-400",
  },
  {
    href: "/chatbot",
    label: "사내 규정 챗봇",
    sublabel: "청킹 · 증분 적재 · 출처 검증",
    icon: BookOpenCheck,
    activeClass: "bg-indigo-600 text-white shadow-xs shadow-indigo-200",
    badgeClass: "bg-indigo-50 text-indigo-700",
    dotClass: "bg-indigo-500",
  },
  {
    href: "/recommend",
    label: "하이브리드 추천",
    sublabel: "BM25 · RRF · LLM 리랭킹",
    icon: ShoppingBag,
    activeClass: "bg-orange-600 text-white shadow-xs shadow-orange-200",
    badgeClass: "bg-orange-50 text-orange-700",
    dotClass: "bg-orange-500",
  },
  {
    href: "/evaluation",
    label: "RAGAS 평가",
    sublabel: "4대 지표 · 진단 · A/B 회귀",
    icon: BarChart3,
    activeClass: "bg-purple-600 text-white shadow-xs shadow-purple-200",
    badgeClass: "bg-purple-50 text-purple-700",
    dotClass: "bg-purple-500",
  },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [backendOnline, setBackendOnline] = useState<boolean | null>(null);

  useEffect(() => {
    let active = true;
    const probe = async () => {
      const ok = await checkBackendHealth();
      if (active) setBackendOnline(ok);
    };
    probe();
    const timer = setInterval(probe, 15000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);

  const SidebarContent = (
    <div className="flex h-full flex-col justify-between">
      <div>
        {/* 브랜드 로고 */}
        <div className="flex items-center gap-3 border-b border-slate-200/80 px-5 py-5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 via-purple-600 to-orange-500 text-white shadow-sm">
            <Sparkles className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-sm font-bold tracking-tight text-slate-900">
              Enterprise RAG
            </h1>
            <p className="text-xs text-slate-500">AI Search & Eval Studio</p>
          </div>
        </div>

        {/* 네비게이션 메뉴 */}
        <nav className="space-y-1.5 px-3 py-4">
          <p className="px-3 pb-1 text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
            Workspace
          </p>
          {NAV_ITEMS.map((item) => {
            const isActive = pathname === item.href;
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className={`group flex items-center gap-3 rounded-xl px-3 py-2.5 transition-all ${
                  isActive
                    ? item.activeClass
                    : "text-slate-600 hover:bg-slate-100/90 hover:text-slate-900"
                }`}
              >
                <Icon
                  className={`h-4 w-4 shrink-0 ${
                    isActive ? "text-white" : "text-slate-400 group-hover:text-slate-700"
                  }`}
                />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-semibold">{item.label}</div>
                  <div
                    className={`truncate text-[11px] ${
                      isActive ? "text-white/80" : "text-slate-400"
                    }`}
                  >
                    {item.sublabel}
                  </div>
                </div>
                {!isActive && (
                  <span className={`h-1.5 w-1.5 rounded-full ${item.dotClass} opacity-60`} />
                )}
              </Link>
            );
          })}
        </nav>
      </div>

      {/* 하단 FastAPI 서버 연결 상태 카드 */}
      <div className="border-t border-slate-200/80 p-4">
        <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
              <Activity className="h-3.5 w-3.5 text-slate-500" />
              FastAPI Backend
            </span>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                backendOnline === true
                  ? "bg-emerald-50 text-emerald-700"
                  : backendOnline === false
                    ? "bg-rose-50 text-rose-700"
                    : "bg-slate-100 text-slate-500"
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  backendOnline === true
                    ? "bg-emerald-500"
                    : backendOnline === false
                      ? "bg-rose-500"
                      : "bg-slate-400"
                }`}
              />
              {backendOnline === true
                ? "Online"
                : backendOnline === false
                  ? "Offline"
                  : "Checking"}
            </span>
          </div>
          <p className="mt-1.5 font-mono text-[11px] text-slate-500">
            127.0.0.1:8000 (PGVector)
          </p>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900">
      {/* 데스크톱 좌측 고정 사이드바 */}
      <aside className="hidden w-68 shrink-0 border-r border-slate-200/80 bg-white lg:block">
        <div className="sticky top-0 h-screen">{SidebarContent}</div>
      </aside>

      {/* 모바일 드로어 */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 w-72 bg-white shadow-xl">
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="absolute top-4 right-4 rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
              aria-label="메뉴 닫기"
            >
              <X className="h-5 w-5" />
            </button>
            {SidebarContent}
          </aside>
        </div>
      )}

      {/* 메인 콘텐츠 영역 */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* 모바일 상단 바 */}
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-200/80 bg-white/90 px-4 py-3 backdrop-blur-md lg:hidden">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-lg border border-slate-200 p-1.5 text-slate-700 hover:bg-slate-100"
              aria-label="메뉴 열기"
            >
              <Menu className="h-5 w-5" />
            </button>
            <span className="text-sm font-bold text-slate-900">Enterprise RAG Studio</span>
          </div>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
              backendOnline === true
                ? "bg-emerald-50 text-emerald-700"
                : "bg-slate-100 text-slate-500"
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                backendOnline === true ? "bg-emerald-500" : "bg-slate-400"
              }`}
            />
            {backendOnline === true ? "API Online" : "API Offline"}
          </span>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-7 sm:px-6 lg:px-8">
          {children}
        </main>
      </div>
    </div>
  );
}
