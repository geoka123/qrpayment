import { useEffect, useState } from "react"
import { Link } from "react-router-dom"
import { api, type Restaurant, type TableInfo, type Order } from "@/lib/api"
import { formatCurrency } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  QrCode, LayoutDashboard, Table2, Receipt, CreditCard,
  Loader2, ExternalLink, Copy,
} from "lucide-react"
import { useToast } from "@/hooks/use-toast"

// Demo restaurant ID
const DEMO_RESTAURANT_ID = "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11"

export function AdminDashboard() {
  const { toast } = useToast()
  const [restaurant, setRestaurant] = useState<Restaurant | null>(null)
  const [tables, setTables] = useState<TableInfo[]>([])
  const [orders, setOrders] = useState<Order[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    Promise.all([
      api.getRestaurant(DEMO_RESTAURANT_ID),
      api.getRestaurantTables(DEMO_RESTAURANT_ID),
      api.getRestaurantOrders(DEMO_RESTAURANT_ID),
    ]).then(([rest, tabs, ords]) => {
      setRestaurant(rest)
      setTables(tabs)
      setOrders(ords)
    }).catch(console.error)
      .finally(() => setLoading(false))
  }, [])

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <Loader2 className="h-10 w-10 animate-spin text-primary" />
      </div>
    )
  }

  const totalRevenue = orders
    .filter((o) => o.status === "paid")
    .reduce((sum, o) => sum + Number(o.total_amount), 0)

  const openOrders = orders.filter((o) => o.status === "open" || o.status === "partially_paid")
  const paidOrders = orders.filter((o) => o.status === "paid")

  const copyQrLink = (qrCode: string) => {
    const url = `${window.location.origin}/table/${qrCode}`
    navigator.clipboard.writeText(url)
    toast({ title: "Link Copied!", description: url })
  }

  return (
    <div className="container py-6 px-4 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <LayoutDashboard className="h-6 w-6" />
            {restaurant?.name || "Restaurant"} Dashboard
          </h1>
          <p className="text-muted-foreground">Manage tables, orders, and payments</p>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {[
          { label: "Tables", value: tables.length, icon: Table2 },
          { label: "Open Orders", value: openOrders.length, icon: Receipt },
          { label: "Paid Orders", value: paidOrders.length, icon: CreditCard },
          { label: "Revenue", value: formatCurrency(totalRevenue, restaurant?.currency), icon: CreditCard },
        ].map((stat) => (
          <Card key={stat.label}>
            <CardContent className="pt-6">
              <div className="flex items-center gap-3">
                <div className="flex items-center justify-center w-10 h-10 rounded-lg bg-primary/10">
                  <stat.icon className="h-5 w-5 text-primary" />
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">{stat.label}</p>
                  <p className="text-xl font-bold">{stat.value}</p>
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <Tabs defaultValue="tables">
        <TabsList>
          <TabsTrigger value="tables">Tables & QR Codes</TabsTrigger>
          <TabsTrigger value="orders">Orders</TabsTrigger>
        </TabsList>

        {/* Tables Tab */}
        <TabsContent value="tables" className="mt-4">
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {tables.map((table) => {
              const tableOrder = orders.find(
                (o) => o.table_id === table.id && (o.status === "open" || o.status === "partially_paid")
              )
              return (
                <Card key={table.id} className="hover:shadow-md transition-shadow">
                  <CardHeader className="pb-3">
                    <div className="flex items-center justify-between">
                      <CardTitle className="text-base">{table.table_label || `Table ${table.table_number}`}</CardTitle>
                      <Badge variant={table.status === "occupied" ? "default" : "secondary"}>
                        {table.status}
                      </Badge>
                    </div>
                    <CardDescription>QR: {table.qr_code}</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    {tableOrder && (
                      <div className="bg-muted/50 rounded-lg p-3 text-sm space-y-1">
                        <div className="flex justify-between">
                          <span>Order Total</span>
                          <strong>{formatCurrency(Number(tableOrder.total_amount), restaurant?.currency)}</strong>
                        </div>
                        <div className="flex justify-between">
                          <span>Paid</span>
                          <span className="text-green-600">{formatCurrency(Number(tableOrder.paid_amount), restaurant?.currency)}</span>
                        </div>
                        <div className="flex justify-between">
                          <span>Remaining</span>
                          <strong className="text-primary">{formatCurrency(Number(tableOrder.remaining_amount), restaurant?.currency)}</strong>
                        </div>
                      </div>
                    )}

                    <div className="flex gap-2">
                      <Button variant="outline" size="sm" className="flex-1" onClick={() => copyQrLink(table.qr_code)}>
                        <Copy className="mr-1 h-3 w-3" /> Copy Link
                      </Button>
                      <Link to={`/table/${table.qr_code}`} className="flex-1">
                        <Button variant="outline" size="sm" className="w-full">
                          <ExternalLink className="mr-1 h-3 w-3" /> View
                        </Button>
                      </Link>
                    </div>
                  </CardContent>
                </Card>
              )
            })}
          </div>
        </TabsContent>

        {/* Orders Tab */}
        <TabsContent value="orders" className="mt-4">
          <div className="space-y-3">
            {orders.length === 0 ? (
              <p className="text-center text-muted-foreground py-12">No orders yet</p>
            ) : (
              orders.map((order) => {
                const table = tables.find((t) => t.id === order.table_id)
                return (
                  <Card key={order.id}>
                    <CardContent className="pt-4 pb-4">
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="font-medium">
                            {table?.table_label || `Table ${table?.table_number}`}
                          </p>
                          <p className="text-sm text-muted-foreground">
                            {order.items.length} items &bull; {order.guest_count} guest{order.guest_count > 1 ? "s" : ""}
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="font-bold">{formatCurrency(Number(order.total_amount), restaurant?.currency)}</p>
                          <Badge
                            variant={
                              order.status === "paid" ? "success"
                                : order.status === "partially_paid" ? "warning"
                                : "secondary"
                            }
                          >
                            {order.status}
                          </Badge>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                )
              })
            )}
          </div>
        </TabsContent>
      </Tabs>
    </div>
  )
}
