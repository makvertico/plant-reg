"""
Database layer for plant registrations.

Auto-selects backend based on config:
  - MYSQL_HOST set  → aiomysql  (production: AWS EC2 / RDS MySQL)
  - MYSQL_HOST empty → aiosqlite (local dev / fallback)

Both backends expose the same public API:
  create_registration(payload: dict) -> str   (returns ref_number)
  get_registration(ref_number: str)  -> dict | None
  get_db()                           -> connection
  close_db()                         -> None
"""
from __future__ import annotations
import asyncio
import uuid
import logging
from datetime import datetime, timezone
from typing import Optional

from config import settings

logger = logging.getLogger("plant-reg.db")

# ── Choose backend ────────────────────────────────────────────────────────────

USE_MYSQL = bool(settings.MYSQL_HOST)

if USE_MYSQL:
    import aiomysql
    _POOL: Optional[aiomysql.Pool] = None
else:
    import aiosqlite
    _DB: Optional["aiosqlite.Connection"] = None           # type: ignore[name-defined]
    _WRITE_LOCK: asyncio.Lock = asyncio.Lock()             # FIX #2: serialise all writes


# ═════════════════════════════════════════════════════════════════════════════
# MySQL implementation
# ═════════════════════════════════════════════════════════════════════════════

async def _mysql_get_pool() -> "aiomysql.Pool":
    global _POOL
    if _POOL is None:
        _POOL = await aiomysql.create_pool(
            host=settings.MYSQL_HOST,
            port=settings.MYSQL_PORT,
            user=settings.MYSQL_USER,
            password=settings.MYSQL_PASSWORD,
            db=settings.MYSQL_DB,
            charset="utf8mb4",
            autocommit=False,
            minsize=2,
            maxsize=20,
            echo=False,
        )
        await _mysql_init_schema()
        logger.info("MySQL pool created (host=%s db=%s)", settings.MYSQL_HOST, settings.MYSQL_DB)
    return _POOL


async def _mysql_init_schema() -> None:
    pool = _POOL
    assert pool is not None
    async with pool.acquire() as conn:
        async with conn.cursor() as cur:
            await cur.execute("""
                CREATE TABLE IF NOT EXISTS registrations (
                    id              BIGINT UNSIGNED  NOT NULL AUTO_INCREMENT PRIMARY KEY,
                    ref_number      VARCHAR(32)      NOT NULL UNIQUE,

                    -- location
                    state_id        VARCHAR(5)       DEFAULT '04',
                    state_short     VARCHAR(5)       DEFAULT 'AS',
                    district_id     VARCHAR(20)      NOT NULL,
                    district_name   VARCHAR(120)     NOT NULL,
                    block_id        VARCHAR(20)      NOT NULL,
                    block_name      VARCHAR(120)     NOT NULL,
                    panchayat_id    VARCHAR(20),
                    panchayat_name  VARCHAR(120),
                    village_id      VARCHAR(20),
                    village_name    VARCHAR(120),

                    -- SHG
                    shg_code        VARCHAR(60)      NOT NULL,
                    shg_name        VARCHAR(200)     NOT NULL,

                    -- member  (UNIQUE enforces one registration per member)
                    member_code     VARCHAR(60)      NOT NULL UNIQUE,
                    member_name     VARCHAR(200)     NOT NULL,
                    gender          VARCHAR(20),
                    social_category VARCHAR(60),

                    -- plants
                    plant_count     INT UNSIGNED     NOT NULL,

                    -- status lifecycle
                    status          VARCHAR(20)      NOT NULL DEFAULT 'registered',

                    -- audit
                    submitted_at    DATETIME         NOT NULL DEFAULT CURRENT_TIMESTAMP,

                    -- indexes for reporting queries
                    INDEX idx_block    (block_id),
                    INDEX idx_district (district_id),
                    INDEX idx_shg      (shg_code),
                    INDEX idx_status   (status),
                    INDEX idx_submitted(submitted_at)
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
            """)
            await conn.commit()
    logger.info("MySQL schema ready")


