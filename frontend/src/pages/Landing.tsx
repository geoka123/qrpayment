import { Link } from "react-router-dom"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Zap, QrCode, CreditCard, Receipt, Users, ShieldCheck } from "lucide-react"

export function Landing() {
  return (
    <div className="flex flex-col">
      {/* Hero Section */}
      <section className="relative overflow-hidden">
        <div className="swiftpay-gradient absolute inset-0 opacity-5" />
        <div className="container relative py-20 md:py-32 flex flex-col items-center text-center gap-8">
          <div className="flex items-center gap-3">
            <div className="flex items-center justify-center w-16 h-16 rounded-2xl swiftpay-gradient shadow-lg">
              <Zap className="h-9 w-9 text-white" />
            </div>
          </div>
          <h1 className="text-4xl md:text-6xl font-bold tracking-tight max-w-3xl">
            Pay Your Restaurant Bill{" "}
            <span className="text-primary">Instantly</span>
          </h1>
          <p className="text-lg md:text-xl text-muted-foreground max-w-2xl">
            Scan the QR code at your table, review your order, split the bill with friends,
            and pay — all from your phone. No waiting for the waiter.
          </p>
          <div className="flex gap-4 flex-wrap justify-center">
            <Link to="/demo">
              <Button size="xl" className="swiftpay-gradient border-0 text-white shadow-lg hover:shadow-xl transition-shadow">
                <QrCode className="mr-2 h-5 w-5" />
                Try Demo
              </Button>
            </Link>
            <Link to="/admin">
              <Button size="xl" variant="outline">
                Restaurant Dashboard
              </Button>
            </Link>
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section className="container py-16 md:py-24">
        <h2 className="text-3xl font-bold text-center mb-12">How It Works</h2>
        <div className="grid md:grid-cols-3 gap-8 max-w-4xl mx-auto">
          {[
            {
              icon: QrCode,
              title: "1. Scan QR Code",
              desc: "Simply scan the QR code on your table with your phone camera. No app download needed.",
            },
            {
              icon: Users,
              title: "2. Review & Split",
              desc: "See your full order. Pay in full or split the bill easily with your group.",
            },
            {
              icon: CreditCard,
              title: "3. Pay & Go",
              desc: "Pay securely with your card. Get instant receipts for everyone.",
            },
          ].map((step) => (
            <Card key={step.title} className="text-center border-0 shadow-none">
              <CardContent className="pt-6 flex flex-col items-center gap-4">
                <div className="flex items-center justify-center w-14 h-14 rounded-2xl bg-primary/10">
                  <step.icon className="h-7 w-7 text-primary" />
                </div>
                <h3 className="font-semibold text-lg">{step.title}</h3>
                <p className="text-muted-foreground">{step.desc}</p>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>

      {/* Features */}
      <section className="bg-muted/50 py-16 md:py-24">
        <div className="container">
          <h2 className="text-3xl font-bold text-center mb-12">Built for Everyone</h2>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6 max-w-5xl mx-auto">
            {[
              { icon: Users, title: "Bill Splitting", desc: "Split by amount, per person, or by items" },
              { icon: Receipt, title: "Instant Invoices", desc: "Digital receipts sent to your email" },
              { icon: ShieldCheck, title: "Secure Payments", desc: "Bank-level encryption & PCI compliance" },
              { icon: Zap, title: "PDA Integration", desc: "Real-time sync with restaurant systems" },
              { icon: CreditCard, title: "Multi-Payment", desc: "Cards, Apple Pay, Google Pay" },
              { icon: QrCode, title: "No App Needed", desc: "Works directly in your phone's browser" },
            ].map((f) => (
              <Card key={f.title} className="hover:shadow-md transition-shadow">
                <CardContent className="pt-6 flex gap-4">
                  <div className="flex items-center justify-center w-10 h-10 rounded-lg bg-primary/10 shrink-0">
                    <f.icon className="h-5 w-5 text-primary" />
                  </div>
                  <div>
                    <h3 className="font-semibold">{f.title}</h3>
                    <p className="text-sm text-muted-foreground mt-1">{f.desc}</p>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* Demo QR Codes */}
      <section className="container py-16 md:py-24">
        <h2 className="text-3xl font-bold text-center mb-4">Try It Now</h2>
        <p className="text-center text-muted-foreground mb-12">
          Click on any demo table to see SwiftPay in action
        </p>
        <div className="grid sm:grid-cols-3 lg:grid-cols-5 gap-4 max-w-4xl mx-auto">
          {[
            { code: "TG-T001", label: "Main Hall - Table 1", status: "occupied" },
            { code: "TG-T002", label: "Main Hall - Table 2", status: "available" },
            { code: "TG-T003", label: "Patio - Table 3", status: "occupied" },
            { code: "TG-T004", label: "Patio - Table 4", status: "available" },
            { code: "TG-T005", label: "VIP Room - Table 5", status: "available" },
          ].map((table) => (
            <Link key={table.code} to={`/table/${table.code}`}>
              <Card className={`text-center hover:shadow-lg transition-all cursor-pointer ${table.status === "occupied" ? "ring-2 ring-primary" : ""}`}>
                <CardContent className="pt-6 pb-4 flex flex-col items-center gap-2">
                  <QrCode className="h-12 w-12 text-primary" />
                  <p className="text-xs font-medium">{table.label}</p>
                  <span className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                    table.status === "occupied"
                      ? "bg-primary/10 text-primary"
                      : "bg-muted text-muted-foreground"
                  }`}>
                    {table.status}
                  </span>
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      </section>
    </div>
  )
}
