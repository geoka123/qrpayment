"""Payment processing endpoints."""

from uuid import UUID
from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.models.schemas import (
    PaymentCreate, PaymentOut, PaymentConfirm,
    PaymentSplitCreate, InvoiceOut,
)
from app.services.payment_service import (
    create_payment, confirm_payment, get_payment_by_id,
    get_payments_for_order, validate_payment_amount,
)
from app.services.invoice_service import generate_invoices, get_invoices_for_payment
from app.services.pda_service import notify_pda_payment
from app.services.order_service import get_order_by_id

router = APIRouter(prefix="/api/payments", tags=["Payments"])


@router.post("", response_model=PaymentOut)
async def initiate_payment(data: PaymentCreate, db: AsyncSession = Depends(get_db)):
    """
    Initiate a payment for an order.
    Can be a full payment or a partial payment (for bill splitting).
    """
    # Validate the amount
    is_valid, message = await validate_payment_amount(db, data.order_id, data.amount)
    if not is_valid:
        raise HTTPException(status_code=400, detail=message)

    # Check if full payment flag matches the amount
    order = await get_order_by_id(db, data.order_id)
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")

    remaining = order.total_amount - order.paid_amount
    if data.is_full_payment and data.amount < remaining:
        data.amount = remaining  # Adjust to pay full remaining

    payment = await create_payment(db, data)

    # If payment completed immediately (demo mode), generate invoices + notify
    if payment.status == "completed":
        await _handle_completed_payment(db, payment.id, order.id, order.restaurant_id)

    return PaymentOut.model_validate(payment)


@router.post("/split", response_model=list[PaymentOut])
async def initiate_split_payment(data: PaymentSplitCreate, db: AsyncSession = Depends(get_db)):
    """
    Initiate a split payment where multiple people pay parts of the bill.
    """
    order = await get_order_by_id(db, data.order_id)
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")

    remaining = order.total_amount - order.paid_amount
    total_split = sum(s.amount for s in data.splits)

    if total_split > remaining:
        raise HTTPException(
            status_code=400,
            detail=f"Total split amount ({total_split}) exceeds remaining balance ({remaining})"
        )

    payments = []
    for split in data.splits:
        payment_data = PaymentCreate(
            order_id=data.order_id,
            amount=split.amount,
            tip_amount=split.tip_amount,
            payment_method=data.payment_method,
            payer_name=split.payer_name,
            payer_email=split.payer_email,
            is_full_payment=False,
        )
        payment = await create_payment(db, payment_data)

        if payment.status == "completed":
            await _handle_completed_payment(db, payment.id, order.id, order.restaurant_id)

        payments.append(payment)

    return [PaymentOut.model_validate(p) for p in payments]


@router.post("/{payment_id}/confirm", response_model=PaymentOut)
async def confirm_payment_endpoint(
    payment_id: UUID,
    data: PaymentConfirm,
    db: AsyncSession = Depends(get_db),
):
    """
    Confirm a payment after Stripe processing.
    Called by the frontend after successful card payment.
    """
    payment = await confirm_payment(db, payment_id)
    if not payment:
        raise HTTPException(status_code=404, detail="Payment not found")

    # Get order info for notification
    order = await get_order_by_id(db, payment.order_id)
    if order:
        await _handle_completed_payment(db, payment.id, order.id, order.restaurant_id)

    return PaymentOut.model_validate(payment)


@router.get("/{payment_id}", response_model=PaymentOut)
async def get_payment(payment_id: UUID, db: AsyncSession = Depends(get_db)):
    """Get payment details."""
    payment = await get_payment_by_id(db, payment_id)
    if not payment:
        raise HTTPException(status_code=404, detail="Payment not found")
    return PaymentOut.model_validate(payment)


@router.get("/{payment_id}/invoices", response_model=list[InvoiceOut])
async def get_payment_invoices(payment_id: UUID, db: AsyncSession = Depends(get_db)):
    """Get invoices generated for a payment."""
    invoices = await get_invoices_for_payment(db, payment_id)
    return [InvoiceOut.model_validate(inv) for inv in invoices]


@router.get("/order/{order_id}", response_model=list[PaymentOut])
async def get_order_payments(order_id: UUID, db: AsyncSession = Depends(get_db)):
    """Get all payments made for an order."""
    payments = await get_payments_for_order(db, order_id)
    return [PaymentOut.model_validate(p) for p in payments]


async def _handle_completed_payment(
    db: AsyncSession,
    payment_id: UUID,
    order_id: UUID,
    restaurant_id: UUID,
):
    """Generate invoices and send notification for a completed payment."""
    try:
        # Generate invoices (client + restaurant)
        await generate_invoices(db, payment_id)
    except Exception as e:
        print(f"Invoice generation error: {e}")

    try:
        # Notify restaurant PDA system
        order = await get_order_by_id(db, order_id)
        notification_type = "order_fully_paid" if order and order.status == "paid" else "payment_received"
        await notify_pda_payment(db, payment_id, order_id, restaurant_id, notification_type)
    except Exception as e:
        print(f"PDA notification error: {e}")
