import type { Metadata } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import { AuthProvider } from "@/components/AuthProvider";
import { ThemeProvider } from "@/components/ThemeProvider";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
});

export const metadata: Metadata = {
  title: "EcoResolve · Smart Public & Private Issue Resolution",
  description:
    "Report campus, neighborhood, civic, and commercial issues with photo & voice, automatic contact lookup, duplicate grouping, and environmental savings.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${inter.variable} ${jetbrainsMono.variable}`} suppressHydrationWarning>
      <body className="min-h-screen bg-[#f5f7fb] font-sans text-slate-900 antialiased selection:bg-blue-500/20 selection:text-blue-900 dark:bg-[#060a13] dark:text-slate-100 dark:selection:bg-blue-500/30 dark:selection:text-blue-100">
        <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
          <div className="absolute -left-40 -top-40 h-[520px] w-[520px] rounded-full bg-blue-500/10 blur-[130px] dark:bg-blue-600/10" />
          <div className="absolute -right-40 top-10 h-[520px] w-[520px] rounded-full bg-emerald-500/10 blur-[130px]" />
          <div className="bg-bento-pattern absolute inset-0 opacity-75 dark:opacity-60" />
        </div>
        <ThemeProvider>
          <AuthProvider>{children}</AuthProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
