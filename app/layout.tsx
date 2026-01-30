import { RootProvider } from 'fumadocs-ui/provider/next';
import './global.css';
import { ChatBubble } from '@/components/chat-bubble';
import { Inter } from 'next/font/google';

const inter = Inter({
  subsets: ['latin'],
});

export default function Layout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="en" className={inter.className} suppressHydrationWarning>
      <body className="flex flex-col min-h-screen">
        <RootProvider>
          {children}
          <ChatBubble />
        </RootProvider>
      </body>
    </html>
  );
}
