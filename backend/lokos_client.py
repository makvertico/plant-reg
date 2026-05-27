"""
Direct clients for the LokOS upstream APIs.
No dependency on the lokos-api proxy project.

MasterDataClient  — cdn.lokos.in  (geographic hierarchy)
LokOSClient       — apisetu.gov.in/mord/lokos  (SHG / members)

Geographic hierarchy (CDN):
  State → District → Block → Panchayat/Village

State reference — Assam:
  state_id    = "04"  (zero-padded numeric, used in CDN paths)
  state_short = "AS"  (2-letter code, lowercased for entity API paths)
"""
from __future__ import annotations
import asyncio
import json
import logging
from typing import Any, Dict, List, Optional
from urllib.parse import urlencode

import httpx

import cache as c
from config import settings

logger = logging.getLogger("plant-reg.lokos")

_PFX = "plantreg:"   # Redis key namespace


# ── Auth headers ──────────────────────────────────────────────────────────────

def _apisetu_headers(extra: Dict[str, str] | None = None) -> Dict[str, str]:
    """Headers required by both CDN and APISETU entity endpoints."""
    h: Dict[str, str] = {
        "Accept":           "application/json",
        "X-APISETU-APIKEY": settings.APISETU_API_KEY,
    }
    if settings.APISETU_CLIENT_ID:
        h["X-APISETU-CLIENTID"] = settings.APISETU_CLIENT_ID
    if extra:
        h.update(extra)
    return h


# ── CDN client (districts / blocks / villages) ────────────────────────────────

async def _cdn_get(path: str) -> Any:
    """GET a static JSON file from cdn.lokos.in."""
    url = settings.CDN_BASE_URL.rstrip("/") + path
    async with httpx.AsyncClient(
        headers=_apisetu_headers(),
        timeout=settings.UPSTREAM_TIMEOUT,
        verify=settings.VERIFY_SSL,
    ) as client:
        r = await client.get(url)
        r.raise_for_status()
        return r.json()


# ── APISETU entity client (SHG / members) ────────────────────────────────────

async def _apisetu_get(
    path: str,
    params: Dict[str, Any] | None = None,
    scope: str | None = None,
) -> Any:
    """
    GET an entity endpoint on apisetu.gov.in via curl subprocess
    (matches lokos-api's retry approach for unstable government APIs).
    """
    base = settings.LOKOS_BASE_URL.rstrip("/")
    url  = f"{base}/{path.lstrip('/')}"
    clean = {k: v for k, v in (params or {}).items() if v is not None}
    if clean:
        url += "?" + urlencode(clean)

    # "Scope" must be title-cased — lowercase "scope" triggers auth failures
    headers = _apisetu_headers({"Scope": scope} if scope else None)

    cmd = ["curl", "-s", "-X", "GET", url]
    for k, v in headers.items():
        cmd += ["-H", f"{k}: {v}"]

    max_retries  = 3
    retry_delay  = 0.5

    for attempt in range(max_retries):
        proc = await asyncio.create_subprocess_exec(
            *cmd,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE,
        )
        stdout, _ = await proc.communicate()

        if proc.returncode == 0:
            text = stdout.decode().strip()
            if text:
                try:
                    data = json.loads(text)
                    # Retry on transient APISETU auth / rate-limit errors
                    if isinstance(data, dict) and "error" in data:
                        desc = data.get("errorDescription", data["error"])
                        if ("Authentication failed" in desc or
                                "rate limit" in desc.lower()):
                            if attempt < max_retries - 1:
                                await asyncio.sleep(retry_delay * (attempt + 1))
                                continue
                        raise RuntimeError(f"APISETU returned error: {desc}")
                    return data
                except json.JSONDecodeError:
                    pass

        if attempt < max_retries - 1:
            await asyncio.sleep(retry_delay * (attempt + 1))

    raise RuntimeError(f"APISETU call failed after {max_retries} attempts: {url}")


# ── Geographic hierarchy (CDN) ────────────────────────────────────────────────

