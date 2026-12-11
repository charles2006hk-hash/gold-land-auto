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

// ★ viewport-fit=cover 讓畫面與底部 Tools Bar 延伸貼齊螢幕物理盡頭
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#F2F4F8",
};

export const metadata: Metadata = {
  title: "Gold Land Auto DMS",
  description: "Vehicle Management System for Gold Land Auto",
  manifest: "/manifest.json",
  icons: {
    icon: "/GL_APPLOGO.png",
    apple: "/GL_APPLOGO.png",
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
                var rootEl = document.documentElement;
                if (navigator.userAgent.indexOf('Windows') !== -1) {
                  rootEl.classList.add('is-windows');
                }

                function syncDeviceLayout() {
                  var vv = window.visualViewport;
                  var w = (vv && vv.width) || window.innerWidth || document.documentElement.clientWidth;
                  var h = (vv && vv.height) || window.innerHeight || document.documentElement.clientHeight;

                  var isTouch = ('ontouchstart' in window) ||
                                (navigator.maxTouchPoints > 0) ||
                                (window.matchMedia && window.matchMedia('(pointer: coarse)').matches);

                  var isDualSegment = window.matchMedia && (
                    window.matchMedia('(horizontal-viewport-segments: 2)').matches ||
                    window.matchMedia('(vertical-viewport-segments: 2)').matches
                  );

                  var isLandscape = window.matchMedia
                    ? window.matchMedia('(orientation: landscape)').matches
                    : (w > h);

                  // ★ 1. 觸控設備隔離標記（桌面滑鼠版不掛載，100% 維持原樣）
                  if (isTouch) {
                    rootEl.classList.add('is-touch-device');
                  } else {
                    rootEl.classList.remove('is-touch-device');
                  }

                  // ★ 2. 直立 / 橫向狀態標記
                  if (isTouch && isLandscape && w < 1280) {
                    rootEl.classList.add('is-landscape');
                  } else {
                    rootEl.classList.remove('is-landscape');
                  }

                  // ★ 3. iPhone Duo 展開模式偵測（直立展開、近正方形比例、雙屏 Segment 與橫向展開）
                  var aspect = w / Math.max(h, 1);
                  var isFoldableExpanded = isTouch && (
                    isDualSegment ||
                    (w >= 600 && w < 1280) ||
                    (w >= 540 && aspect >= 0.68 && aspect <= 1.65)
                  );

                  if (isFoldableExpanded) {
                    rootEl.classList.add('is-iphone-duo');
                  } else {
                    rootEl.classList.remove('is-iphone-duo');
                  }

                  // ★ 4. 同步精確可視寬高，消除上下與左右空位
                  rootEl.style.setProperty('--app-height', h + 'px');
                  rootEl.style.setProperty('--app-width', w + 'px');
                }

                function scheduleMultiSync() {
                  syncDeviceLayout();
                  setTimeout(syncDeviceLayout, 60);
                  setTimeout(syncDeviceLayout, 220);
                  setTimeout(syncDeviceLayout, 450);
                }

                syncDeviceLayout();
                window.addEventListener('resize', syncDeviceLayout);
                if (window.visualViewport) {
                  window.visualViewport.addEventListener('resize', syncDeviceLayout);
                  window.visualViewport.addEventListener('scroll', syncDeviceLayout);
                }
                window.addEventListener('orientationchange', scheduleMultiSync);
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
