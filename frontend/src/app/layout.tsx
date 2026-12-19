import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "DealMind — Deal intelligence with context",
  description: "Capture deal context and prepare evidence-grounded next steps.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full">{children}</body>
    </html>
  );
}
