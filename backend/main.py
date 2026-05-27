"""
Plant Registration API
======================
Endpoints
─────────
GET  /health
POST /api/auth/login                    — role+jurisdiction+password → JWT
GET  /api/auth/me                       — current user info (auth required)
GET  /api/location/districts
GET  /api/location/blocks/{district_id}
GET  /api/location/panchayats/{district_id}/{block_id}
GET  /api/location/villages/{district_id}/{block_id}
GET  /api/shg?block_id=&vid=
GET  /api/shg/{shg_code}/members
POST /api/registration
GET  /api/registration/{ref_number}
GET  /api/dashboard/summary             — scoped to user's role (auth required)
GET  /api/dashboard/block/{block_id}    — block members    (auth required)
"""
from __future__ import annotations
import logging
from contextlib import asynccontextmanager
from typing import Optional

import httpx
from fastapi import FastAPI, HTTPException, Query, Path, Depends
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from config import settings
from models import APIResponse, RegistrationRequest, RegistrationResponse
import lokos_client as lokos
import db
from auth import (
    verify_login_password, create_access_token,
    get_current_user, CurrentUser, require_dashboard_access,
)

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s  %(levelname)-8s  %(name)s — %(message)s",
)
logger = logging.getLogger("plant-reg")


# ─────────────────────────────────────────────────────────────────────────────
# Lifespan
# ─────────────────────────────────────────────────────────────────────────────

@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info("Starting plant-reg API on port 8001 …")
    await db.get_db()
    yield
    await db.close_db()


# ─────────────────────────────────────────────────────────────────────────────
# App
# ─────────────────────────────────────────────────────────────────────────────

app = FastAPI(
    lifespan=lifespan,
    title="Plant Registration API",
    description=(
        "Backend for the DAY-NRLM plant registration wizard.\n\n"
        "Calls the **lokos-api** proxy for geographic + SHG data "
        "and persists registrations in a local SQLite database."
    ),
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=False,
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)


# ─────────────────────────────────────────────────────────────────────────────
# Health
# ─────────────────────────────────────────────────────────────────────────────

@app.get("/health", tags=["Health"])
async def health():
    return {"status": "ok", "service": "Plant Registration API"}


# ─────────────────────────────────────────────────────────────────────────────
# Location
# ─────────────────────────────────────────────────────────────────────────────

@app.get("/api/location/districts", response_model=APIResponse, tags=["Location"])
async def get_districts():
    """All districts in Assam, sorted alphabetically."""
    try:
        data = await lokos.get_districts(settings.STATE_ID)
        return APIResponse(success=True, message="Districts fetched", data=data)
    except httpx.HTTPStatusError as e:
        raise HTTPException(status_code=e.response.status_code, detail=str(e))
    except Exception as e:
        logger.exception("get_districts failed")
        raise HTTPException(status_code=502, detail=f"Upstream error: {e}")


@app.get("/api/location/blocks/{district_id}", response_model=APIResponse, tags=["Location"])
async def get_blocks(
    district_id: str = Path(..., description="District ID from /districts"),
):
    """All blocks in a district."""
    try:
        data = await lokos.get_blocks(settings.STATE_ID, district_id)
        return APIResponse(success=True, message="Blocks fetched", data=data)
    except httpx.HTTPStatusError as e:
        raise HTTPException(status_code=e.response.status_code, detail=str(e))
    except Exception as e:
        logger.exception("get_blocks failed for district_id=%s", district_id)
        raise HTTPException(status_code=502, detail=f"Upstream error: {e}")


@app.get(
    "/api/location/panchayats/{district_id}/{block_id}",
    response_model=APIResponse,
    tags=["Location"],
)
async def get_panchayats(
    district_id: str = Path(..., description="District ID"),
    block_id: str    = Path(..., description="Block ID"),
):
    """Gram Panchayats (with embedded village lists) for a block."""
    try:
        data = await lokos.get_panchayats(settings.STATE_ID, district_id, block_id)
        return APIResponse(success=True, message="Panchayats fetched", data=data)
    except httpx.HTTPStatusError as e:
        raise HTTPException(status_code=e.response.status_code, detail=str(e))
    except Exception as e:
        logger.exception("get_panchayats failed block_id=%s", block_id)
        raise HTTPException(status_code=502, detail=f"Upstream error: {e}")


@app.get(
    "/api/location/villages/{district_id}/{block_id}",
    response_model=APIResponse,
    tags=["Location"],
)
async def get_villages(
    district_id: str = Path(..., description="District ID"),
    block_id: str    = Path(..., description="Block ID"),
    panchayat_id: Optional[str] = Query(None, description="Filter by GP ID"),
):
    """Flat list of all villages in a block, optionally filtered to one GP."""
    try:
        data = await lokos.get_villages(settings.STATE_ID, district_id, block_id)
        if panchayat_id:
            data = [v for v in data if str(v.get("panchayat_id")) == panchayat_id]
        return APIResponse(success=True, message="Villages fetched", data=data)
    except httpx.HTTPStatusError as e:
        raise HTTPException(status_code=e.response.status_code, detail=str(e))
    except Exception as e:
        logger.exception("get_villages failed block_id=%s", block_id)
        raise HTTPException(status_code=502, detail=f"Upstream error: {e}")


