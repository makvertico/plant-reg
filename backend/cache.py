"""
Redis cache with in-memory fallback.

TTL strategy:
  - Geographic master data (districts/blocks/villages): 24 hours
    (CDN data rarely changes)
  - SHG listing:  1 hour   (SHGs can be updated by field staff)
  - SHG members:  30 min   (member rosters change more often)
"""
from __future__ import annotations
import json
import logging
import time
from typing import Any, Optional

import redis.asyncio as aioredis

from config import settings

logger = logging.getLogger("plant-reg.cache")

# ── TTL constants (seconds) ───────────────────────────────────────────────────
TTL_GEO   = 86_400   # 24 h — districts, blocks, villages
TTL_SHG   = 864_000  # 10 d — SHG index
TTL_MBRS  = 86_400   #  1 d — SHG member roster
TTL_DASHBOARD = 18_000 #  5 h — dashboard data cache

# ── In-memory fallback ───────────────────────────────────────────────────────
_mem: dict[str, tuple[Any, float]] = {}   # key → (value, expires_at)


def _mem_get(key: str) -> Optional[Any]:
    entry = _mem.get(key)
    if entry is None:
        return None
    value, exp = entry
    if time.monotonic() > exp:
        del _mem[key]
        return None
    return value


def _mem_set(key: str, value: Any, ttl: int) -> None:
    _mem[key] = (value, time.monotonic() + ttl)


# ── Redis pool (lazy) ─────────────────────────────────────────────────────────
_pool: Optional[aioredis.Redis] = None
_pool_failed_until: float = 0.0   # FIX #10: skip reconnect during cooldown


async def _redis() -> Optional[aioredis.Redis]:
    global _pool, _pool_failed_until
    if _pool is not None:
        return _pool
    # FIX #10: do not hammer Redis with reconnect on every request;
    # wait 30 s before trying again after a failure.
    if time.monotonic() < _pool_failed_until:
        return None
    try:
        pool = aioredis.from_url(
            settings.REDIS_URL,
            encoding="utf-8",
            decode_responses=True,
            socket_connect_timeout=2,
        )
        await pool.ping()
        _pool = pool
        logger.info("Redis cache connected: %s", settings.REDIS_URL)
        return _pool
    except Exception as exc:
        _pool_failed_until = time.monotonic() + 30   # retry after 30 s
        logger.warning("Redis unavailable — using in-memory cache for 30 s. (%s)", exc)
        return None


# ── Public API ────────────────────────────────────────────────────────────────

async def get(key: str) -> Optional[Any]:
    """Return cached value or None."""
    r = await _redis()
    if r:
        try:
            raw = await r.get(key)
            if raw is not None:
                return json.loads(raw)
        except Exception as exc:
            logger.warning("Cache GET error: %s", exc)
    return _mem_get(key)


async def set(key: str, value: Any, ttl: int) -> None:
    """Store *value* under *key* with *ttl* seconds."""
    r = await _redis()
    if r:
        try:
            await r.setex(key, ttl, json.dumps(value))
            return
        except Exception as exc:
            logger.warning("Cache SET error: %s", exc)
    _mem_set(key, value, ttl)


async def invalidate(prefix: str) -> None:
    """Delete all keys that start with *prefix*."""
    r = await _redis()
    if r:
        try:
            keys = await r.keys(f"{prefix}*")
            if keys:
                await r.delete(*keys)
            return
        except Exception as exc:
            logger.warning("Cache INVALIDATE error: %s", exc)
    # In-memory fallback
    to_del = [k for k in _mem if k.startswith(prefix)]
    for k in to_del:
        del _mem[k]