async def get_districts(state_id: str = settings.STATE_ID) -> List[dict]:
    key = f"{_PFX}geo:districts:{state_id}"
    if (hit := await c.get(key)) is not None:
        return hit

    sid  = str(state_id).zfill(2)
    data = await _cdn_get(f"/lokos-masterdata/state/{sid}.json")
    items: List[dict] = data if isinstance(data, list) else []
    items.sort(key=lambda d: d.get("district_name_en", ""))
    await c.set(key, items, c.TTL_GEO)
    return items


async def get_blocks(state_id: str, district_id: str | int) -> List[dict]:
    key = f"{_PFX}geo:blocks:{state_id}:{district_id}"
    if (hit := await c.get(key)) is not None:
        return hit

    sid  = str(state_id).zfill(2)
    data = await _cdn_get(f"/lokos-masterdata/state/{sid}/district/{district_id}.json")
    items: List[dict] = data if isinstance(data, list) else []
    items.sort(key=lambda b: b.get("block_name_en", ""))
    await c.set(key, items, c.TTL_GEO)
    return items


async def get_panchayats(
    state_id: str,
    district_id: str | int,
    block_id: str | int,
) -> List[dict]:
    """
    Returns panchayat list for a block.
    Each entry includes a `villagelist` of villages.
    CDN path: /lokos-masterdata/state/{sid}/district/{did}/block/{bid}.json
    """
    key = f"{_PFX}geo:panchayats:{state_id}:{district_id}:{block_id}"
    if (hit := await c.get(key)) is not None:
        return hit

    sid  = str(state_id).zfill(2)
    data = await _cdn_get(
        f"/lokos-masterdata/state/{sid}/district/{district_id}/block/{block_id}.json"
    )
    items: List[dict] = data if isinstance(data, list) else []
    items.sort(key=lambda p: p.get("panchayat_name_en", ""))
    await c.set(key, items, c.TTL_GEO)
    return items


async def get_villages(
    state_id: str,
    district_id: str | int,
    block_id: str | int,
) -> List[dict]:
    """Flat list of all villages across all panchayats in a block."""
    panchayats = await get_panchayats(state_id, district_id, block_id)
    villages: List[dict] = []
    for gp in panchayats:
        for v in gp.get("villagelist", []):
            villages.append({
                **v,
                "panchayat_id":      gp.get("panchayat_id"),
                "panchayat_name_en": gp.get("panchayat_name_en"),
            })
    villages.sort(key=lambda v: v.get("villageNameEnglish", ""))
    return villages


# ── SHG (APISETU entity API) ──────────────────────────────────────────────────

async def get_shgs(
    block_id: str | int,
    pid: Optional[str] = None,
    vid: Optional[str] = None,
    state: str = settings.STATE_SHORT,
) -> List[dict]:
    """
    All SHGs in a block.
    URL: GET /srv/v1/{state}/shg/block?block_id={block_id}

    Notes:
    - No scope header sent — it triggers intermittent APISETU auth failures.
    - pid/vid filtering is done client-side after fetching the full block list
      because passing pid as a query param also causes empty/auth-error responses.
    - Field names are normalised: code→shg_code, name→shg_name, panchayatId→panchayat_id,
      villageId→village_id so the frontend always sees consistent keys.
    """
    # Cache key uses only block + state (pid/vid are filtered locally)
    key = f"{_PFX}shg:block:{state}:{block_id}"
    hit = await c.get(key)
    if not hit:   # treat None AND empty list as a cache miss
        raw = await _apisetu_get(
            f"/srv/v1/{state.lower()}/shg/block",
            params={"block_id": str(block_id)},
            scope="full",   # "Scope: full" — expands block-level SHG fields
        )
        items = [_normalise_shg(s) for s in _as_list(raw)]
        items.sort(key=lambda s: s.get("shg_name", ""))
        if items:   # never cache an empty result — prevents stale-empty cache blackouts
            await c.set(key, items, c.TTL_SHG)
        hit = items

    # Client-side panchayat / village filter
    if pid:
        hit = [s for s in hit if str(s.get("panchayat_id", "")) == str(pid)]
    if vid:
        hit = [s for s in hit if str(s.get("village_id", "")) == str(vid)]

    return hit


