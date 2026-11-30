import type { Metadata } from "next";
import Link from "next/link";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import "./globals.css";

export const metadata: Metadata = {
  title: "Language Tutor · dTelecom",
  description: "Practice a language out loud with a live AI tutor and follow along with the transcript.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className={GeistSans.variable + " " + GeistMono.variable}>
        <header className="masthead">
          <Link href="/" className="brand" aria-label="Language Tutor home">
            <span className="soundmark" aria-hidden="true"><i /><i /><i /><i /><i /></span>
            Language Tutor
          </Link>
          <a className="platform" href="https://dtelecom.org">dTelecom <span aria-hidden="true">↗</span></a>
        </header>
        {children}
      </body>
    </html>
  );
}
