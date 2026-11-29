import { Lora } from 'next/font/google';
import './globals.css';
import './store.css';
import { AppProvider } from '@/context/AppContext';
import { A11yProvider } from '@/context/A11yContext';
import A11yAssistant from '@/components/A11yAssistant';
import { NovaChatProvider } from '@/context/NovaChatContext';
import NovaChat from '@/components/NovaChat';
import SiteFrame from '@/components/SiteFrame';
import AuthModal from '@/components/AuthModal';
import Toast from '@/components/Toast';

// Serif de la marca (logo y banner) para títulos.
const display = Lora({ subsets: ['latin'], weight: ['500', '600', '700'], variable: '--font-display', display: 'swap' });

export const metadata = { title: 'NovaTech — Tecnología con carácter', description: 'Tienda de tecnología: laptops, monitores, celulares, teclados, mouse y más.' };

export default function RootLayout({ children }) {
  return (
    <html lang="es" className={display.variable}>
      <body>
        <AppProvider>
          <NovaChatProvider>
          <A11yProvider>
            <SiteFrame>{children}</SiteFrame>
            <AuthModal />
            <A11yAssistant />
            <NovaChat />
            <Toast />
          </A11yProvider>
          </NovaChatProvider>
        </AppProvider>
      </body>
    </html>
  );
}