async def get_shg_members(
    shg_code: str,
    state: str = settings.STATE_SHORT,
) -> dict:
    """
    Single SHG with full member roster.
    URL: GET /srv/v1/{state}/shg?shg_code={shg_code}
    Scope: members  → APISETU returns shg_members list alongside SHG details.
    Member fields are already snake_case (member_code, member_name, gender,
    social_category …) — no normalisation required.
    """
    key = f"{_PFX}shg:members:{state}:{shg_code}"
    if (hit := await c.get(key)) is not None:
        return hit

    raw = await _apisetu_get(
        f"/srv/v1/{state.lower()}/shg",
        params={"shg_code": shg_code},
        scope="members",   # header sent as "Scope: members" (capital S)
    )
    shg: dict = (raw[0] if isinstance(raw, list) and raw else raw) or {}

    # APISETU returns member list under "shg_members" key
    members: list = shg.get("shg_members") or []
    # Expose under "members" so the frontend has a single consistent key
    shg["members"] = members

    await c.set(key, shg, c.TTL_MBRS)
    return shg


# ── helpers ───────────────────────────────────────────────────────────────────

def _as_list(data: Any) -> List[dict]:
    if isinstance(data, list):
        return data
    if isinstance(data, dict):
        for key in ("shgs", "data", "items", "records"):
            if isinstance(data.get(key), list):
                return data[key]
    return []


def _normalise_shg(s: dict) -> dict:
    """
    Map APISETU SHG field names to the consistent keys the frontend expects.

    APISETU returns:  code, name, panchayatId, villageId, socialCategory …
    We expose:        shg_code, shg_name, panchayat_id, village_id, social_category …
    """
    return {
        # Core identity — keep both old and new keys so nothing breaks
        "shg_code":       s.get("code")         or s.get("shg_code", ""),
        "shg_name":       s.get("name")         or s.get("shg_name", ""),
        # Location IDs
        "state_id":       s.get("stateId")      or s.get("state_id"),
        "district_id":    s.get("districtId")   or s.get("district_id"),
        "block_id":       s.get("blockId")      or s.get("block_id"),
        "panchayat_id":   s.get("panchayatId")  or s.get("panchayat_id"),
        "village_id":     s.get("villageId")    or s.get("village_id"),
        # LGD codes
        "panchayat_lgd":  s.get("panchayatLgdCode"),
        "village_lgd":    s.get("villageLgdCode"),
        # Metadata
        "social_category": s.get("socialCategory") or s.get("social_category"),
        "shg_type":       s.get("shgType"),
        "formation_date": s.get("formationDate"),
        "is_complete":    s.get("isComplete"),
        "uuid":           s.get("uuid"),
        # Pass through any other keys (members list etc.)
        **{k: v for k, v in s.items()
           if k not in {
               "code", "name", "stateId", "districtId", "blockId",
               "panchayatId", "villageId", "panchayatLgdCode", "villageLgdCode",
               "socialCategory", "shgType", "formationDate", "isComplete",
           }},
    }


def _normalise_member(m: dict) -> dict:
    """
    Map APISETU member field names to consistent keys.

    APISETU may return: memberCode, memberName, gender, socialCategory …
    We expose:          member_code, member_name, gender, social_category …
    """
    return {
        "member_code":     m.get("memberCode")     or m.get("member_code", ""),
        "member_name":     m.get("memberName")     or m.get("member_name", ""),
        "gender":          m.get("gender",         m.get("Gender", "")),
        "social_category": m.get("socialCategory") or m.get("social_category", ""),
        # Pass through everything else
        **{k: v for k, v in m.items()
           if k not in {
               "memberCode", "memberName", "gender", "Gender", "socialCategory",
           }},
    }
