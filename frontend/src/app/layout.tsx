import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'AegisRoute | Autonomous Disaster Logistics Command Center',
  description:
    'AI-Powered Emergency Response & Supply Chain Coordination Platform with Autonomous Multi-Agent Orchestration',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body className="bg-obsidian-950 text-slate-100 antialiased selection:bg-cyan-500/30 selection:text-cyan-200">
        {children}
      </body>
    </html>
  );
}