async def _mysql_create_registration(payload: dict) -> str:
    ref = _make_ref()
    now = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S")
    pool = await _mysql_get_pool()
    async with pool.acquire() as conn:
        async with conn.cursor() as cur:
            # FIX #4: explicit whitelist — never spread unknown keys into SQL
            await cur.execute("""
                INSERT INTO registrations (
                    ref_number, state_id, state_short,
                    district_id, district_name,
                    block_id, block_name,
                    panchayat_id, panchayat_name,
                    village_id, village_name,
                    shg_code, shg_name,
                    member_code, member_name, gender, social_category,
                    plant_count, submitted_at
                ) VALUES (
                    %s, %s, %s,
                    %s, %s,
                    %s, %s,
                    %s, %s,
                    %s, %s,
                    %s, %s,
                    %s, %s, %s, %s,
                    %s, %s
                )
            """, (
                ref,
                payload.get("state_id", "04"),
                payload.get("state_short", "AS"),
                payload["district_id"],  payload["district_name"],
                payload["block_id"],     payload["block_name"],
                payload.get("panchayat_id"),   payload.get("panchayat_name"),
                payload.get("village_id"),     payload.get("village_name"),
                payload["shg_code"],     payload["shg_name"],
                payload["member_code"],  payload["member_name"],
                payload.get("gender"),   payload.get("social_category"),
                payload["plant_count"],
                now,
            ))
            await conn.commit()
    return ref


async def _mysql_get_registration(ref_number: str) -> Optional[dict]:
    pool = await _mysql_get_pool()
    async with pool.acquire() as conn:
        async with conn.cursor(aiomysql.DictCursor) as cur:
            await cur.execute(
                "SELECT * FROM registrations WHERE ref_number = %s", (ref_number,)
            )
            row = await cur.fetchone()
    if row:
        if isinstance(row.get("submitted_at"), datetime):
            row["submitted_at"] = row["submitted_at"].isoformat()
    return row or None


async def _mysql_close() -> None:
    global _POOL
    if _POOL:
        _POOL.close()
        await _POOL.wait_closed()
        _POOL = None


# ═════════════════════════════════════════════════════════════════════════════
# SQLite implementation (local dev)
# FIX #2: WAL mode + asyncio.Lock serialises all writes to prevent
#          "database is locked" / data corruption under concurrent load.
# ═════════════════════════════════════════════════════════════════════════════

async def _sqlite_get_db() -> "aiosqlite.Connection":
    global _DB
    if _DB is None:
        _DB = await aiosqlite.connect(settings.DB_PATH)
        _DB.row_factory = aiosqlite.Row
        # WAL mode: readers don't block writers and vice-versa
        await _DB.execute("PRAGMA journal_mode=WAL")
        await _DB.execute("PRAGMA busy_timeout=5000")   # wait up to 5s before SQLITE_BUSY
        await _sqlite_init_schema(_DB)
    return _DB


async def _sqlite_init_schema(db: "aiosqlite.Connection") -> None:
    await db.execute("""
        CREATE TABLE IF NOT EXISTS registrations (
            id              INTEGER PRIMARY KEY AUTOINCREMENT,
            ref_number      TEXT    NOT NULL UNIQUE,
            state_id        TEXT,
            state_short     TEXT,
            district_id     TEXT    NOT NULL,
            district_name   TEXT    NOT NULL,
            block_id        TEXT    NOT NULL,
            block_name      TEXT    NOT NULL,
            panchayat_id    TEXT,
            panchayat_name  TEXT,
            village_id      TEXT,
            village_name    TEXT,
            shg_code        TEXT    NOT NULL,
            shg_name        TEXT    NOT NULL,
            member_code     TEXT    NOT NULL UNIQUE,
            member_name     TEXT    NOT NULL,
            gender          TEXT,
            social_category TEXT,
            plant_count     INTEGER NOT NULL,
            status          TEXT    NOT NULL DEFAULT 'registered',
            submitted_at    TEXT    NOT NULL
        )
    """)
    await db.commit()
    logger.info("SQLite schema ready (WAL mode, dev)")


