"""PDA (Point of Sale) system integration service.

This service handles communication with the restaurant's PDA/POS system
to sync orders and send payment notifications.

In production, this would connect to real PDA APIs.
For development, it provides mock data.
"""

import uuid
from datetime import datetime
from decimal import Decimal
from typing import Optional

import httpx
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from sqlalchemy.orm import selectinload

from app.models.db_models import Order, OrderItem, Table, PaymentNotification
from app.models.schemas import PDAOrderData, PDAItemData
from app.config import get_settings

settings = get_settings()

# Mock PDA data for demo purposes
MOCK_PDA_ORDERS = {
    "PDA-T001": PDAOrderData(
        pda_order_id="PDA-ORD-001",
        table_pda_id="PDA-T001",
        total_amount=Decimal("87.50"),
        tax_amount=Decimal("16.63"),
        guest_count=3,
        items=[
            PDAItemData(pda_item_id="PI-001", name="Greek Salad", description="Fresh tomatoes, cucumber, olives, feta", quantity=2, unit_price=Decimal("12.50"), category="food"),
            PDAItemData(pda_item_id="PI-002", name="Moussaka", description="Traditional layered eggplant dish", quantity=1, unit_price=Decimal("16.00"), category="food"),
            PDAItemData(pda_item_id="PI-003", name="Grilled Sea Bass", description="Fresh catch of the day", quantity=1, unit_price=Decimal("24.00"), category="food"),
            PDAItemData(pda_item_id="PI-004", name="House Wine (500ml)", description="Local red wine", quantity=1, unit_price=Decimal("15.00"), category="beverage"),
            PDAItemData(pda_item_id="PI-005", name="Sparkling Water", description="750ml bottle", quantity=2, unit_price=Decimal("3.50"), category="beverage"),
        ],
    ),
    "PDA-T002": PDAOrderData(
        pda_order_id="PDA-ORD-003",
        table_pda_id="PDA-T002",
        total_amount=Decimal("45.00"),
        tax_amount=Decimal("8.55"),
        guest_count=2,
        items=[
            PDAItemData(pda_item_id="PI-010", name="Bruschetta", description="Toasted bread with tomato and basil", quantity=1, unit_price=Decimal("8.00"), category="food"),
            PDAItemData(pda_item_id="PI-011", name="Pasta Carbonara", description="Classic Roman pasta", quantity=2, unit_price=Decimal("14.00"), category="food"),
            PDAItemData(pda_item_id="PI-012", name="Espresso", description="Double shot", quantity=2, unit_price=Decimal("4.50"), category="beverage"),
        ],
    ),
    "PDA-T003": PDAOrderData(
        pda_order_id="PDA-ORD-002",
        table_pda_id="PDA-T003",
        total_amount=Decimal("124.00"),
        tax_amount=Decimal("23.56"),
        guest_count=5,
        items=[
            PDAItemData(pda_item_id="PI-006", name="Mezze Platter", description="Assorted dips and bread", quantity=2, unit_price=Decimal("18.00"), category="food"),
            PDAItemData(pda_item_id="PI-007", name="Lamb Chops", description="Grilled with herbs", quantity=3, unit_price=Decimal("22.00"), category="food"),
            PDAItemData(pda_item_id="PI-008", name="Baklava", description="Honey and walnut pastry", quantity=4, unit_price=Decimal("7.00"), category="dessert"),
            PDAItemData(pda_item_id="PI-009", name="Ouzo", description="Traditional anise spirit", quantity=2, unit_price=Decimal("6.00"), category="beverage"),
        ],
    ),
}


async def fetch_order_from_pda(pda_table_id: str) -> Optional[PDAOrderData]:
    """
    Fetch current order data from the PDA system for a given table.
    In production, this makes an HTTP call to the PDA API.
    For demo, returns mock data.
    """
    # Try real PDA system first
    if settings.pda_api_key and settings.pda_system_url:
        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                response = await client.get(
                    f"{settings.pda_system_url}/api/tables/{pda_table_id}/order",
                    headers={"Authorization": f"Bearer {settings.pda_api_key}"},
                )
                if response.status_code == 200:
                    data = response.json()
                    return PDAOrderData(**data)
        except Exception as e:
            print(f"PDA API call failed, using mock data: {e}")

    # Fallback to mock data
    return MOCK_PDA_ORDERS.get(pda_table_id)


