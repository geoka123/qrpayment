"""Order management service."""

from uuid import UUID
from sqlalchemy import select
from sqlalchemy.orm import selectinload
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.db_models import Order, OrderItem, Table


async def get_active_order_for_table(db: AsyncSession, table_id: UUID) -> Order | None:
    """Get the currently active (open or partially_paid) order for a table."""
    result = await db.execute(
        select(Order)
        .options(selectinload(Order.items))
        .where(
            Order.table_id == table_id,
            Order.status.in_(["open", "partially_paid"])
        )
        .order_by(Order.created_at.desc())
        .limit(1)
    )
    return result.scalar_one_or_none()


async def get_order_by_id(db: AsyncSession, order_id: UUID) -> Order | None:
    """Get an order by its ID with items loaded."""
    result = await db.execute(
        select(Order)
        .options(selectinload(Order.items), selectinload(Order.payments))
        .where(Order.id == order_id)
    )
    return result.scalar_one_or_none()


async def get_orders_by_restaurant(
    db: AsyncSession, restaurant_id: UUID, status: str | None = None, limit: int = 50
) -> list[Order]:
    """Get orders for a restaurant, optionally filtered by status."""
    query = (
        select(Order)
        .options(selectinload(Order.items))
        .where(Order.restaurant_id == restaurant_id)
        .order_by(Order.created_at.desc())
        .limit(limit)
    )
    if status:
        query = query.where(Order.status == status)
    result = await db.execute(query)
    return list(result.scalars().all())


async def update_order_status(db: AsyncSession, order_id: UUID, status: str) -> Order | None:
    """Update the status of an order."""
    order = await get_order_by_id(db, order_id)
    if order:
        order.status = status
        await db.flush()
    return order