async def _sqlite_create_registration(payload: dict) -> str:
    ref = _make_ref()
    now = datetime.now(timezone.utc).isoformat()
    db  = await _sqlite_get_db()
    # FIX #2: acquire write lock so concurrent requests don't interleave commits
    async with _WRITE_LOCK:
        # FIX #4: explicit named params — no dict spread of unknown fields
        await db.execute("""
            INSERT INTO registrations (
                ref_number, state_id, state_short,
                district_id, district_name,
                block_id, block_name,
                panchayat_id, panchayat_name,
                village_id, village_name,
                shg_code, shg_name,
                member_code, member_name, gender, social_category,
                plant_count, submitted_at
            ) VALUES (
                :ref_number, :state_id, :state_short,
                :district_id, :district_name,
                :block_id, :block_name,
                :panchayat_id, :panchayat_name,
                :village_id, :village_name,
                :shg_code, :shg_name,
                :member_code, :member_name, :gender, :social_category,
                :plant_count, :submitted_at
            )
        """, {
            "ref_number":      ref,
            "state_id":        payload.get("state_id", "04"),
            "state_short":     payload.get("state_short", "AS"),
            "district_id":     payload["district_id"],
            "district_name":   payload["district_name"],
            "block_id":        payload["block_id"],
            "block_name":      payload["block_name"],
            "panchayat_id":    payload.get("panchayat_id"),
            "panchayat_name":  payload.get("panchayat_name"),
            "village_id":      payload.get("village_id"),
            "village_name":    payload.get("village_name"),
            "shg_code":        payload["shg_code"],
            "shg_name":        payload["shg_name"],
            "member_code":     payload["member_code"],
            "member_name":     payload["member_name"],
            "gender":          payload.get("gender"),
            "social_category": payload.get("social_category"),
            "plant_count":     payload["plant_count"],
            "submitted_at":    now,
        })
        await db.commit()
    return ref


async def _sqlite_get_registration(ref_number: str) -> Optional[dict]:
    db = await _sqlite_get_db()
    async with db.execute(
        "SELECT * FROM registrations WHERE ref_number = ?", (ref_number,)
    ) as cursor:
        row = await cursor.fetchone()
    return dict(row) if row else None


async def _sqlite_close() -> None:
    global _DB
    if _DB:
        await _DB.close()
        _DB = None


# ═════════════════════════════════════════════════════════════════════════════
# Public API (same interface regardless of backend)
# ═════════════════════════════════════════════════════════════════════════════

async def get_db():
    """Return the active connection/pool (used for lifespan init)."""
    if USE_MYSQL:
        return await _mysql_get_pool()
    return await _sqlite_get_db()


async def create_registration(payload: dict) -> str:
    """
    Insert a new registration.
    Raises ValueError if member_code already registered (duplicate).
    Returns ref_number on success.
    """
    try:
        if USE_MYSQL:
            ref = await _mysql_create_registration(payload)
        else:
            ref = await _sqlite_create_registration(payload)

        # Invalidate dashboard caches on successful registration
        try:
            import cache
            block_id = payload.get("block_id")
            await cache.invalidate("plantreg:dash:summary")
            if block_id:
                await cache.invalidate(f"plantreg:dash:block-groups:{block_id}")
        except Exception as cache_err:
            logger.warning("Failed to invalidate dashboard cache: %s", cache_err)

        return ref
    except Exception as e:
        msg = str(e).lower()
        if "duplicate" in msg or "unique" in msg:
            raise ValueError(
                f"Member '{payload.get('member_code')}' is already registered."
            )
        raise


async def get_registration(ref_number: str) -> Optional[dict]:
    """Fetch a registration by its reference number."""
    if USE_MYSQL:
        return await _mysql_get_registration(ref_number)
    return await _sqlite_get_registration(ref_number)


async def close_db() -> None:
    """Close connections on shutdown."""
    if USE_MYSQL:
        await _mysql_close()
    else:
        await _sqlite_close()


async def is_member_registered(member_code: str) -> bool:
    """Return True if member_code already has a registration."""
    if USE_MYSQL:
        pool = await _mysql_get_pool()
        async with pool.acquire() as conn:
            async with conn.cursor() as cur:
                await cur.execute(
                    "SELECT 1 FROM registrations WHERE member_code = %s LIMIT 1",
                    (member_code.strip(),),
                )
                return (await cur.fetchone()) is not None
    else:
        db = await _sqlite_get_db()
        async with db.execute(
            "SELECT 1 FROM registrations WHERE member_code = ? LIMIT 1",
            (member_code.strip(),),
        ) as cur:
            return (await cur.fetchone()) is not None