# ─────────────────────────────────────────────────────────────────────────────
# SHG
# ─────────────────────────────────────────────────────────────────────────────

@app.get("/api/shg", response_model=APIResponse, tags=["SHG"])
async def get_shgs(
    block_id: str       = Query(..., description="Block ID"),
    vid: Optional[str]  = Query(None, description="Village ID filter"),
    pid: Optional[str]  = Query(None, description="Panchayat ID filter"),
):
    """All SHGs in a block (lightweight lgd scope). Optionally filter by village or GP."""
    try:
        data = await lokos.get_shgs(
            block_id=block_id,
            pid=pid,
            vid=vid,
            state=settings.STATE_SHORT,
        )
        return APIResponse(success=True, message="SHGs fetched", data=data)
    except httpx.HTTPStatusError as e:
        raise HTTPException(status_code=e.response.status_code, detail=str(e))
    except Exception as e:
        logger.exception("get_shgs failed block_id=%s", block_id)
        raise HTTPException(status_code=502, detail=f"Upstream error: {e}")


@app.get("/api/shg/{shg_code}/members", response_model=APIResponse, tags=["SHG"])
async def get_shg_members(
    shg_code: str = Path(..., description="Unique SHG code"),
):
    """Full SHG record with member roster (scope=members)."""
    try:
        data = await lokos.get_shg_members(
            shg_code=shg_code,
            state=settings.STATE_SHORT,
        )
        if not data:
            raise HTTPException(status_code=404, detail=f"SHG '{shg_code}' not found")
        return APIResponse(success=True, message="SHG members fetched", data=data)
    except HTTPException:
        raise
    except httpx.HTTPStatusError as e:
        raise HTTPException(status_code=e.response.status_code, detail=str(e))
    except Exception as e:
        logger.exception("get_shg_members failed shg_code=%s", shg_code)
        raise HTTPException(status_code=502, detail=f"Upstream error: {e}")


@app.get("/api/shg/{shg_code}/registered-members", response_model=APIResponse, tags=["SHG"])
async def get_registered_member_codes(
    shg_code: str = Path(..., description="Unique SHG code"),
    member_codes: str = Query(..., description="Comma-separated member codes to check"),
):
    """
    FIX #15: Given a list of member_codes (comma-separated), return the subset
    that are already registered. Used by the member-list page to badge
    already-registered members so officers cannot accidentally re-submit.
    """
    try:
        codes = [c.strip() for c in member_codes.split(",") if c.strip()]
        registered = await db.bulk_check_registered(codes)
        return APIResponse(
            success=True,
            message="Registered member codes",
            data=list(registered),
        )
    except Exception as e:
        logger.exception("get_registered_member_codes failed shg_code=%s", shg_code)
        raise HTTPException(status_code=500, detail=f"Database error: {e}")


# ─────────────────────────────────────────────────────────────────────────────
# Registration
# ─────────────────────────────────────────────────────────────────────────────

@app.post("/api/registration", response_model=APIResponse, tags=["Registration"], status_code=201)
async def submit_registration(payload: RegistrationRequest):
    """Submit a completed plant registration (one per member_code)."""
    try:
        ref    = await db.create_registration(payload.model_dump())
        record = await db.get_registration(ref) or {"ref_number": ref}
        return APIResponse(
            success=True,
            message="Registration submitted successfully",
            data=record,
        )
    except ValueError as e:
        # Duplicate member_code — already registered
        raise HTTPException(status_code=409, detail=str(e))
    except Exception as e:
        logger.exception("submit_registration failed")
        raise HTTPException(status_code=500, detail=f"Database error: {e}")


@app.get("/api/registration/{ref_number}", response_model=APIResponse, tags=["Registration"])
async def get_registration(ref_number: str = Path(..., description="Reference number (PLT-YYYYMMDD-XXXXXX)")):
    """Fetch a registration by its reference number."""
    record = await db.get_registration(ref_number)
    if not record:
        raise HTTPException(status_code=404, detail=f"Registration '{ref_number}' not found")
    return APIResponse(success=True, message="Registration found", data=record)


# ─────────────────────────────────────────────────────────────────────────────
# Auth  (jurisdiction-selection login — no per-user accounts)
# ─────────────────────────────────────────────────────────────────────────────

class LoginRequest(BaseModel):
    role:              str            # "state" | "district" | "block"
    jurisdiction_id:   Optional[str] = None
    jurisdiction_name: Optional[str] = None
    password:          str


