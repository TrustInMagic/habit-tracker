import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import './globals.css';

export const metadata: Metadata = {
  title: 'Apex Goals — Personal Performance Tracker',
  description: 'A focused dashboard for tracking monthly goals, habits, and progress.',
};

export const viewport: Viewport = {
  themeColor: '#090a0f',
  colorScheme: 'dark',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
