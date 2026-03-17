import { Outlet, Link } from "react-router-dom"
import { Zap } from "lucide-react"

export function Layout() {
  return (
    <div className="min-h-screen flex flex-col bg-background">
      {/* Header */}
      <header className="sticky top-0 z-40 w-full border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
        <div className="container flex h-14 items-center">
          <Link to="/" className="flex items-center gap-2 font-bold text-lg">
            <div className="flex items-center justify-center w-8 h-8 rounded-lg swiftpay-gradient">
              <Zap className="h-5 w-5 text-white" />
            </div>
            <span className="text-primary">Swift</span>
            <span>Pay</span>
          </Link>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1">
        <Outlet />
      </main>

      {/* Footer */}
      <footer className="border-t py-4 text-center text-sm text-muted-foreground">
        <p>SwiftPay &mdash; Scan, Split & Pay Instantly</p>
      </footer>
    </div>
  )
}
