import type { Metadata } from "next";
import { Inter, Playfair_Display } from "next/font/google";
import { QueryProvider } from "@/components/shared/query-provider";
import { Toaster } from "@/components/ui/toaster";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
});

const playfair = Playfair_Display({
  subsets: ["latin"],
  variable: "--font-playfair",
  style: ["normal", "italic"],
});

export const metadata: Metadata = {
  title: "GriefBridge — You Don't Have to Navigate This Alone",
  description:
    "GriefBridge combines AI grief support, estate document intelligence, and memory preservation into one compassionate platform for families navigating loss.",
  keywords: ["grief support", "estate planning", "bereavement", "AI companion", "memorial"],
  openGraph: {
    title: "GriefBridge",
    description: "AI-powered grief companion and estate intelligence platform",
    type: "website",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="dark">
      <body className={`${inter.variable} ${playfair.variable} antialiased`}>
        <QueryProvider>
          {children}
          <Toaster />
        </QueryProvider>
      </body>
    </html>
  );
}
