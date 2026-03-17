/**
 * SwiftPay API client.
 * Handles all communication with the FastAPI backend.
 */

const API_BASE = import.meta.env.VITE_API_URL || "";

async function fetchApi<T>(path: string, options?: RequestInit): Promise<T> {
  const url = `${API_BASE}${path}`;
  const res = await fetch(url, {
    headers: {
      "Content-Type": "application/json",
      ...options?.headers,
    },
    ...options,
  });

  if (!res.ok) {
    const error = await res.json().catch(() => ({ detail: "An error occurred" }));
    throw new Error(error.detail || `HTTP ${res.status}`);
  }

  return res.json();
}

// ── Types ──────────────────────────────────────────

export interface Restaurant {
  id: string;
  name: string;
  address?: string;
  phone?: string;
  email?: string;
  tax_id?: string;
  currency: string;
  logo_url?: string;
}

export interface TableInfo {
  id: string;
  restaurant_id: string;
  table_number: string;
  table_label?: string;
  qr_code: string;
  capacity: number;
  status: string;
}

export interface OrderItem {
  id: string;
  order_id: string;
  name: string;
  description?: string;
  quantity: number;
  unit_price: number;
  total_price: number;
  category?: string;
}

export interface Order {
  id: string;
  table_id: string;
  restaurant_id: string;
  pda_order_id?: string;
  status: string;
  total_amount: number;
  paid_amount: number;
  remaining_amount: number;
  tip_amount: number;
  tax_amount: number;
  currency: string;
  guest_count: number;
  items: OrderItem[];
  created_at?: string;
}

export interface TableWithOrder {
  table: TableInfo;
  restaurant: Restaurant;
  active_order: Order | null;
}

export interface Payment {
  id: string;
  order_id: string;
  amount: number;
  tip_amount: number;
  total_charged: number;
  payment_method: string;
  status: string;
  payer_name?: string;
  payer_email?: string;
  stripe_client_secret?: string;
  is_full_payment: boolean;
  created_at?: string;
}

export interface Invoice {
  id: string;
  payment_id: string;
  order_id: string;
  restaurant_id: string;
  invoice_number: string;
  invoice_type: string;
  amount: number;
  tax_amount: number;
  tip_amount: number;
  total_amount: number;
  payer_name?: string;
  payer_email?: string;
  restaurant_name?: string;
  restaurant_address?: string;
  restaurant_tax_id?: string;
  line_items: OrderItem[];
  issued_at?: string;
}

export interface QRCodeInfo {
  table: TableInfo;
  qr_code_url: string;
  qr_image_base64?: string;
}

// ── API Functions ──────────────────────────────────

export const api = {
  // Tables
  getTableByQR: (qrCode: string) =>
    fetchApi<TableWithOrder>(`/api/tables/${qrCode}`),

  // Orders
  getOrder: (orderId: string) =>
    fetchApi<Order>(`/api/orders/${orderId}`),

  // Payments
  createPayment: (data: {
    order_id: string;
    amount: number;
    tip_amount?: number;
    payment_method?: string;
    payer_name?: string;
    payer_email?: string;
    is_full_payment?: boolean;
  }) => fetchApi<Payment>("/api/payments", {
    method: "POST",
    body: JSON.stringify(data),
  }),

  createSplitPayment: (data: {
    order_id: string;
    payment_method?: string;
    splits: Array<{
      payer_name?: string;
      payer_email?: string;
      amount: number;
      tip_amount?: number;
    }>;
  }) => fetchApi<Payment[]>("/api/payments/split", {
    method: "POST",
    body: JSON.stringify(data),
  }),

  confirmPayment: (paymentId: string, data?: { payment_intent_id?: string }) =>
    fetchApi<Payment>(`/api/payments/${paymentId}/confirm`, {
      method: "POST",
      body: JSON.stringify(data || {}),
    }),

  getPayment: (paymentId: string) =>
    fetchApi<Payment>(`/api/payments/${paymentId}`),

  getOrderPayments: (orderId: string) =>
    fetchApi<Payment[]>(`/api/payments/order/${orderId}`),

  // Invoices
  getInvoice: (invoiceId: string) =>
    fetchApi<Invoice>(`/api/invoices/${invoiceId}`),

  getPaymentInvoices: (paymentId: string) =>
    fetchApi<Invoice[]>(`/api/payments/${paymentId}/invoices`),

  // Admin
  getRestaurants: () =>
    fetchApi<Restaurant[]>("/api/admin/restaurants"),

  getRestaurant: (restaurantId: string) =>
    fetchApi<Restaurant>(`/api/admin/restaurants/${restaurantId}`),

  getRestaurantTables: (restaurantId: string) =>
    fetchApi<TableInfo[]>(`/api/admin/restaurants/${restaurantId}/tables`),

  getRestaurantOrders: (restaurantId: string, status?: string) =>
    fetchApi<Order[]>(`/api/admin/restaurants/${restaurantId}/orders${status ? `?status=${status}` : ""}`),

  createTable: (data: {
    restaurant_id: string;
    table_number: string;
    table_label?: string;
    capacity?: number;
    pda_table_id?: string;
  }) => fetchApi<QRCodeInfo>("/api/admin/tables", {
    method: "POST",
    body: JSON.stringify(data),
  }),

  getTableQR: (tableId: string) =>
    fetchApi<QRCodeInfo>(`/api/admin/tables/${tableId}/qr`),
};