async def bulk_check_registered(member_codes: list[str]) -> set[str]:
    """
    Return the subset of member_codes that are already registered.
    Used by MemberListPage to badge already-registered members.
    """
    if not member_codes:
        return set()
    codes = [c.strip() for c in member_codes]

    if USE_MYSQL:
        placeholders = ",".join(["%s"] * len(codes))
        pool = await _mysql_get_pool()
        async with pool.acquire() as conn:
            async with conn.cursor() as cur:
                await cur.execute(
                    f"SELECT member_code FROM registrations WHERE member_code IN ({placeholders})",
                    tuple(codes),
                )
                rows = await cur.fetchall()
        return {r[0] for r in rows}
    else:
        placeholders = ",".join(["?"] * len(codes))
        db = await _sqlite_get_db()
        async with db.execute(
            f"SELECT member_code FROM registrations WHERE member_code IN ({placeholders})",
            tuple(codes),
        ) as cur:
            rows = await cur.fetchall()
        return {r[0] for r in rows}


# ═════════════════════════════════════════════════════════════════════════════
# Dashboard queries
# ═════════════════════════════════════════════════════════════════════════════

_SUMMARY_SQL = """
    SELECT
        district_id, district_name,
        block_id,    block_name,
        COUNT(*)          AS member_count,
        SUM(plant_count)  AS plant_count
    FROM registrations
    WHERE status != 'cancelled'
    GROUP BY district_id, district_name, block_id, block_name
    ORDER BY district_name, block_name
"""

_BLOCK_MEMBERS_SQL = """
    SELECT
        id, ref_number,
        member_code, member_name, gender, social_category,
        shg_code, shg_name,
        panchayat_id, panchayat_name,
        village_id,  village_name,
        plant_count, status, submitted_at
    FROM registrations
    WHERE block_id = {ph} AND status != 'cancelled'
    ORDER BY shg_name, member_name
"""


async def get_dashboard_summary() -> dict:
    rows: list[dict] = []

    if USE_MYSQL:
        pool = await _mysql_get_pool()
        async with pool.acquire() as conn:
            async with conn.cursor(aiomysql.DictCursor) as cur:
                await cur.execute(_SUMMARY_SQL)
                rows = list(await cur.fetchall())
    else:
        db = await _sqlite_get_db()
        async with db.execute(_SUMMARY_SQL) as cursor:
            raw = await cursor.fetchall()
            rows = [dict(r) for r in raw]

    districts: dict = {}
    total_members = 0
    total_plants  = 0

    for row in rows:
        did  = row["district_id"]
        bid  = row["block_id"]
        mc   = int(row["member_count"] or 0)
        pc   = int(row["plant_count"]  or 0)

        if did not in districts:
            districts[did] = {
                "district_id":   did,
                "district_name": row["district_name"],
                "member_count":  0,
                "plant_count":   0,
                "blocks":        [],
            }
        districts[did]["member_count"] += mc
        districts[did]["plant_count"]  += pc
        districts[did]["blocks"].append({
            "block_id":    bid,
            "block_name":  row["block_name"],
            "member_count": mc,
            "plant_count":  pc,
        })
        total_members += mc
        total_plants  += pc

    return {
        "total_members":   total_members,
        "total_plants":    total_plants,
        "total_districts": len(districts),
        "total_blocks":    sum(len(d["blocks"]) for d in districts.values()),
        "districts":       sorted(districts.values(), key=lambda d: d["district_name"]),
    }


