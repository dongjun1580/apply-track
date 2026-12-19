import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Apply Track",
  description: "지원 준비부터 전형 관리까지, 취업 지원 현황 관리 서비스",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ko">
      <body>{children}</body>
    </html>
  );
}
