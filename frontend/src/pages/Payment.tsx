import { useEffect, useState } from "react"
import { useParams, useSearchParams, useNavigate } from "react-router-dom"
import { api, type Order, type Payment as PaymentType } from "@/lib/api"
import { formatCurrency } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { Separator } from "@/components/ui/separator"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useToast } from "@/hooks/use-toast"
import {
  Loader2, CreditCard, ArrowLeft, Plus, Minus, User, Mail,
} from "lucide-react"

const TIP_OPTIONS = [0, 5, 10, 15, 20]

interface SplitEntry {
  id: string
  payer_name: string
  payer_email: string
  amount: string
  tip_percent: number
}

export function Payment() {
  const { orderId } = useParams<{ orderId: string }>()
  const [searchParams] = useSearchParams()
  const mode = searchParams.get("mode") || "full"
  const navigate = useNavigate()
  const { toast } = useToast()

  const [order, setOrder] = useState<Order | null>(null)
  const [loading, setLoading] = useState(true)
  const [processing, setProcessing] = useState(false)

  // Payment form state
  const [payerName, setPayerName] = useState("")
  const [payerEmail, setPayerEmail] = useState("")
  const [tipPercent, setTipPercent] = useState(0)
  const [customAmount, setCustomAmount] = useState("")

  // Split payment state
  const [splits, setSplits] = useState<SplitEntry[]>([
    { id: "1", payer_name: "", payer_email: "", amount: "", tip_percent: 0 },
    { id: "2", payer_name: "", payer_email: "", amount: "", tip_percent: 0 },
  ])
  const [splitMode, setSplitMode] = useState<"equal" | "custom">("equal")

  useEffect(() => {
    if (!orderId) return
    api.getOrder(orderId)
      .then(setOrder)
      .catch((err) => toast({ title: "Error", description: err.message, variant: "destructive" }))
      .finally(() => setLoading(false))
  }, [orderId])

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <Loader2 className="h-10 w-10 animate-spin text-primary" />
      </div>
    )
  }

  if (!order) {
    return (
      <div className="container max-w-lg mx-auto py-16 text-center">
        <p>Order not found.</p>
        <Button variant="outline" onClick={() => navigate("/")} className="mt-4">Go Home</Button>
      </div>
    )
  }

  const remaining = Number(order.remaining_amount)
  const currency = order.currency || "EUR"

  // Full payment handlers
  const tipAmount = remaining * (tipPercent / 100)
  const totalFull = remaining + tipAmount

  const handleFullPayment = async () => {
    setProcessing(true)
    try {
      const payment = await api.createPayment({
        order_id: order.id,
        amount: remaining,
        tip_amount: tipAmount,
        payment_method: "card",
        payer_name: payerName || undefined,
        payer_email: payerEmail || undefined,
        is_full_payment: true,
      })
      navigate(`/receipt/${payment.id}`)
    } catch (err: any) {
      toast({ title: "Payment Failed", description: err.message, variant: "destructive" })
    } finally {
      setProcessing(false)
    }
  }

  // Custom partial payment
  const customAmountNum = parseFloat(customAmount) || 0
  const customTip = customAmountNum * (tipPercent / 100)
  const totalCustom = customAmountNum + customTip

  const handlePartialPayment = async () => {
    if (customAmountNum <= 0 || customAmountNum > remaining) {
      toast({ title: "Invalid Amount", description: `Enter an amount between 0.01 and ${formatCurrency(remaining, currency)}`, variant: "destructive" })
      return
    }
    setProcessing(true)
    try {
      const payment = await api.createPayment({
        order_id: order.id,
        amount: customAmountNum,
        tip_amount: customTip,
        payment_method: "card",
        payer_name: payerName || undefined,
        payer_email: payerEmail || undefined,
        is_full_payment: false,
      })
      navigate(`/receipt/${payment.id}`)
    } catch (err: any) {
      toast({ title: "Payment Failed", description: err.message, variant: "destructive" })
    } finally {
      setProcessing(false)
    }
  }

  // Split payment handlers
  const addSplit = () => {
    setSplits([...splits, {
      id: Date.now().toString(),
      payer_name: "",
      payer_email: "",
      amount: "",
      tip_percent: 0,
    }])
  }

  const removeSplit = (id: string) => {
    if (splits.length <= 2) return
    setSplits(splits.filter((s) => s.id !== id))
  }

  const updateSplit = (id: string, field: keyof SplitEntry, value: string | number) => {
    setSplits(splits.map((s) => (s.id === id ? { ...s, [field]: value } : s)))
  }

  const equalPerPerson = remaining / splits.length

  const handleSplitPayment = async () => {
    const splitData = splits.map((s) => {
      const amount = splitMode === "equal" ? equalPerPerson : parseFloat(s.amount) || 0
      return {
        payer_name: s.payer_name || undefined,
        payer_email: s.payer_email || undefined,
        amount,
        tip_amount: amount * (s.tip_percent / 100),
      }
    })

    const totalSplit = splitData.reduce((sum, s) => sum + s.amount, 0)
    if (Math.abs(totalSplit - remaining) > 0.01 && splitMode === "custom") {
      toast({
        title: "Split Doesn't Add Up",
        description: `Total split (${formatCurrency(totalSplit, currency)}) must equal remaining (${formatCurrency(remaining, currency)})`,
        variant: "destructive",
      })
      return
    }

    setProcessing(true)
    try {
      const payments = await api.createSplitPayment({
        order_id: order.id,
        payment_method: "card",
        splits: splitData,
      })
      // Navigate to first payment receipt
      if (payments.length > 0) {
        navigate(`/receipt/${payments[0].id}?split=true&order=${order.id}`)
      }
    } catch (err: any) {
      toast({ title: "Payment Failed", description: err.message, variant: "destructive" })
    } finally {
      setProcessing(false)
    }
  }

  return (
    <div className="container max-w-lg mx-auto py-6 px-4 space-y-6 animate-slide-up">
      {/* Back button */}
      <Button variant="ghost" size="sm" onClick={() => navigate(-1)}>
        <ArrowLeft className="mr-2 h-4 w-4" /> Back to Order
      </Button>

      {/* Order Summary */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-lg">Payment</CardTitle>
          <CardDescription>
            Order #{order.pda_order_id || order.id.slice(0, 8)} &bull; Remaining: <strong className="text-primary">{formatCurrency(remaining, currency)}</strong>
          </CardDescription>
        </CardHeader>
      </Card>

      <Tabs defaultValue={mode === "split" ? "split" : "full"} className="w-full">
        <TabsList className="grid w-full grid-cols-3">
          <TabsTrigger value="full">Pay Full</TabsTrigger>
          <TabsTrigger value="partial">Pay Part</TabsTrigger>
          <TabsTrigger value="split">Split Bill</TabsTrigger>
        </TabsList>

        {/* ─── Full Payment ─── */}
        <TabsContent value="full" className="space-y-4 mt-4">
          <Card>
            <CardContent className="pt-6 space-y-4">
              {/* Payer Info */}
              <div className="space-y-3">
                <div>
                  <Label htmlFor="name">Name (optional)</Label>
                  <div className="relative mt-1">
                    <User className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                    <Input id="name" placeholder="Your name" className="pl-9" value={payerName} onChange={(e) => setPayerName(e.target.value)} />
                  </div>
                </div>
                <div>
                  <Label htmlFor="email">Email (for receipt)</Label>
                  <div className="relative mt-1">
                    <Mail className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                    <Input id="email" type="email" placeholder="your@email.com" className="pl-9" value={payerEmail} onChange={(e) => setPayerEmail(e.target.value)} />
                  </div>
                </div>
              </div>

              <Separator />

              {/* Tip Selection */}
              <div>
                <Label>Add a tip</Label>
                <div className="grid grid-cols-5 gap-2 mt-2">
                  {TIP_OPTIONS.map((pct) => (
                    <Button
                      key={pct}
                      variant={tipPercent === pct ? "default" : "outline"}
                      size="sm"
                      onClick={() => setTipPercent(pct)}
                      className={tipPercent === pct ? "swiftpay-gradient border-0 text-white" : ""}
                    >
                      {pct === 0 ? "No tip" : `${pct}%`}
                    </Button>
                  ))}
                </div>
              </div>

              <Separator />

              {/* Summary */}
              <div className="space-y-1">
                <div className="flex justify-between text-sm">
                  <span>Bill Amount</span>
                  <span>{formatCurrency(remaining, currency)}</span>
                </div>
                {tipAmount > 0 && (
                  <div className="flex justify-between text-sm text-muted-foreground">
                    <span>Tip ({tipPercent}%)</span>
                    <span>{formatCurrency(tipAmount, currency)}</span>
                  </div>
                )}
                <Separator />
                <div className="flex justify-between font-bold text-lg pt-1">
                  <span>Total</span>
                  <span className="text-primary">{formatCurrency(totalFull, currency)}</span>
                </div>
              </div>

              <Button
                size="xl"
                className="w-full swiftpay-gradient border-0 text-white"
                disabled={processing}
                onClick={handleFullPayment}
              >
                {processing ? <Loader2 className="mr-2 h-5 w-5 animate-spin" /> : <CreditCard className="mr-2 h-5 w-5" />}
                Pay {formatCurrency(totalFull, currency)}
              </Button>
            </CardContent>
          </Card>
        </TabsContent>

        {/* ─── Partial Payment ─── */}
        <TabsContent value="partial" className="space-y-4 mt-4">
          <Card>
            <CardContent className="pt-6 space-y-4">
              <div>
                <Label htmlFor="custom-amount">How much would you like to pay?</Label>
                <div className="relative mt-1">
                  <span className="absolute left-3 top-2.5 text-muted-foreground font-medium">&euro;</span>
                  <Input
                    id="custom-amount"
                    type="number"
                    step="0.01"
                    min="0.01"
                    max={remaining}
                    placeholder="0.00"
                    className="pl-8 text-lg"
                    value={customAmount}
                    onChange={(e) => setCustomAmount(e.target.value)}
                  />
                </div>
                <p className="text-xs text-muted-foreground mt-1">
                  Maximum: {formatCurrency(remaining, currency)}
                </p>
              </div>

              {/* Payer Info */}
              <div className="space-y-3">
                <div>
                  <Label htmlFor="pname">Name (optional)</Label>
                  <Input id="pname" placeholder="Your name" value={payerName} onChange={(e) => setPayerName(e.target.value)} />
                </div>
                <div>
                  <Label htmlFor="pemail">Email (for receipt)</Label>
                  <Input id="pemail" type="email" placeholder="your@email.com" value={payerEmail} onChange={(e) => setPayerEmail(e.target.value)} />
                </div>
              </div>

              <Separator />

              {/* Tip */}
              <div>
                <Label>Add a tip</Label>
                <div className="grid grid-cols-5 gap-2 mt-2">
                  {TIP_OPTIONS.map((pct) => (
                    <Button
                      key={pct}
                      variant={tipPercent === pct ? "default" : "outline"}
                      size="sm"
                      onClick={() => setTipPercent(pct)}
                      className={tipPercent === pct ? "swiftpay-gradient border-0 text-white" : ""}
                    >
                      {pct === 0 ? "No tip" : `${pct}%`}
                    </Button>
                  ))}
                </div>
              </div>

              <Separator />

              <div className="space-y-1">
                <div className="flex justify-between text-sm">
                  <span>Your share</span>
                  <span>{formatCurrency(customAmountNum, currency)}</span>
                </div>
                {customTip > 0 && (
                  <div className="flex justify-between text-sm text-muted-foreground">
                    <span>Tip ({tipPercent}%)</span>
                    <span>{formatCurrency(customTip, currency)}</span>
                  </div>
                )}
                <div className="flex justify-between text-sm text-muted-foreground">
                  <span>Others will owe</span>
                  <span>{formatCurrency(remaining - customAmountNum, currency)}</span>
                </div>
                <Separator />
                <div className="flex justify-between font-bold text-lg pt-1">
                  <span>You Pay</span>
                  <span className="text-primary">{formatCurrency(totalCustom, currency)}</span>
                </div>
              </div>

              <Button
                size="xl"
                className="w-full swiftpay-gradient border-0 text-white"
                disabled={processing || customAmountNum <= 0}
                onClick={handlePartialPayment}
              >
                {processing ? <Loader2 className="mr-2 h-5 w-5 animate-spin" /> : <CreditCard className="mr-2 h-5 w-5" />}
                Pay {formatCurrency(totalCustom, currency)}
              </Button>
            </CardContent>
          </Card>
        </TabsContent>

        {/* ─── Split Payment ─── */}
        <TabsContent value="split" className="space-y-4 mt-4">
          <Card>
            <CardContent className="pt-6 space-y-4">
              <RadioGroup value={splitMode} onValueChange={(v) => setSplitMode(v as "equal" | "custom")}>
                <div className="flex items-center space-x-2">
                  <RadioGroupItem value="equal" id="equal" />
                  <Label htmlFor="equal">Split equally ({formatCurrency(equalPerPerson, currency)} each)</Label>
                </div>
                <div className="flex items-center space-x-2">
                  <RadioGroupItem value="custom" id="custom" />
                  <Label htmlFor="custom">Custom amounts</Label>
                </div>
              </RadioGroup>

              <Separator />

              {/* Split entries */}
              <div className="space-y-4">
                {splits.map((split, idx) => (
                  <div key={split.id} className="p-3 border rounded-lg space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold">Person {idx + 1}</span>
                      {splits.length > 2 && (
                        <Button variant="ghost" size="sm" onClick={() => removeSplit(split.id)}>
                          <Minus className="h-4 w-4" />
                        </Button>
                      )}
                    </div>
                    <Input
                      placeholder="Name (optional)"
                      value={split.payer_name}
                      onChange={(e) => updateSplit(split.id, "payer_name", e.target.value)}
                    />
                    <Input
                      type="email"
                      placeholder="Email (optional)"
                      value={split.payer_email}
                      onChange={(e) => updateSplit(split.id, "payer_email", e.target.value)}
                    />
                    {splitMode === "custom" && (
                      <div>
                        <Label className="text-xs">Amount</Label>
                        <Input
                          type="number"
                          step="0.01"
                          placeholder="0.00"
                          value={split.amount}
                          onChange={(e) => updateSplit(split.id, "amount", e.target.value)}
                        />
                      </div>
                    )}
                    <div>
                      <Label className="text-xs">Tip</Label>
                      <div className="grid grid-cols-5 gap-1 mt-1">
                        {TIP_OPTIONS.map((pct) => (
                          <Button
                            key={pct}
                            variant={split.tip_percent === pct ? "default" : "outline"}
                            size="sm"
                            className={`text-xs ${split.tip_percent === pct ? "swiftpay-gradient border-0 text-white" : ""}`}
                            onClick={() => updateSplit(split.id, "tip_percent", pct)}
                          >
                            {pct === 0 ? "0%" : `${pct}%`}
                          </Button>
                        ))}
                      </div>
                    </div>
                    <div className="text-right text-sm font-medium text-primary">
                      {splitMode === "equal"
                        ? formatCurrency(equalPerPerson * (1 + split.tip_percent / 100), currency)
                        : formatCurrency((parseFloat(split.amount) || 0) * (1 + split.tip_percent / 100), currency)
                      }
                    </div>
                  </div>
                ))}

                <Button variant="outline" className="w-full" onClick={addSplit}>
                  <Plus className="mr-2 h-4 w-4" /> Add Person
                </Button>
              </div>

              <Separator />

              <div className="flex justify-between font-bold text-lg">
                <span>Total Split</span>
                <span className="text-primary">
                  {splitMode === "equal"
                    ? formatCurrency(remaining, currency)
                    : formatCurrency(splits.reduce((s, e) => s + (parseFloat(e.amount) || 0), 0), currency)
                  }
                </span>
              </div>

              <Button
                size="xl"
                className="w-full swiftpay-gradient border-0 text-white"
                disabled={processing}
                onClick={handleSplitPayment}
              >
                {processing ? <Loader2 className="mr-2 h-5 w-5 animate-spin" /> : <CreditCard className="mr-2 h-5 w-5" />}
                Pay for Everyone
              </Button>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  )
}