@app.post("/api/auth/login", tags=["Auth"])
async def login(req: LoginRequest):
    """
    Jurisdiction-selection login.
    Block/district officers use password OFFICER_PASSWORD.
    SMMU (state) uses SMMU_PASSWORD.
    Returns a Bearer JWT token valid for JWT_EXPIRE_HOURS hours.
    """
    if req.role not in ("state", "district", "block"):
        raise HTTPException(status_code=422, detail="role must be state | district | block")

    if req.role != "state" and not req.jurisdiction_id:
        raise HTTPException(status_code=422, detail="jurisdiction_id required for district/block")

    if not verify_login_password(req.role, req.password):
        raise HTTPException(
            status_code=401,
            detail="Incorrect password",
            headers={"WWW-Authenticate": "Bearer"},
        )

    # Build a stable subject: use jurisdiction_id, or "smmu" for state
    sub       = req.jurisdiction_id or "smmu"
    full_name = req.jurisdiction_name or ("SMMU" if req.role == "state" else sub)

    token = create_access_token({
        "sub":               sub,
        "full_name":         full_name,
        "role":              req.role,
        "jurisdiction_id":   req.jurisdiction_id,
        "jurisdiction_name": req.jurisdiction_name,
    })
    return {
        "access_token":    token,
        "token_type":      "bearer",
        "role":            req.role,
        "full_name":       full_name,
        "jurisdiction_id":   req.jurisdiction_id,
        "jurisdiction_name": req.jurisdiction_name,
    }


@app.get("/api/auth/me", response_model=APIResponse, tags=["Auth"])
async def me(user: CurrentUser = Depends(get_current_user)):
    """Return the current logged-in user's profile."""
    return APIResponse(success=True, message="Current user", data={
        "username":          user.username,
        "full_name":         user.full_name,
        "role":              user.role,
        "jurisdiction_id":   user.jurisdiction_id,
        "jurisdiction_name": user.jurisdiction_name,
    })


# ─────────────────────────────────────────────────────────────────────────────
# Dashboard  (auth-protected, role-scoped)
# ─────────────────────────────────────────────────────────────────────────────

@app.get("/api/dashboard/summary", response_model=APIResponse, tags=["Dashboard"])
async def dashboard_summary(user: CurrentUser = Depends(get_current_user)):
    """
    District→Block aggregate counts scoped to the caller's role:
      state    → all Assam
      district → their district only
      block    → their block only
    """
    try:
        data = await db.get_dashboard_summary_scoped(
            role            = user.role,
            jurisdiction_id = user.jurisdiction_id,
        )
        return APIResponse(success=True, message="Dashboard summary", data=data)
    except Exception as e:
        logger.exception("dashboard_summary failed")
        raise HTTPException(status_code=500, detail=f"Database error: {e}")


@app.get("/api/dashboard/block/{block_id}", response_model=APIResponse, tags=["Dashboard"])
async def dashboard_block_members(
    block_id: str = Path(..., description="Block ID"),
    page:      int = Query(1,   ge=1,          description="Page number (1-indexed)"),
    page_size: int = Query(100, ge=1, le=500,  description="Rows per page (max 500)"),
    shg_code:  Optional[str] = Query(None,     description="Filter by SHG code"),
    village_id: Optional[str] = Query(None,    description="Filter by Village ID"),
    panchayat_id: Optional[str] = Query(None,  description="Filter by GP ID"),
    user: CurrentUser = Depends(get_current_user),
):
    """
    Paginated registered members in a block, optionally filtered by GP, Village, or SHG.  FIX #14.
    Block officers can only fetch their own block.  FIX #5.
    """
    require_dashboard_access(user, block_id)
    try:
        result = await db.get_block_members_scoped(
            block_id        = block_id,
            role            = user.role,
            jurisdiction_id = user.jurisdiction_id,
            page            = page,
            page_size       = page_size,
            shg_code        = shg_code,
            village_id      = village_id,
            panchayat_id    = panchayat_id,
        )
        return APIResponse(success=True, message="Block members", data=result)
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e))
    except Exception as e:
        logger.exception("dashboard_block_members failed block_id=%s", block_id)
        raise HTTPException(status_code=500, detail=f"Database error: {e}")


@app.get("/api/dashboard/block/{block_id}/groups", response_model=APIResponse, tags=["Dashboard"])
async def dashboard_block_groups(
    block_id: str = Path(..., description="Block ID"),
    user: CurrentUser = Depends(get_current_user),
):
    """
    GP → Village → SHG tree structure for a block with member and plant counts.
    """
    require_dashboard_access(user, block_id)
    try:
        result = await db.get_block_groups_scoped(
            block_id        = block_id,
            role            = user.role,
            jurisdiction_id = user.jurisdiction_id,
        )
        return APIResponse(success=True, message="Block groups tree", data=result)
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e))
    except Exception as e:
        logger.exception("dashboard_block_groups failed block_id=%s", block_id)
        raise HTTPException(status_code=500, detail=f"Database error: {e}")


@app.post("/api/dashboard/cache/invalidate", response_model=APIResponse, tags=["Dashboard"])
async def invalidate_dashboard_cache(
    user: CurrentUser = Depends(get_current_user),
):
    """
    Manually invalidate all dashboard caches.
    """
    try:
        import cache
        await cache.invalidate("plantreg:dash:")
        return APIResponse(success=True, message="Dashboard cache invalidated successfully")
    except Exception as e:
        logger.exception("invalidate_dashboard_cache failed")
        raise HTTPException(status_code=500, detail=f"Cache invalidation error: {e}")
