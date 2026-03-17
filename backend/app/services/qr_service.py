"""QR code generation service."""

import io
import base64
import uuid

import qrcode
from qrcode.image.styledpil import StyledPilImage
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from app.models.db_models import Table
from app.config import get_settings

settings = get_settings()


def generate_qr_code_image(data: str) -> str:
    """Generate a QR code image and return as base64 string."""
    qr = qrcode.QRCode(
        version=1,
        error_correction=qrcode.constants.ERROR_CORRECT_H,
        box_size=10,
        border=4,
    )
    qr.add_data(data)
    qr.make(fit=True)

    img = qr.make_image(fill_color="black", back_color="white")

    buffer = io.BytesIO()
    img.save(buffer, format="PNG")
    buffer.seek(0)

    return base64.b64encode(buffer.getvalue()).decode("utf-8")


def get_table_payment_url(qr_code: str) -> str:
    """Get the URL that a QR code should point to."""
    return f"{settings.app_url}/table/{qr_code}"


async def create_table_with_qr(
    db: AsyncSession,
    restaurant_id: uuid.UUID,
    table_number: str,
    table_label: str | None = None,
    capacity: int = 4,
    pda_table_id: str | None = None,
) -> tuple[Table, str]:
    """Create a new table and generate its QR code."""
    # Generate unique QR code identifier
    qr_code = f"SP-{str(restaurant_id)[:8]}-T{table_number}"

    table = Table(
        id=uuid.uuid4(),
        restaurant_id=restaurant_id,
        table_number=table_number,
        table_label=table_label or f"Table {table_number}",
        qr_code=qr_code,
        capacity=capacity,
        pda_table_id=pda_table_id,
    )

    db.add(table)
    await db.flush()
    await db.refresh(table)

    # Generate QR image
    payment_url = get_table_payment_url(qr_code)
    qr_image_b64 = generate_qr_code_image(payment_url)

    return table, qr_image_b64
