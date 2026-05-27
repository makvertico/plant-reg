"""
JWT authentication + role-based access for the plant-reg API.

Roles
─────
  state    → sees all Assam data (no restriction)   — password: SMMU_PASSWORD
  district → scoped to their district_id            — password: OFFICER_PASSWORD
  block    → scoped to their block_id               — password: OFFICER_PASSWORD

Login is jurisdiction-selection based — no per-user accounts.
Token payload
─────────────
  sub              : jurisdiction_id or "smmu"
  role             : state | district | block
  jurisdiction_id  : None | district_id | block_id
  jurisdiction_name: human-readable name for the jurisdiction
  full_name        : same as jurisdiction_name (or "SMMU" for state)
"""
from __future__ import annotations
from datetime import datetime, timedelta, timezone
from typing import Optional

from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from jose import JWTError, jwt

from config import settings


# ── Password check ────────────────────────────────────────────────────────────

def verify_login_password(role: str, password: str) -> bool:
    """Return True if the supplied password matches the shared password for that role tier."""
    if role == "state":
        return password == settings.SMMU_PASSWORD
    else:  # district | block
        return password == settings.OFFICER_PASSWORD


# ── JWT ───────────────────────────────────────────────────────────────────────

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/auth/login")

def create_access_token(data: dict) -> str:
    payload = data.copy()
    expire  = datetime.now(timezone.utc) + timedelta(hours=settings.JWT_EXPIRE_HOURS)
    payload["exp"] = expire
    return jwt.encode(payload, settings.JWT_SECRET, algorithm=settings.JWT_ALGO)

def decode_token(token: str) -> dict:
    try:
        return jwt.decode(token, settings.JWT_SECRET, algorithms=[settings.JWT_ALGO])
    except JWTError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token invalid or expired",
            headers={"WWW-Authenticate": "Bearer"},
        )


# ── Current-user dependency ───────────────────────────────────────────────────

class CurrentUser:
    def __init__(
        self,
        username: str,
        full_name: str,
        role: str,
        jurisdiction_id: Optional[str],
        jurisdiction_name: Optional[str],
    ):
        self.username          = username
        self.full_name         = full_name
        self.role              = role           # state | district | block
        self.jurisdiction_id   = jurisdiction_id
        self.jurisdiction_name = jurisdiction_name

    @property
    def is_state(self)    -> bool: return self.role == "state"
    @property
    def is_district(self) -> bool: return self.role == "district"
    @property
    def is_block(self)    -> bool: return self.role == "block"


async def get_current_user(token: str = Depends(oauth2_scheme)) -> CurrentUser:
    payload = decode_token(token)
    sub = payload.get("sub")
    if not sub:
        raise HTTPException(status_code=401, detail="Invalid token payload")

    return CurrentUser(
        username          = sub,
        full_name         = payload.get("full_name", sub),
        role              = payload.get("role", "block"),
        jurisdiction_id   = payload.get("jurisdiction_id"),
        jurisdiction_name = payload.get("jurisdiction_name"),
    )


# ── Role-enforcement helpers ──────────────────────────────────────────────────

def require_dashboard_access(user: CurrentUser, block_id: Optional[str] = None) -> None:
    """
    Raise 403 if a block officer tries to access a block that isn't theirs.
    District officers can only see blocks in their district
    (enforced at query level in db.py).
    """
    if user.is_block and block_id and user.jurisdiction_id != block_id:
        raise HTTPException(
            status_code=403,
            detail="Access denied: you can only view your own block.",
        )
