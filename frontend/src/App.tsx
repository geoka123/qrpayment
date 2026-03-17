import { BrowserRouter, Routes, Route } from "react-router-dom"
import { Layout } from "@/components/Layout"
import { Toaster } from "@/components/ui/toaster"
import { Landing } from "@/pages/Landing"
import { TableView } from "@/pages/TableView"
import { Payment } from "@/pages/Payment"
import { Receipt } from "@/pages/Receipt"
import { AdminDashboard } from "@/pages/admin/Dashboard"

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<Layout />}>
          <Route path="/" element={<Landing />} />
          <Route path="/demo" element={<Landing />} />
          <Route path="/table/:qrCode" element={<TableView />} />
          <Route path="/pay/:orderId" element={<Payment />} />
          <Route path="/receipt/:paymentId" element={<Receipt />} />
          <Route path="/admin" element={<AdminDashboard />} />
        </Route>
      </Routes>
      <Toaster />
    </BrowserRouter>
  )
}

export default App
