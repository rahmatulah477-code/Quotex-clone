import './globals.css';
import { Toaster } from '@/components/ui/sonner';

export const metadata = {
  title: 'TRADING LITE — Online Trading Platform',
  description: 'Trade 400+ assets with low minimums. Demo & Live accounts.',
};

export const viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: 'cover',
};

const App = ({ children }) => {
  return (
    <html lang="en" className="dark">
      <head>
        <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap" rel="stylesheet" />
      </head>
      <body className="bg-[#0c1015] text-foreground antialiased min-h-screen overscroll-none">
        {children}
        <Toaster richColors position="top-right" theme="dark" />
      </body>
    </html>
  );
};

export default App;
