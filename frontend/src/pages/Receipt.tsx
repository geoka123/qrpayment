import { useEffect, useState } from "react"
import { useParams, useSearchParams, Link } from "react-router-dom"
import { api, type Payment, type Invoice, type Order } from "@/lib/api"
import { formatCurrency, formatDate } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Separator } from "@/components/ui/separator"
import {
  CheckCircle, Download, Mail, Home, Loader2, Receipt as ReceiptIcon,
} from "lucide-react"

export function Receipt() {
  const { paymentId } = useParams<{ paymentId: string }>()
  const [searchParams] = useSearchParams()
  const isSplit = searchParams.get("split") === "true"
  const orderId = searchParams.get("order")

  const [payment, setPayment] = useState<Payment | null>(null)
  const [invoices, setInvoices] = useState<Invoice[]>([])
  const [order, setOrder] = useState<Order | null>(null)
  const [allPayments, setAllPayments] = useState<Payment[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!paymentId) return

    Promise.all([
      api.getPayment(paymentId),
      api.getPaymentInvoices(paymentId),
    ]).then(([pay, inv]) => {
      setPayment(pay)
      setInvoices(inv)

      // Load order and all payments if split
      const orderToLoad = orderId || pay.order_id
      if (orderToLoad) {
        api.getOrder(orderToLoad).then(setOrder)
        if (isSplit) {
          api.getOrderPayments(orderToLoad).then(setAllPayments)
        }
      }
    }).catch(console.error)
      .finally(() => setLoading(false))
  }, [paymentId])

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <Loader2 className="h-10 w-10 animate-spin text-primary" />
      </div>
    )
  }

  if (!payment) {
    return (
      <div className="container max-w-lg mx-auto py-16 text-center">
        <p>Payment not found.</p>
        <Link to="/"><Button variant="outline" className="mt-4">Go Home</Button></Link>
      </div>
    )
  }

  const clientInvoice = invoices.find((i) => i.invoice_type === "client")
  const currency = order?.currency || "EUR"

  return (
    <div className="container max-w-lg mx-auto py-6 px-4 space-y-6 animate-slide-up">
      {/* Success Header */}
      <div className="text-center space-y-3 py-6">
        <div className="animate-pulse-success inline-block">
          <CheckCircle className="h-16 w-16 text-green-500 mx-auto" />
        </div>
        <h1 className="text-2xl font-bold text-green-700">Payment Successful!</h1>
        <p className="text-muted-foreground">
          Your payment of <strong className="text-foreground">{formatCurrency(Number(payment.total_charged), currency)}</strong> has been processed.
        </p>
      </div>

      {/* Payment Details */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle className="text-lg flex items-center gap-2">
              <ReceiptIcon className="h-5 w-5" /> Receipt
            </CardTitle>
            <Badge variant="success">Completed</Badge>
          </div>
          {clientInvoice && (
            <CardDescription>Invoice: {clientInvoice.invoice_number}</CardDescription>
          )}
        </CardHeader>
        <CardContent className="space-y-4">
          {/* Restaurant info */}
          {clientInvoice && (
            <div>
              <p className="font-semibold">{clientInvoice.restaurant_name}</p>
              {clientInvoice.restaurant_address && (
                <p className="text-sm text-muted-foreground">{clientInvoice.restaurant_address}</p>
              )}
              {clientInvoice.restaurant_tax_id && (
                <p className="text-xs text-muted-foreground">Tax ID: {clientInvoice.restaurant_tax_id}</p>
              )}
            </div>
          )}

          <Separator />

          {/* Line Items */}
          {clientInvoice?.line_items && clientInvoice.line_items.length > 0 && (
            <div className="space-y-2">
              {clientInvoice.line_items.map((item: any, idx: number) => (
                <div key={idx} className="flex justify-between text-sm">
                  <span>
                    {item.quantity > 1 && <span className="text-muted-foreground">{item.quantity}× </span>}
                    {item.name}
                  </span>
                  <span>{formatCurrency(Number(item.total_price), currency)}</span>
                </div>
              ))}
              <Separator />
            </div>
          )}

          {/* Amounts */}
          <div className="space-y-1">
            <div className="flex justify-between text-sm">
              <span>Amount Paid</span>
              <span>{formatCurrency(Number(payment.amount), currency)}</span>
            </div>
            {Number(payment.tip_amount) > 0 && (
              <div className="flex justify-between text-sm text-muted-foreground">
                <span>Tip</span>
                <span>{formatCurrency(Number(payment.tip_amount), currency)}</span>
              </div>
            )}
            <Separator />
            <div className="flex justify-between font-bold text-lg pt-1">
              <span>Total Charged</span>
              <span className="text-primary">{formatCurrency(Number(payment.total_charged), currency)}</span>
            </div>
          </div>

          {/* Payment Info */}
          <div className="bg-muted/50 rounded-lg p-3 text-sm space-y-1">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Payment Method</span>
              <span className="capitalize">{payment.payment_method}</span>
            </div>
            {payment.payer_name && (
              <div className="flex justify-between">
                <span className="text-muted-foreground">Paid By</span>
                <span>{payment.payer_name}</span>
              </div>
            )}
            <div className="flex justify-between">
              <span className="text-muted-foreground">Date</span>
              <span>{payment.created_at ? formatDate(payment.created_at) : "Just now"}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Payment ID</span>
              <span className="font-mono text-xs">{payment.id.slice(0, 12)}...</span>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Order Status */}
      {order && (
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium">Order Status</span>
              <Badge variant={order.status === "paid" ? "success" : "warning"}>
                {order.status === "paid" ? "Fully Paid" : "Partially Paid"}
              </Badge>
            </div>
            {order.status !== "paid" && (
              <p className="text-sm text-muted-foreground mt-2">
                Remaining balance: <strong>{formatCurrency(Number(order.remaining_amount), currency)}</strong>
              </p>
            )}
          </CardContent>
        </Card>
      )}

      {/* Split Payment Summary */}
      {isSplit && allPayments.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Split Payment Summary</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {allPayments.map((p, idx) => (
              <div key={p.id} className="flex items-center justify-between text-sm">
                <span>{p.payer_name || `Person ${idx + 1}`}</span>
                <div className="flex items-center gap-2">
                  <span>{formatCurrency(Number(p.total_charged), currency)}</span>
                  <Badge variant={p.status === "completed" ? "success" : "outline"} className="text-xs">
                    {p.status}
                  </Badge>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* Actions */}
      <div className="space-y-3 pb-6">
        {payment.payer_email && (
          <Button variant="outline" className="w-full">
            <Mail className="mr-2 h-4 w-4" /> Receipt Sent to {payment.payer_email}
          </Button>
        )}
        <Link to="/" className="block">
          <Button variant="outline" className="w-full">
            <Home className="mr-2 h-4 w-4" /> Back to Home
          </Button>
        </Link>
      </div>
    </div>
  )
}
