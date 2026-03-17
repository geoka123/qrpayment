import { useEffect, useState } from "react"
import { useParams, useNavigate } from "react-router-dom"
import { api, type TableWithOrder } from "@/lib/api"
import { formatCurrency } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Separator } from "@/components/ui/separator"
import {
  UtensilsCrossed, Wine, Cake, Coffee, CreditCard, Users, Loader2, AlertCircle, MapPin,
} from "lucide-react"

const categoryIcons: Record<string, typeof UtensilsCrossed> = {
  food: UtensilsCrossed,
  beverage: Wine,
  dessert: Cake,
  default: Coffee,
}

export function TableView() {
  const { qrCode } = useParams<{ qrCode: string }>()
  const navigate = useNavigate()
  const [data, setData] = useState<TableWithOrder | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")

  useEffect(() => {
    if (!qrCode) return
    setLoading(true)
    api.getTableByQR(qrCode)
      .then(setData)
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false))
  }, [qrCode])

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="text-center space-y-4">
          <Loader2 className="h-10 w-10 animate-spin text-primary mx-auto" />
          <p className="text-muted-foreground">Loading your table...</p>
        </div>
      </div>
    )
  }

  if (error || !data) {
    return (
      <div className="container max-w-lg mx-auto py-16 text-center space-y-4">
        <AlertCircle className="h-12 w-12 text-destructive mx-auto" />
        <h2 className="text-xl font-semibold">Table Not Found</h2>
        <p className="text-muted-foreground">{error || "Invalid QR code. Please try scanning again."}</p>
        <Button variant="outline" onClick={() => navigate("/")}>Go Home</Button>
      </div>
    )
  }

  const { table, restaurant, active_order: order } = data
  const currency = order?.currency || restaurant.currency || "EUR"

  if (!order) {
    return (
      <div className="container max-w-lg mx-auto py-16 text-center space-y-4">
        <UtensilsCrossed className="h-12 w-12 text-muted-foreground mx-auto" />
        <h2 className="text-xl font-semibold">No Active Order</h2>
        <p className="text-muted-foreground">
          There&apos;s no active order for {table.table_label || `Table ${table.table_number}`} at the moment.
          Please ask your waiter if you&apos;ve placed an order.
        </p>
      </div>
    )
  }

  const remaining = Number(order.remaining_amount)
  const isPaid = order.status === "paid"

  // Group items by category
  const grouped = order.items.reduce<Record<string, typeof order.items>>((acc, item) => {
    const cat = item.category || "other"
    if (!acc[cat]) acc[cat] = []
    acc[cat].push(item)
    return acc
  }, {})

  return (
    <div className="container max-w-lg mx-auto py-6 px-4 space-y-6 animate-slide-up">
      {/* Restaurant & Table Header */}
      <div className="text-center space-y-2">
        <h1 className="text-2xl font-bold">{restaurant.name}</h1>
        {restaurant.address && (
          <p className="text-sm text-muted-foreground flex items-center justify-center gap-1">
            <MapPin className="h-3 w-3" /> {restaurant.address}
          </p>
        )}
        <Badge variant="secondary" className="text-sm">
          {table.table_label || `Table ${table.table_number}`}
        </Badge>
      </div>

      {/* Order Status */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <CardTitle className="text-lg">Your Order</CardTitle>
            <Badge variant={isPaid ? "success" : order.status === "partially_paid" ? "warning" : "default"}>
              {isPaid ? "Paid" : order.status === "partially_paid" ? "Partially Paid" : "Open"}
            </Badge>
          </div>
          <CardDescription>
            {order.guest_count} guest{order.guest_count > 1 ? "s" : ""} &bull; Order #{order.pda_order_id || order.id.slice(0, 8)}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* Items grouped by category */}
          {Object.entries(grouped).map(([category, items]) => {
            const Icon = categoryIcons[category] || categoryIcons.default
            return (
              <div key={category}>
                <div className="flex items-center gap-2 mb-2">
                  <Icon className="h-4 w-4 text-muted-foreground" />
                  <span className="text-sm font-medium text-muted-foreground capitalize">{category}</span>
                </div>
                <div className="space-y-2">
                  {items.map((item) => (
                    <div key={item.id} className="flex justify-between items-start">
                      <div className="flex-1">
                        <p className="font-medium text-sm">
                          {item.quantity > 1 && <span className="text-muted-foreground">{item.quantity}× </span>}
                          {item.name}
                        </p>
                        {item.description && (
                          <p className="text-xs text-muted-foreground">{item.description}</p>
                        )}
                      </div>
                      <span className="text-sm font-medium ml-4">
                        {formatCurrency(Number(item.unit_price) * item.quantity, currency)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )
          })}

          <Separator />

          {/* Totals */}
          <div className="space-y-1">
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">Subtotal</span>
              <span>{formatCurrency(Number(order.total_amount) - Number(order.tax_amount), currency)}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">Tax</span>
              <span>{formatCurrency(Number(order.tax_amount), currency)}</span>
            </div>
            {Number(order.paid_amount) > 0 && (
              <div className="flex justify-between text-sm text-green-600">
                <span>Already Paid</span>
                <span>-{formatCurrency(Number(order.paid_amount), currency)}</span>
              </div>
            )}
            <Separator />
            <div className="flex justify-between font-bold text-lg pt-1">
              <span>{Number(order.paid_amount) > 0 ? "Remaining" : "Total"}</span>
              <span className="text-primary">{formatCurrency(remaining, currency)}</span>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Payment Actions */}
      {!isPaid && (
        <div className="space-y-3">
          <Button
            size="xl"
            className="w-full swiftpay-gradient border-0 text-white shadow-lg hover:shadow-xl transition-shadow"
            onClick={() => navigate(`/pay/${order.id}?mode=full`)}
          >
            <CreditCard className="mr-2 h-5 w-5" />
            Pay Full Amount — {formatCurrency(remaining, currency)}
          </Button>

          <Button
            size="lg"
            variant="outline"
            className="w-full"
            onClick={() => navigate(`/pay/${order.id}?mode=split`)}
          >
            <Users className="mr-2 h-5 w-5" />
            Split the Bill
          </Button>
        </div>
      )}

      {isPaid && (
        <Card className="bg-green-50 border-green-200">
          <CardContent className="pt-6 text-center">
            <div className="text-4xl mb-2">&#10003;</div>
            <h3 className="font-semibold text-green-800">Payment Complete!</h3>
            <p className="text-sm text-green-600 mt-1">Thank you for dining with us.</p>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
