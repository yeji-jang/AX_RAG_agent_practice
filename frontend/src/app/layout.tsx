import type { Metadata } from "next";
import "./globals.css";
import { AppShell } from "@/components/AppShell";

export const metadata: Metadata = {
  title: "Enterprise RAG Studio | 사내 규정 챗봇 · 하이브리드 추천 · RAGAS 평가",
  description:
    "FastAPI + LangChain + PGVector 기반 엔터프라이즈 RAG 통합 실습 프론트엔드 대시보드",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ko">
      <body className="font-sans antialiased">
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
