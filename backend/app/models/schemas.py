"""Pydantic schemas for request/response validation."""

from datetime import datetime
from decimal import Decimal
from typing import Optional, List
from uuid import UUID

from pydantic import BaseModel, Field, EmailStr


# =====================
# Restaurant
# =====================

class RestaurantOut(BaseModel):
    id: UUID
    name: str
    address: Optional[str] = None
    phone: Optional[str] = None
    email: Optional[str] = None
    tax_id: Optional[str] = None
    currency: str = "EUR"
    logo_url: Optional[str] = None

    class Config:
        from_attributes = True


# =====================
# Table
# =====================

class TableOut(BaseModel):
    id: UUID
    restaurant_id: UUID
    table_number: str
    table_label: Optional[str] = None
    qr_code: str
    capacity: int = 4
    status: str = "available"

    class Config:
        from_attributes = True


# =====================
# Order Items
# =====================

class OrderItemOut(BaseModel):
    id: UUID
    order_id: UUID
    name: str
    description: Optional[str] = None
    quantity: int
    unit_price: Decimal
    total_price: Optional[Decimal] = None
    category: Optional[str] = None

    class Config:
        from_attributes = True


# =====================
# Order
# =====================

class OrderOut(BaseModel):
    id: UUID
    table_id: UUID
    restaurant_id: UUID
    pda_order_id: Optional[str] = None
    status: str
    total_amount: Decimal
    paid_amount: Decimal
    remaining_amount: Optional[Decimal] = None
    tip_amount: Decimal = Decimal("0")
    tax_amount: Decimal = Decimal("0")
    currency: str = "EUR"
    guest_count: int = 1
    items: List[OrderItemOut] = []
    created_at: Optional[datetime] = None

    class Config:
        from_attributes = True


# =====================
# Combined Table + Order
# =====================

class TableWithOrderOut(BaseModel):
    table: TableOut
    restaurant: RestaurantOut
    active_order: Optional[OrderOut] = None


# =====================
# Payment
# =====================

class PaymentCreate(BaseModel):
    order_id: UUID
    amount: Decimal = Field(..., gt=0, description="Payment amount")
    tip_amount: Decimal = Field(default=Decimal("0"), ge=0, description="Tip amount")
    payment_method: str = Field(default="card", description="Payment method")
    payer_name: Optional[str] = None
    payer_email: Optional[str] = None
    is_full_payment: bool = False


class PaymentSplitCreate(BaseModel):
    order_id: UUID
    splits: List["SplitDetail"]
    payment_method: str = Field(default="card")


class SplitDetail(BaseModel):
    payer_name: Optional[str] = None
    payer_email: Optional[str] = None
    amount: Decimal = Field(..., gt=0)
    tip_amount: Decimal = Field(default=Decimal("0"), ge=0)


class PaymentOut(BaseModel):
    id: UUID
    order_id: UUID
    amount: Decimal
    tip_amount: Decimal
    total_charged: Decimal
    payment_method: str
    status: str
    payer_name: Optional[str] = None
    payer_email: Optional[str] = None
    stripe_client_secret: Optional[str] = None
    is_full_payment: bool
    created_at: Optional[datetime] = None

    class Config:
        from_attributes = True


class PaymentConfirm(BaseModel):
    payment_intent_id: Optional[str] = None


# =====================
# Invoice
# =====================

class InvoiceOut(BaseModel):
    id: UUID
    payment_id: UUID
    order_id: UUID
    restaurant_id: UUID
    invoice_number: str
    invoice_type: str
    amount: Decimal
    tax_amount: Decimal
    tip_amount: Decimal
    total_amount: Decimal
    payer_name: Optional[str] = None
    payer_email: Optional[str] = None
    restaurant_name: Optional[str] = None
    restaurant_address: Optional[str] = None
    restaurant_tax_id: Optional[str] = None
    line_items: Optional[list] = []
    issued_at: Optional[datetime] = None

    class Config:
        from_attributes = True


# =====================
# QR Code
# =====================

class QRCodeCreate(BaseModel):
    restaurant_id: UUID
    table_number: str
    table_label: Optional[str] = None
    capacity: int = 4


class QRCodeOut(BaseModel):
    table: TableOut
    qr_code_url: str
    qr_image_base64: Optional[str] = None


# =====================
# PDA Sync
# =====================

class PDASyncRequest(BaseModel):
    table_id: UUID
    force: bool = False


class PDAOrderData(BaseModel):
    pda_order_id: str
    table_pda_id: str
    items: List["PDAItemData"]
    total_amount: Decimal
    tax_amount: Decimal = Decimal("0")
    guest_count: int = 1
    status: str = "open"


class PDAItemData(BaseModel):
    pda_item_id: str
    name: str
    description: Optional[str] = None
    quantity: int
    unit_price: Decimal
    category: Optional[str] = None


# =====================
# Admin
# =====================

class TableCreate(BaseModel):
    restaurant_id: UUID
    table_number: str
    table_label: Optional[str] = None
    capacity: int = 4
    pda_table_id: Optional[str] = None
