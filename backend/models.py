"""Pydantic request/response models for the plant-reg API."""
from __future__ import annotations
from typing import Any, List, Optional
from pydantic import BaseModel, Field, field_validator


# ── Generic envelope ─────────────────────────────────────────────────────────

class APIResponse(BaseModel):
    success: bool
    message: str
    data: Any = None


# ── Location models ───────────────────────────────────────────────────────────

class District(BaseModel):
    district_id: int
    district_name_en: str
    district_short_name_en: Optional[str] = None
    lgd_code: Optional[str] = None


class Block(BaseModel):
    block_id: int
    block_name_en: str
    district_id: int
    lgd_code: Optional[str] = None


class Panchayat(BaseModel):
    panchayat_id: int
    panchayat_name_en: str
    block_id: int
    lgd_code: Optional[str] = None
    villagelist: List[dict] = []


class Village(BaseModel):
    villageId: int
    villageNameEnglish: str
    panchayat_id: Optional[int] = None
    panchayat_name_en: Optional[str] = None
    lgdCode: Optional[str] = None


# ── SHG models ────────────────────────────────────────────────────────────────

class SHGSummary(BaseModel):
    """Lightweight SHG entry (scope=lgd)."""
    shg_code: Optional[str] = None
    shg_name: Optional[str] = None

    model_config = {"extra": "allow"}


class Member(BaseModel):
    """SHG member entry from scope=members response."""
    member_code: Optional[str] = None
    member_name: Optional[str] = None
    gender: Optional[str] = None
    social_category: Optional[str] = None

    model_config = {"extra": "allow"}


# ── Registration ──────────────────────────────────────────────────────────────

class RegistrationRequest(BaseModel):
    # Location
    state_id: str           = Field(default="04")
    state_short: str        = Field(default="AS")
    district_id: str
    district_name: str
    block_id: str
    block_name: str
    panchayat_id: Optional[str]   = None
    panchayat_name: Optional[str] = None
    village_id: Optional[str]     = None
    village_name: Optional[str]   = None
    # SHG
    shg_code: str
    shg_name: str
    # Member
    member_code: str
    member_name: str
    gender: Optional[str]          = None
    social_category: Optional[str] = None
    # Plants
    plant_count: int = Field(..., ge=1, le=10_000)

    @field_validator("plant_count")
    @classmethod
    def positive(cls, v: int) -> int:
        if v < 1:
            raise ValueError("plant_count must be at least 1")
        return v

    @field_validator("member_code", "shg_code", "member_name", mode="before")
    @classmethod
    def strip_codes(cls, v: object) -> object:
        """FIX #15: strip surrounding whitespace from code/name fields so
        the same member cannot be registered twice as 'MC001' vs 'MC001 '."""
        return v.strip() if isinstance(v, str) else v


class RegistrationResponse(BaseModel):
    ref_number: str
    submitted_at: str
