import type { Metadata } from "next";
import { Inter, Geist_Mono } from "next/font/google";
import "./globals.css";

// Inter is the Schedaddle brand typeface. The CSS variable keeps its original
// name so globals.css (--font-sans: var(--font-geist-sans)) stays untouched.
const inter = Inter({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: {
    default: "Schedaddle",
    template: "%s \u00b7 Schedaddle",
  },
  description:
    "Scheduling that works for teams who work shifts. Find a time that works, share the schedule, and stop chasing people across five apps.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${inter.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
