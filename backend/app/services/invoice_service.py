"""Invoice generation service."""

import uuid
from datetime import datetime
from decimal import Decimal

from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from sqlalchemy.orm import selectinload

from app.models.db_models import Invoice, Payment, Order, Restaurant, OrderItem


async def generate_invoices(db: AsyncSession, payment_id: uuid.UUID) -> list[Invoice]:
    """Generate client and restaurant invoices for a completed payment."""
    # Fetch payment with order
    result = await db.execute(
        select(Payment).where(Payment.id == payment_id)
    )
    payment = result.scalar_one_or_none()
    if not payment:
        raise ValueError("Payment not found")

    # Fetch order with items
    result = await db.execute(
        select(Order)
        .options(selectinload(Order.items))
        .where(Order.id == payment.order_id)
    )
    order = result.scalar_one_or_none()
    if not order:
        raise ValueError("Order not found")

    # Fetch restaurant
    result = await db.execute(
        select(Restaurant).where(Restaurant.id == order.restaurant_id)
    )
    restaurant = result.scalar_one_or_none()
    if not restaurant:
        raise ValueError("Restaurant not found")

    # Build line items snapshot
    line_items = [
        {
            "name": item.name,
            "description": item.description,
            "quantity": item.quantity,
            "unit_price": str(item.unit_price),
            "total_price": str(item.quantity * item.unit_price),
            "category": item.category,
        }
        for item in order.items
    ]

    # Calculate tax proportionally
    tax_ratio = (
        order.tax_amount / order.total_amount if order.total_amount > 0 else Decimal("0")
    )
    payment_tax = round(payment.amount * tax_ratio, 2)

    invoices = []
    now = datetime.utcnow()

    for inv_type in ["client", "restaurant"]:
        # Generate unique invoice number
        seq = await _get_next_invoice_seq(db, order.restaurant_id)
        prefix = "C" if inv_type == "client" else "R"
        invoice_number = f"INV-{prefix}-{now.strftime('%Y%m%d')}-{seq:05d}"

        invoice = Invoice(
            id=uuid.uuid4(),
            payment_id=payment.id,
            order_id=order.id,
            restaurant_id=order.restaurant_id,
            invoice_number=invoice_number,
            invoice_type=inv_type,
            amount=payment.amount,
            tax_amount=payment_tax,
            tip_amount=payment.tip_amount,
            total_amount=payment.total_charged,
            payer_name=payment.payer_name,
            payer_email=payment.payer_email,
            restaurant_name=restaurant.name,
            restaurant_address=restaurant.address,
            restaurant_tax_id=restaurant.tax_id,
            line_items=line_items,
            issued_at=now,
        )
        db.add(invoice)
        invoices.append(invoice)

    await db.flush()
    for inv in invoices:
        await db.refresh(inv)

    return invoices


async def get_invoice_by_id(db: AsyncSession, invoice_id: uuid.UUID) -> Invoice | None:
    """Get an invoice by ID."""
    result = await db.execute(
        select(Invoice).where(Invoice.id == invoice_id)
    )
    return result.scalar_one_or_none()


async def get_invoices_for_payment(db: AsyncSession, payment_id: uuid.UUID) -> list[Invoice]:
    """Get all invoices for a payment."""
    result = await db.execute(
        select(Invoice)
        .where(Invoice.payment_id == payment_id)
        .order_by(Invoice.invoice_type)
    )
    return list(result.scalars().all())


async def _get_next_invoice_seq(db: AsyncSession, restaurant_id: uuid.UUID) -> int:
    """Get the next invoice sequence number for a restaurant."""
    result = await db.execute(
        select(Invoice).where(Invoice.restaurant_id == restaurant_id)
    )
    count = len(result.scalars().all())
    return count + 1
