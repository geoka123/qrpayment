"""Table endpoints — the entry point when a customer scans a QR code."""

from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from sqlalchemy.orm import selectinload

from app.database import get_db
from app.models.db_models import Table, Restaurant
from app.models.schemas import TableWithOrderOut, TableOut, RestaurantOut, OrderOut
from app.services.order_service import get_active_order_for_table
from app.services.pda_service import sync_order_from_pda

router = APIRouter(prefix="/api/tables", tags=["Tables"])


@router.get("/{qr_code}", response_model=TableWithOrderOut)
async def get_table_by_qr(qr_code: str, db: AsyncSession = Depends(get_db)):
    """
    Look up a table by its QR code identifier.
    This is the primary endpoint called when a customer scans a QR code.
    Returns the table info, restaurant info, and any active order.
    """
    result = await db.execute(
        select(Table)
        .options(selectinload(Table.restaurant))
        .where(Table.qr_code == qr_code)
    )
    table = result.scalar_one_or_none()

    if not table:
        raise HTTPException(status_code=404, detail="Table not found. Please scan a valid QR code.")

    # Try to sync with PDA system for latest order data
    order = await sync_order_from_pda(db, table.id)

    # If no PDA data, check for existing order in DB
    if not order:
        order = await get_active_order_for_table(db, table.id)

    return TableWithOrderOut(
        table=TableOut.model_validate(table),
        restaurant=RestaurantOut.model_validate(table.restaurant),
        active_order=OrderOut.model_validate(order) if order else None,
    )


@router.get("/id/{table_id}", response_model=TableOut)
async def get_table_by_id(table_id: UUID, db: AsyncSession = Depends(get_db)):
    """Get table details by ID."""
    result = await db.execute(
        select(Table).where(Table.id == table_id)
    )
    table = result.scalar_one_or_none()
    if not table:
        raise HTTPException(status_code=404, detail="Table not found")
    return TableOut.model_validate(table)