async def sync_order_from_pda(db: AsyncSession, table_id: uuid.UUID) -> Order | None:
    """
    Sync order data from PDA system to our database.
    Creates or updates the order and its items.
    """
    # Get the table
    result = await db.execute(
        select(Table).where(Table.id == table_id)
    )
    table = result.scalar_one_or_none()
    if not table or not table.pda_table_id:
        return None

    # Fetch from PDA
    pda_data = await fetch_order_from_pda(table.pda_table_id)
    if not pda_data:
        return None

    # Check if order already exists
    result = await db.execute(
        select(Order)
        .options(selectinload(Order.items))
        .where(
            Order.table_id == table_id,
            Order.pda_order_id == pda_data.pda_order_id,
            Order.status.in_(["open", "partially_paid"]),
        )
    )
    order = result.scalar_one_or_none()

    if order:
        # Update existing order
        order.total_amount = pda_data.total_amount
        order.tax_amount = pda_data.tax_amount
        order.guest_count = pda_data.guest_count
        order.pda_synced_at = datetime.utcnow()
    else:
        # Create new order
        order = Order(
            id=uuid.uuid4(),
            table_id=table_id,
            restaurant_id=table.restaurant_id,
            pda_order_id=pda_data.pda_order_id,
            status="open",
            total_amount=pda_data.total_amount,
            tax_amount=pda_data.tax_amount,
            guest_count=pda_data.guest_count,
            pda_synced_at=datetime.utcnow(),
        )
        db.add(order)
        await db.flush()

        # Add items
        for item_data in pda_data.items:
            item = OrderItem(
                id=uuid.uuid4(),
                order_id=order.id,
                pda_item_id=item_data.pda_item_id,
                name=item_data.name,
                description=item_data.description,
                quantity=item_data.quantity,
                unit_price=item_data.unit_price,
                category=item_data.category,
            )
            db.add(item)

    await db.flush()

    # Re-fetch with items
    result = await db.execute(
        select(Order)
        .options(selectinload(Order.items))
        .where(Order.id == order.id)
    )
    return result.scalar_one_or_none()


async def notify_pda_payment(
    db: AsyncSession,
    payment_id: uuid.UUID,
    order_id: uuid.UUID,
    restaurant_id: uuid.UUID,
    notification_type: str = "payment_completed",
) -> PaymentNotification:
    """
    Send payment notification to the restaurant's PDA system.
    Creates a notification record and attempts delivery.
    """
    notification = PaymentNotification(
        id=uuid.uuid4(),
        payment_id=payment_id,
        order_id=order_id,
        restaurant_id=restaurant_id,
        notification_type=notification_type,
        payload={
            "payment_id": str(payment_id),
            "order_id": str(order_id),
            "type": notification_type,
            "timestamp": datetime.utcnow().isoformat(),
        },
    )
    db.add(notification)

    # Try to deliver
    try:
        if settings.pda_api_key and settings.pda_system_url:
            async with httpx.AsyncClient(timeout=10.0) as client:
                response = await client.post(
                    f"{settings.pda_system_url}/api/notifications",
                    json=notification.payload,
                    headers={"Authorization": f"Bearer {settings.pda_api_key}"},
                )
                if response.status_code in (200, 201):
                    notification.delivered = True
                    notification.delivered_at = datetime.utcnow()
        else:
            # Demo mode: mark as delivered
            notification.delivered = True
            notification.delivered_at = datetime.utcnow()
    except Exception as e:
        print(f"Failed to deliver PDA notification: {e}")
        notification.retry_count += 1

    await db.flush()
    return notification
