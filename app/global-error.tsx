"use client"

import { HttpErrorView } from "@/components/errors/http-error-view"
import { ThemeProvider } from "@/components/layout/theme-provider"
import { t, type Messages } from "@/lib/i18n/t"
import ko from "@/locales/ko.json"
import "./fonts/pretendard/pretendard.css"
import "./globals.css"

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  const dictionary = ko as Messages
  const tx = (key: string, vars?: Record<string, string | number>) => t(dictionary, key, vars)

  return (
    <html lang="ko">
      <body className={"min-h-screen font-sans"}>
        <ThemeProvider>
          <div className="flex min-h-screen items-center">
            <HttpErrorView
              status={500}
              locale="ko"
              onRetry={reset}
              digest={error.digest}
              labels={{
                home: tx("errors.home"),
                goBack: tx("errors.goBack"),
                retry: tx("errors.retry"),
                login: tx("errors.login"),
                digest: tx("errors.digest"),
              }}
            />
          </div>
        </ThemeProvider>
      </body>
    </html>
  )
}
