import Script from 'next/script';
import { TelegramMiniApp } from '@/frontend/components/TelegramMiniApp';

export default function TelegramMiniAppPage() {
  return (
    <>
      <Script src="https://telegram.org/js/telegram-web-app.js" strategy="afterInteractive" />
      <TelegramMiniApp />
    </>
  );
}
