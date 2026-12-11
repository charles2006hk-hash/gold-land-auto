// src/app/layout.tsx
import type { Metadata, Viewport } from "next"; 
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const fontSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const fontMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

// ★ viewport-fit=cover 讓畫面與底部 Tools Bar 完美貼齊螢幕物理盡頭
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover", 
  themeColor: "#F2F4F8", 
};

export const metadata: Metadata = {
  title: "Gold Land Auto DMS", 
  description: "Vehicle Management System for Gold Land Auto",
  manifest: "/manifest.json", 
  icons: {
    icon: '/GL_APPLOGO.png',
    apple: '/GL_APPLOGO.png',
  },
  appleWebApp: {
    capable: true, 
    title: "金田 DMS",
    statusBarStyle: "black-translucent",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-HK">
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `
              (function() {
                if (navigator.userAgent.indexOf('Windows') !== -1) {
                  document.documentElement.classList.add('is-windows');
                }
                function syncDeviceLayout() {
                  var w = window.innerWidth;
                  var h = (window.visualViewport && window.visualViewport.height) || window.innerHeight;
                  var isTouch = ('ontouchstart' in window) || (navigator.maxTouchPoints > 0) ||
                                (window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
                  var isDualSegment = window.matchMedia && (
                    window.matchMedia('(horizontal-viewport-segments: 2)').matches ||
                    window.matchMedia('(vertical-viewport-segments: 2)').matches
                  );

                  // ★ 精準區分：觸控設備專屬標記（桌面滑鼠版完全不受影響）
                  if (isTouch) {
                    document.documentElement.classList.add('is-touch-device');
                  } else {
                    document.documentElement.classList.remove('is-touch-device');
                  }

                  // ★ iPhone Duo 展開模式（包含直立展開 600~1180px、近正方形比例、雙屏 Segment 與橫向展開）
                  var aspect = w / Math.max(h, 1);
                  var isFoldableExpanded = isTouch && (
                    isDualSegment ||
                    (w >= 600 && w < 1280) ||
                    (w >= 540 && aspect >= 0.68 && aspect <= 1.55)
                  );

                  if (isFoldableExpanded) {
                    document.documentElement.classList.add('is-iphone-duo');
                  } else {
                    document.documentElement.classList.remove('is-iphone-duo');
                  }
                  document.documentElement.style.setProperty('--app-height', h + 'px');
                }
                syncDeviceLayout();
                window.addEventListener('resize', syncDeviceLayout);
                if (window.visualViewport) {
                  window.visualViewport.addEventListener('resize', syncDeviceLayout);
                }
                window.addEventListener('orientationchange', function() {
                  setTimeout(syncDeviceLayout, 100);
                  setTimeout(syncDeviceLayout, 300);
                  setTimeout(syncDeviceLayout, 500);
                });
              })();
            `,
          }}
        />
      </head>
      <body className={`${fontSans.variable} ${fontMono.variable} antialiased`}>
        {children}
      </body>
    </html>
  );
}