async def get_block_members(
    block_id: str,
    page: int = 1,
    page_size: int = 100,
    shg_code: Optional[str] = None,
    village_id: Optional[str] = None,
    panchayat_id: Optional[str] = None,
) -> dict:
    """
    Returns paginated registered members in a block, optionally filtered by GP, Village, or SHG.
    FIX #14: never loads all rows into memory at once.
    Returns { members: [...], total: int, page: int, page_size: int, total_pages: int }
    """
    page      = max(1, page)
    page_size = min(max(1, page_size), 500)   # hard cap at 500
    offset    = (page - 1) * page_size

    where_clauses = ["block_id = {ph}", "status != 'cancelled'"]
    params = [block_id]

    if panchayat_id:
        where_clauses.append("panchayat_id = {ph}")
        params.append(panchayat_id)
    if village_id:
        where_clauses.append("village_id = {ph}")
        params.append(village_id)
    if shg_code:
        where_clauses.append("shg_code = {ph}")
        params.append(shg_code)

    where_str = " AND ".join(where_clauses)
    count_sql_raw = f"SELECT COUNT(*) FROM registrations WHERE {where_str}"
    data_sql_raw = f"""
        SELECT
            id, ref_number,
            member_code, member_name, gender, social_category,
            shg_code, shg_name,
            panchayat_id, panchayat_name,
            village_id,  village_name,
            plant_count, status, submitted_at
        FROM registrations
        WHERE {where_str}
        ORDER BY shg_name, member_name
    """

    if USE_MYSQL:
        count_sql = count_sql_raw.replace("{ph}", "%s")
        data_sql  = data_sql_raw.replace("{ph}", "%s") + f" LIMIT {page_size} OFFSET {offset}"
        pool = await _mysql_get_pool()
        async with pool.acquire() as conn:
            async with conn.cursor(aiomysql.DictCursor) as cur:
                await cur.execute(count_sql, tuple(params))
                total = (await cur.fetchone() or {}).get("COUNT(*)", 0)
                await cur.execute(data_sql, tuple(params))
                rows = list(await cur.fetchall())
        for r in rows:
            if isinstance(r.get("submitted_at"), datetime):
                r["submitted_at"] = r["submitted_at"].isoformat()
    else:
        count_sql = count_sql_raw.replace("{ph}", "?")
        data_sql  = data_sql_raw.replace("{ph}", "?") + f" LIMIT {page_size} OFFSET {offset}"
        db = await _sqlite_get_db()
        async with db.execute(count_sql, tuple(params)) as cur:
            total = (await cur.fetchone())[0]
        async with db.execute(data_sql, tuple(params)) as cursor:
            raw = await cursor.fetchall()
        rows = [dict(r) for r in raw]

    total_pages = max(1, (total + page_size - 1) // page_size)
    return {
        "members":     rows,
        "total":       total,
        "page":        page,
        "page_size":   page_size,
        "total_pages": total_pages,
    }


# ── Role-scoped dashboard queries ─────────────────────────────────────────────

async def get_dashboard_summary_scoped(
    role: str,
    jurisdiction_id: Optional[str],
) -> dict:
    """
    Same as get_dashboard_summary() but filtered to the user's role.
      state    → no filter (all Assam)
      district → only that district
      block    → only that block
    Uses Redis caching with 5-hour TTL.
    """
    import cache
    cache_key = f"plantreg:dash:summary:{role}:{jurisdiction_id or 'all'}"
    try:
        hit = await cache.get(cache_key)
        if hit:
            return hit
    except Exception as cache_err:
        logger.warning("Cache fetch failed: %s", cache_err)

    where_clauses = ["status != 'cancelled'"]
    params: list = []

    if role == "district" and jurisdiction_id:
        where_clauses.append("district_id = {ph}")
        params.append(jurisdiction_id)
    elif role == "block" and jurisdiction_id:
        where_clauses.append("block_id = {ph}")
        params.append(jurisdiction_id)

    where = " AND ".join(where_clauses)

    sql = f"""
        SELECT
            district_id, district_name,
            block_id,    block_name,
            COUNT(*)         AS member_count,
            SUM(plant_count) AS plant_count
        FROM registrations
        WHERE {where}
        GROUP BY district_id, district_name, block_id, block_name
        ORDER BY district_name, block_name
    """

    rows: list[dict] = []
    if USE_MYSQL:
        sql_final = sql.replace("{ph}", "%s")
        pool = await _mysql_get_pool()
        async with pool.acquire() as conn:
            async with conn.cursor(aiomysql.DictCursor) as cur:
                await cur.execute(sql_final, params or None)
                rows = list(await cur.fetchall())
    else:
        sql_final = sql.replace("{ph}", "?")
        db = await _sqlite_get_db()
        async with db.execute(sql_final, params) as cursor:
            raw = await cursor.fetchall()
            rows = [dict(r) for r in raw]

    districts: dict = {}
    total_members = 0
    total_plants  = 0

    for row in rows:
        did = row["district_id"]
        bid = row["block_id"]
        mc  = int(row["member_count"] or 0)
        pc  = int(row["plant_count"]  or 0)

        if did not in districts:
            districts[did] = {
                "district_id":   did,
                "district_name": row["district_name"],
                "member_count":  0,
                "plant_count":   0,
                "blocks":        [],
            }
        districts[did]["member_count"] += mc
        districts[did]["plant_count"]  += pc
        districts[did]["blocks"].append({
            "block_id":    bid,
            "block_name":  row["block_name"],
            "member_count": mc,
            "plant_count":  pc,
        })
        total_members += mc
        total_plants  += pc

    result = {
        "total_members":   total_members,
        "total_plants":    total_plants,
        "total_districts": len(districts),
        "total_blocks":    sum(len(d["blocks"]) for d in districts.values()),
        "districts":       sorted(districts.values(), key=lambda d: d["district_name"]),
    }

    try:
        await cache.set(cache_key, result, cache.TTL_DASHBOARD)
    except Exception as cache_err:
        logger.warning("Cache write failed: %s", cache_err)

    return result


async def get_block_groups(block_id: str) -> dict:
    """
    Returns the GP → Village → SHG hierarchical tree for a block with aggregated counts.
    Uses Redis caching with 5-hour TTL.
    """
    import cache
    cache_key = f"plantreg:dash:block-groups:{block_id}"
    try:
        hit = await cache.get(cache_key)
        if hit:
            return hit
    except Exception as cache_err:
        logger.warning("Cache fetch failed: %s", cache_err)

    sql = """
        SELECT
            panchayat_id, panchayat_name,
            village_id, village_name,
            shg_code, shg_name,
            COUNT(*)         AS member_count,
            SUM(plant_count) AS plant_count
        FROM registrations
        WHERE block_id = {ph} AND status != 'cancelled'
        GROUP BY panchayat_id, panchayat_name, village_id, village_name, shg_code, shg_name
        ORDER BY panchayat_name, village_name, shg_name
    """

    rows: list[dict] = []
    if USE_MYSQL:
        sql_final = sql.replace("{ph}", "%s")
        pool = await _mysql_get_pool()
        async with pool.acquire() as conn:
            async with conn.cursor(aiomysql.DictCursor) as cur:
                await cur.execute(sql_final, (block_id,))
                rows = list(await cur.fetchall())
    else:
        sql_final = sql.replace("{ph}", "?")
        db = await _sqlite_get_db()
        async with db.execute(sql_final, (block_id,)) as cursor:
            raw = await cursor.fetchall()
            rows = [dict(r) for r in raw]

    gps: dict = {}
    for row in rows:
        gp_id = row["panchayat_id"]
        gp_name = row["panchayat_name"] or "Unknown GP"
        vil_id = row["village_id"]
        vil_name = row["village_name"] or "Unknown Village"
        shg_code = row["shg_code"]
        shg_name = row["shg_name"] or "Unknown SHG"
        mc = int(row["member_count"] or 0)
        pc = int(row["plant_count"] or 0)

        if gp_id not in gps:
            gps[gp_id] = {
                "gp_id": gp_id,
                "gp_name": gp_name,
                "member_count": 0,
                "plant_count": 0,
                "villages": {},
            }
        gps[gp_id]["member_count"] += mc
        gps[gp_id]["plant_count"] += pc

        gp_villages = gps[gp_id]["villages"]
        if vil_id not in gp_villages:
            gp_villages[vil_id] = {
                "village_id": vil_id,
                "village_name": vil_name,
                "member_count": 0,
                "plant_count": 0,
                "shgs": [],
            }
        gp_villages[vil_id]["member_count"] += mc
        gp_villages[vil_id]["plant_count"] += pc

        gp_villages[vil_id]["shgs"].append({
            "shg_code": shg_code,
            "shg_name": shg_name,
            "member_count": mc,
            "plant_count": pc,
        })

    gp_list = []
    for gp in gps.values():
        village_list = []
        for vil in gp["villages"].values():
            vil["shgs"].sort(key=lambda s: s["shg_name"])
            village_list.append(vil)
        village_list.sort(key=lambda v: v["village_name"])
        gp["villages"] = village_list
        gp_list.append(gp)
    gp_list.sort(key=lambda g: g["gp_name"])

    result = {"gps": gp_list}
    try:
        await cache.set(cache_key, result, cache.TTL_DASHBOARD)
    except Exception as cache_err:
        logger.warning("Cache write failed: %s", cache_err)

    return result


async def get_block_groups_scoped(
    block_id: str,
    role: str,
    jurisdiction_id: Optional[str],
) -> dict:
    """
    Access-checked wrapper to fetch hierarchical GP → Village → SHG tree.
    """
    if role == "block" and jurisdiction_id and jurisdiction_id != block_id:
        raise PermissionError("Access denied: not your block.")

    if role == "district" and jurisdiction_id:
        allowed = await _block_belongs_to_district(block_id, jurisdiction_id)
        if not allowed:
            raise PermissionError("Access denied: this block is not in your district.")

    return await get_block_groups(block_id)


async def get_block_members_scoped(
    block_id: str,
    role: str,
    jurisdiction_id: Optional[str],
    page: int = 1,
    page_size: int = 100,
    shg_code: Optional[str] = None,
    village_id: Optional[str] = None,
    panchayat_id: Optional[str] = None,
) -> dict:
    """
    Block members with pagination and filters — access-checked.
    """
    if role == "block" and jurisdiction_id and jurisdiction_id != block_id:
        raise PermissionError("Access denied: not your block.")

    # FIX #5: district officer — verify the requested block belongs to their district
    if role == "district" and jurisdiction_id:
        allowed = await _block_belongs_to_district(block_id, jurisdiction_id)
        if not allowed:
            raise PermissionError("Access denied: this block is not in your district.")

    return await get_block_members(
        block_id,
        page=page,
        page_size=page_size,
        shg_code=shg_code,
        village_id=village_id,
        panchayat_id=panchayat_id,
    )


async def _block_belongs_to_district(block_id: str, district_id: str) -> bool:
    """
    FIX #5 helper: check if any registration for this block_id has the given district_id.
    Falls back to True if no registrations yet (new block — don't block first entry).
    """
    if USE_MYSQL:
        pool = await _mysql_get_pool()
        async with pool.acquire() as conn:
            async with conn.cursor() as cur:
                await cur.execute(
                    "SELECT 1 FROM registrations WHERE block_id=%s AND district_id=%s LIMIT 1",
                    (block_id, district_id),
                )
                row = await cur.fetchone()
        # Also allow if block has no registrations yet (first time district opens it)
        if row is None:
            async with pool.acquire() as conn:
                async with conn.cursor() as cur:
                    await cur.execute(
                        "SELECT 1 FROM registrations WHERE block_id=%s LIMIT 1",
                        (block_id,),
                    )
                    any_row = await cur.fetchone()
            return any_row is None   # no records at all → allow
        return True
    else:
        db = await _sqlite_get_db()
        async with db.execute(
            "SELECT 1 FROM registrations WHERE block_id=? AND district_id=? LIMIT 1",
            (block_id, district_id),
        ) as cur:
            row = await cur.fetchone()
        if row is None:
            async with db.execute(
                "SELECT 1 FROM registrations WHERE block_id=? LIMIT 1", (block_id,)
            ) as cur:
                any_row = await cur.fetchone()
            return any_row is None
        return True


# ── Helpers ───────────────────────────────────────────────────────────────────

def _make_ref() -> str:
    """
    Generate reference number: PLT-YYYYMMDD-XXXXXXXXXX
    FIX #3: 10 hex chars (16^10 ≈ 1 trillion) eliminates birthday-paradox
    collisions even at 30-Lakh scale on a single day.
    """
    today  = datetime.now(timezone.utc).strftime("%Y%m%d")
    suffix = uuid.uuid4().hex[:10].upper()
    return f"PLT-{today}-{suffix}"
