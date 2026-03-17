"""Payment processing service."""

import uuid
from decimal import Decimal
from typing import Optional

from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from sqlalchemy.orm import selectinload

from app.models.db_models import Payment, Order
from app.models.schemas import PaymentCreate
from app.config import get_settings

settings = get_settings()


async def create_payment(db: AsyncSession, data: PaymentCreate) -> Payment:
    """Create a new payment record."""
    total_charged = data.amount + data.tip_amount

    payment = Payment(
        id=uuid.uuid4(),
        order_id=data.order_id,
        amount=data.amount,
        tip_amount=data.tip_amount,
        total_charged=total_charged,
        payment_method=data.payment_method,
        status="pending",
        payer_name=data.payer_name,
        payer_email=data.payer_email,
        is_full_payment=data.is_full_payment,
    )

    # If Stripe is configured, create a payment intent
    if settings.stripe_secret_key and settings.stripe_secret_key.startswith("sk_"):
        try:
            import stripe
            stripe.api_key = settings.stripe_secret_key

            intent = stripe.PaymentIntent.create(
                amount=int(total_charged * 100),  # Stripe uses cents
                currency="eur",
                metadata={
                    "order_id": str(data.order_id),
                    "payment_id": str(payment.id),
                    "payer_name": data.payer_name or "",
                },
            )
            payment.stripe_payment_intent_id = intent.id
            payment.stripe_client_secret = intent.client_secret
            payment.status = "processing"
        except Exception as e:
            # Log but don't fail — allow demo mode
            print(f"Stripe error (continuing in demo mode): {e}")
            payment.status = "completed"  # Demo: auto-complete
    else:
        # Demo mode: auto-complete payment
        payment.status = "completed"

    db.add(payment)
    await db.flush()
    await db.refresh(payment)
    return payment


async def confirm_payment(db: AsyncSession, payment_id: uuid.UUID) -> Payment | None:
    """Confirm a payment (mark as completed)."""
    result = await db.execute(
        select(Payment).where(Payment.id == payment_id)
    )
    payment = result.scalar_one_or_none()

    if not payment:
        return None

    payment.status = "completed"
    await db.flush()
    await db.refresh(payment)
    return payment


async def get_payment_by_id(db: AsyncSession, payment_id: uuid.UUID) -> Payment | None:
    """Get a payment by ID."""
    result = await db.execute(
        select(Payment)
        .options(selectinload(Payment.invoices))
        .where(Payment.id == payment_id)
    )
    return result.scalar_one_or_none()


async def get_payments_for_order(db: AsyncSession, order_id: uuid.UUID) -> list[Payment]:
    """Get all payments for an order."""
    result = await db.execute(
        select(Payment)
        .where(Payment.order_id == order_id)
        .order_by(Payment.created_at.desc())
    )
    return list(result.scalars().all())


async def validate_payment_amount(db: AsyncSession, order_id: uuid.UUID, amount: Decimal) -> tuple[bool, str]:
    """Validate that the payment amount doesn't exceed the remaining balance."""
    result = await db.execute(
        select(Order).where(Order.id == order_id)
    )
    order = result.scalar_one_or_none()

    if not order:
        return False, "Order not found"

    if order.status == "paid":
        return False, "Order is already fully paid"

    if order.status == "cancelled":
        return False, "Order has been cancelled"

    remaining = order.total_amount - order.paid_amount
    if amount > remaining:
        return False, f"Payment amount ({amount}) exceeds remaining balance ({remaining})"

    return True, "Valid"
