"""Online giving by bank transfer.

1. The visitor fills the Give form      -> POST /give/initialize  (gift saved as "pending")
2. They transfer money to the account   -> POST /give/{reference}/receipt  (optional receipt, status "submitted")
3. A staff member checks the bank       -> POST /give/{id}/confirm or /reject  (admin portal)

Nothing is ever marked as paid by the visitor: only a logged-in staff member can confirm a gift.
"""
import io
import uuid
from datetime import date, datetime, timezone
from typing import List, Optional

import cloudinary.uploader
from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from sqlalchemy import func, or_
from sqlalchemy.orm import Session

from ..database import get_db
from ..config import settings
from ..config.media import cloudinary_ready
from ..enums import DonorType, PaymentMethod
from ..models.donors import Donor
from ..models.donations import Donation
from ..models.gifts import OnlineGift
from ..schemas.gifts import GiveInitialize, GiftResponse
from ..auth.jwt import get_current_user
from ..middlewares.rate_limit import give_rate_limit, receipt_rate_limit

router = APIRouter(prefix='/give', tags=['Online Giving'])

RECEIPT_TYPES = {'image/jpeg', 'image/png', 'image/webp'}
RECEIPT_MAX_BYTES = 5 * 1024 * 1024


def _account_details() -> dict:
    return {
        'bank_name': settings.BANK_NAME,
        'account_number': settings.BANK_ACCOUNT_NUMBER,
        'account_name': settings.BANK_ACCOUNT_NAME,
    }


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _gift_by_reference(db: Session, reference: str) -> OnlineGift:
    gift = db.query(OnlineGift).filter(OnlineGift.reference == reference).first()
    if not gift:
        raise HTTPException(status_code=404, detail='Gift not found')
    return gift


def _gift_by_id(db: Session, gift_id: int) -> OnlineGift:
    gift = db.query(OnlineGift).filter(OnlineGift.id == gift_id).first()
    if not gift:
        raise HTTPException(status_code=404, detail='Gift not found')
    return gift


# ---------- public ----------

@router.get('/account-details')
def account_details():
    return _account_details()


@router.post('/initialize', dependencies=[Depends(give_rate_limit)])
def initialize(data: GiveInitialize, db: Session = Depends(get_db)):
    reference = f'ICE-{uuid.uuid4().hex[:10].upper()}'
    db.add(OnlineGift(
        reference=reference, name=data.name.strip(), email=data.email, amount=data.amount,
        currency='NGN', purpose=data.purpose, status='pending',
    ))
    db.commit()
    return {
        'reference': reference,
        'amount': float(data.amount),
        'account_details': _account_details(),
        'message': 'Transfer to the account below, then tell us you have paid.',
    }


@router.post('/{reference}/receipt', dependencies=[Depends(receipt_rate_limit)])
def submit_receipt(
    reference: str,
    file: Optional[UploadFile] = File(None),
    note: Optional[str] = Form(None),
    db: Session = Depends(get_db),
):
    """The donor says "I have paid", optionally with a photo of the transfer receipt."""
    gift = _gift_by_reference(db, reference)
    if gift.status not in ('pending', 'submitted'):
        raise HTTPException(status_code=400, detail='This gift has already been reviewed.')
    if file is not None and file.filename:
        if file.content_type not in RECEIPT_TYPES:
            raise HTTPException(status_code=400, detail='Receipt must be a JPEG, PNG or WebP image.')
        if not cloudinary_ready():
            raise HTTPException(status_code=503, detail='Receipt upload is not available right now. You can still confirm without it.')
        data = file.file.read(RECEIPT_MAX_BYTES + 1)
        if len(data) > RECEIPT_MAX_BYTES:
            raise HTTPException(status_code=400, detail='Receipt must be 5 MB or smaller.')
        try:
            result = cloudinary.uploader.upload(io.BytesIO(data), folder='ice/receipts', resource_type='image')
        except Exception as exc:  # network or Cloudinary problem
            raise HTTPException(status_code=502, detail=f'Receipt upload failed: {exc}')
        gift.receipt = result['secure_url']
    if note and note.strip():
        gift.note = note.strip()[:255]
    gift.status = 'submitted'
    gift.submitted_at = _now()
    db.commit()
    return {'status': gift.status, 'reference': gift.reference}


@router.get('/status/{reference}')
def gift_status(reference: str, db: Session = Depends(get_db)):
    """Read-only. Lets the donor see whether staff have confirmed the gift."""
    gift = _gift_by_reference(db, reference)
    return {'status': gift.status, 'amount': float(gift.amount), 'reference': gift.reference}


# ---------- staff ----------

@router.get('/', response_model=List[GiftResponse], dependencies=[Depends(get_current_user)])
def list_gifts(
    q: Optional[str] = None,
    status: Optional[str] = None,
    skip: int = 0,
    limit: int = 100,
    db: Session = Depends(get_db),
):
    query = db.query(OnlineGift)
    if status:
        query = query.filter(OnlineGift.status == status)
    if q:
        like = f'%{q}%'
        query = query.filter(or_(OnlineGift.name.ilike(like), OnlineGift.email.ilike(like),
                                 OnlineGift.reference.ilike(like)))
    return query.order_by(OnlineGift.id.desc()).offset(skip).limit(limit).all()


@router.post('/{gift_id}/confirm', response_model=GiftResponse, dependencies=[Depends(get_current_user)])
def confirm_gift(gift_id: int, db: Session = Depends(get_db)):
    """Staff checked the bank and the money is in: record the donor and the donation."""
    gift = _gift_by_id(db, gift_id)
    if gift.status == 'success':
        return gift  # already confirmed, never record the same gift twice
    donor = db.query(Donor).filter(func.lower(Donor.email) == gift.email.lower()).first()
    if not donor:
        donor = Donor(name=gift.name, email=gift.email, donor_type=DonorType.individual)
        db.add(donor)
        db.flush()
    db.add(Donation(
        donor_id=donor.id, amount=gift.amount, currency=gift.currency,
        purpose=gift.purpose or 'Online gift', payment_method=PaymentMethod.bank_transfer,
        date_received=date.today(), receipt=gift.receipt,
    ))
    gift.status = 'success'
    gift.paid_at = gift.reviewed_at = _now()
    db.commit()
    db.refresh(gift)
    return gift


@router.post('/{gift_id}/reject', response_model=GiftResponse, dependencies=[Depends(get_current_user)])
def reject_gift(gift_id: int, db: Session = Depends(get_db)):
    gift = _gift_by_id(db, gift_id)
    if gift.status == 'success':
        raise HTTPException(status_code=400, detail='Already confirmed. Delete the donation first if it was a mistake.')
    gift.status = 'rejected'
    gift.reviewed_at = _now()
    db.commit()
    db.refresh(gift)
    return gift


@router.delete('/{gift_id}', status_code=204, dependencies=[Depends(get_current_user)])
def delete_gift(gift_id: int, db: Session = Depends(get_db)):
    gift = _gift_by_id(db, gift_id)
    if gift.status == 'success':
        raise HTTPException(status_code=400, detail='Confirmed gifts are part of the donation records and cannot be deleted here.')
    db.delete(gift)
    db.commit()
