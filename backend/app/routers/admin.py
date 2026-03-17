"""Admin/Restaurant management endpoints."""

from uuid import UUID
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from sqlalchemy.orm import selectinload

from app.database import get_db
from app.models.db_models import Restaurant, Table, Order, Payment
from app.models.schemas import (
    RestaurantOut, TableOut, OrderOut, PaymentOut,
    TableCreate, QRCodeOut,
)
from app.services.qr_service import create_table_with_qr, get_table_payment_url, generate_qr_code_image
from app.services.order_service import get_orders_by_restaurant

router = APIRouter(prefix="/api/admin", tags=["Admin"])


@router.get("/restaurants", response_model=list[RestaurantOut])
async def list_restaurants(db: AsyncSession = Depends(get_db)):
    """List all restaurants."""
    result = await db.execute(select(Restaurant))
    restaurants = result.scalars().all()
    return [RestaurantOut.model_validate(r) for r in restaurants]


@router.get("/restaurants/{restaurant_id}", response_model=RestaurantOut)
async def get_restaurant(restaurant_id: UUID, db: AsyncSession = Depends(get_db)):
    """Get restaurant details."""
    result = await db.execute(select(Restaurant).where(Restaurant.id == restaurant_id))
    restaurant = result.scalar_one_or_none()
    if not restaurant:
        raise HTTPException(status_code=404, detail="Restaurant not found")
    return RestaurantOut.model_validate(restaurant)


@router.get("/restaurants/{restaurant_id}/tables", response_model=list[TableOut])
async def list_tables(restaurant_id: UUID, db: AsyncSession = Depends(get_db)):
    """List all tables for a restaurant."""
    result = await db.execute(
        select(Table).where(Table.restaurant_id == restaurant_id).order_by(Table.table_number)
    )
    tables = result.scalars().all()
    return [TableOut.model_validate(t) for t in tables]


@router.post("/tables", response_model=QRCodeOut)
async def create_table(data: TableCreate, db: AsyncSession = Depends(get_db)):
    """Create a new table and generate its QR code."""
    table, qr_image_b64 = await create_table_with_qr(
        db,
        restaurant_id=data.restaurant_id,
        table_number=data.table_number,
        table_label=data.table_label,
        capacity=data.capacity,
        pda_table_id=data.pda_table_id,
    )
    return QRCodeOut(
        table=TableOut.model_validate(table),
        qr_code_url=get_table_payment_url(table.qr_code),
        qr_image_base64=qr_image_b64,
    )


@router.get("/tables/{table_id}/qr", response_model=QRCodeOut)
async def get_table_qr(table_id: UUID, db: AsyncSession = Depends(get_db)):
    """Get/regenerate QR code for a table."""
    result = await db.execute(select(Table).where(Table.id == table_id))
    table = result.scalar_one_or_none()
    if not table:
        raise HTTPException(status_code=404, detail="Table not found")

    payment_url = get_table_payment_url(table.qr_code)
    qr_image_b64 = generate_qr_code_image(payment_url)

    return QRCodeOut(
        table=TableOut.model_validate(table),
        qr_code_url=payment_url,
        qr_image_base64=qr_image_b64,
    )


@router.get("/restaurants/{restaurant_id}/orders", response_model=list[OrderOut])
async def list_orders(
    restaurant_id: UUID,
    status: Optional[str] = Query(None),
    limit: int = Query(50, le=200),
    db: AsyncSession = Depends(get_db),
):
    """List orders for a restaurant, optionally filtered by status."""
    orders = await get_orders_by_restaurant(db, restaurant_id, status=status, limit=limit)
    return [OrderOut.model_validate(o) for o in orders]


@router.get("/restaurants/{restaurant_id}/payments", response_model=list[PaymentOut])
async def list_payments(
    restaurant_id: UUID,
    limit: int = Query(50, le=200),
    db: AsyncSession = Depends(get_db),
):
    """List recent payments for a restaurant."""
    result = await db.execute(
        select(Payment)
        .join(Order)
        .where(Order.restaurant_id == restaurant_id)
        .order_by(Payment.created_at.desc())
        .limit(limit)
    )
    payments = result.scalars().all()
    return [PaymentOut.model_validate(p) for p in payments]
