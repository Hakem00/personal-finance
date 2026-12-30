import {
  ScrollViewStyleReset,
  useServerDocumentContext,
} from 'expo-router/html';
import type { PropsWithChildren } from 'react';

export default function Root({ children }: PropsWithChildren) {
  const {
    headNodes,
    bodyNodes,
    htmlAttributes,
    bodyAttributes,
  } = useServerDocumentContext();

  return (
    <html lang="th" {...htmlAttributes}>
      <head>
        <meta charSet="utf-8" />
        <meta httpEquiv="X-UA-Compatible" content="IE=edge" />
        <meta
          name="viewport"
          content="width=device-width, initial-scale=1, shrink-to-fit=no, viewport-fit=cover"
        />
        <title>Personal Finance &amp; Life Notes</title>
        <meta name="theme-color" content="#000000" />
        <meta
          name="description"
          content="แอปจัดการการเงินส่วนบุคคลและบันทึกชีวิต ใช้งานแบบ Offline"
        />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta
          name="apple-mobile-web-app-status-bar-style"
          content="black-translucent"
        />
        <meta name="apple-mobile-web-app-title" content="Personal Finance" />

        <link rel="manifest" href="/personal-finance/manifest.webmanifest?v=5" />
        <link
          rel="apple-touch-icon"
          href="/personal-finance/icons/icon-192-v5.png"
        />
        <link
          rel="apple-touch-icon"
          sizes="192x192"
          href="/personal-finance/icons/icon-192-v5.png"
        />
        <link
          rel="apple-touch-icon"
          sizes="512x512"
          href="/personal-finance/icons/icon-512-v5.png"
        />

        <script
          dangerouslySetInnerHTML={{
            __html: `
              (function () {
                try {
                  var redirectPath = sessionStorage.getItem('pfn_spa_redirect');
                  if (redirectPath && redirectPath.indexOf('/personal-finance/') === 0) {
                    sessionStorage.removeItem('pfn_spa_redirect');
                    window.history.replaceState(null, '', redirectPath);
                  }
                } catch (e) {}
              })();
            `,
          }}
        />

        <ScrollViewStyleReset />

        <style
          dangerouslySetInnerHTML={{
            __html: `
              html, body {
                min-height: 100%;
                background-color: #000000;
                color: #F5F5F7;
                -webkit-font-smoothing: antialiased;
                -moz-osx-font-smoothing: grayscale;
              }

              body {
                margin: 0;
              }
            `,
          }}
        />

        {headNodes}
      </head>

      <body {...bodyAttributes}>
        {children}
        {bodyNodes}

        <script
          dangerouslySetInnerHTML={{
            __html: `
              (function () {
                var RELOAD_KEY = 'pfn_chunk_reload_at';
                function triggerSafeReload() {
                  try {
                    var last = Number(sessionStorage.getItem(RELOAD_KEY) || '0');
                    var now = Date.now();
                    if (now - last < 15000) return;
                    sessionStorage.setItem(RELOAD_KEY, String(now));
                  } catch (e) {}
                  window.location.reload();
                }

                function isStaleChunkMessage(msg) {
                  if (!msg) return false;
                  var text = String(msg);
                  return (
                    text.indexOf('AsyncRequireError') !== -1 ||
                    text.indexOf('ChunkLoadError') !== -1 ||
                    text.indexOf('Loading module') !== -1 ||
                    text.indexOf('Loading chunk') !== -1
                  );
                }

                window.addEventListener('unhandledrejection', function (event) {
                  var reason = event && event.reason;
                  var msg = reason && (reason.message || reason.name || reason);
                  if (isStaleChunkMessage(msg)) {
                    triggerSafeReload();
                  }
                });

                window.addEventListener('error', function (event) {
                  var msg =
                    (event && event.message) ||
                    (event && event.error && event.error.message);
                  if (isStaleChunkMessage(msg)) {
                    triggerSafeReload();
                  }
                });

                if ('serviceWorker' in navigator) {
                  var hadController = Boolean(navigator.serviceWorker.controller);
                  navigator.serviceWorker.addEventListener(
                    'controllerchange',
                    function () {
                      if (hadController) {
                        triggerSafeReload();
                      }
                      hadController = true;
                    }
                  );

                  window.addEventListener('load', function () {
                    navigator.serviceWorker
                      .register('/personal-finance/service-worker.js', {
                        scope: '/personal-finance/',
                        updateViaCache: 'none',
                      })
                      .then(function (reg) {
                        reg.update().catch(function () {});
                      })
                      .catch(function (error) {
                        console.error(
                          'Service Worker registration failed:',
                          error
                        );
                      });
                  });
                }
              })();
            `,
          }}
        />
      </body>
    </html>
  );
}
