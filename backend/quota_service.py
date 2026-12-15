"""Server-side Daily Quota Guard, Pro subscription entitlements, and burst limiter."""

from __future__ import annotations

import asyncio
from collections import defaultdict, deque
from datetime import datetime, timedelta, timezone
import os
from pathlib import Path
import sqlite3
import threading
import time
from typing import Any, Deque, Dict, Optional

import httpx


def _env_int(name: str, default: int) -> int:
    try:
        val = int(os.getenv(name, str(default)))
        return max(1, val)
    except (TypeError, ValueError):
        return default


def utc_day_key() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%d")


def next_utc_reset_iso() -> str:
    now = datetime.now(timezone.utc)
    tomorrow = now.replace(hour=0, minute=0, second=0, microsecond=0)
    return (tomorrow + timedelta(days=1)).isoformat()


class QuotaExceededError(RuntimeError):
    """Raised when a user or IP exceeds daily quota or per-minute burst rate."""

    def __init__(self, code: str, message: str, status: Dict[str, Any]) -> None:
        super().__init__(message)
        self.code = code
        self.status = status


class QuotaGuardService:
    """Enforces daily AI turn caps (SQLite or Supabase RPC), Pro tier limits, and burst limits."""

    def __init__(self, db_path: Path) -> None:
        self.db_path = db_path
        self._lock = threading.Lock()
        self._burst_windows: Dict[str, Deque[float]] = defaultdict(deque)
        self._init_sqlite()

    def _init_sqlite(self) -> None:
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        with sqlite3.connect(self.db_path) as conn:
            conn.execute(
                """
                create table if not exists daily_quotas (
                    subject_key text not null,
                    day_key text not null,
                    used_count integer not null default 0,
                    primary key (subject_key, day_key)
                )
                """
            )
            conn.execute(
                """
                create table if not exists user_subscriptions (
                    subject_key text primary key,
                    tier text not null default 'free',
                    product_id text,
                    expires_at text,
                    updated_at text not null
                )
                """
            )
            conn.execute(
                """
                create table if not exists ad_reward_claims (
                    subject_key text not null,
                    day_key text not null,
                    claim_count integer not null default 0,
                    primary key (subject_key, day_key)
                )
                """
            )
            conn.commit()

    def daily_limit(self, is_authenticated: bool, tier: str = "free") -> int:
        if tier == "pro":
            return _env_int("DAILY_PRO_QUOTA", 200)
        if is_authenticated:
            return _env_int("DAILY_AUTH_QUOTA", 20)
        return _env_int("DAILY_FREE_QUOTA", 10)

    def burst_limit_per_min(self) -> int:
        return _env_int("BURST_LIMIT_PER_MIN", 12)

    @staticmethod
    def _supabase_rpc_config() -> Optional[tuple[str, str]]:
        url = (os.getenv("SUPABASE_URL") or "").strip().rstrip("/")
        service_key = (os.getenv("SUPABASE_SERVICE_ROLE_KEY") or "").strip()
        if url and service_key:
            return url, service_key
        return None

    def _check_burst(self, ip_key: str) -> None:
        limit = self.burst_limit_per_min()
        now = time.monotonic()
        with self._lock:
            q = self._burst_windows[ip_key]
            while q and (now - q[0]) > 60.0:
                q.popleft()
            if len(q) >= limit:
                raise QuotaExceededError(
                    "RATE_LIMIT_EXCEEDED",
                    f"Too many AI requests in 1 minute (limit {limit}/min). Please wait a few seconds.",
                    {"burstLimit": limit, "retryAfterSec": 15},
                )
            q.append(now)

    def _sqlite_get_subscription(self, subject_key: str) -> Dict[str, Any]:
        with self._lock, sqlite3.connect(self.db_path) as conn:
            row = conn.execute(
                "select tier, product_id, expires_at from user_subscriptions where subject_key = ?",
                (subject_key,),
            ).fetchone()
        if not row:
            return {"tier": "free", "productId": None, "expiresAt": None}
        tier, product_id, expires_at = row[0], row[1], row[2]
        if tier == "pro" and expires_at:
            try:
                exp_dt = datetime.fromisoformat(expires_at.replace("Z", "+00:00"))
                if exp_dt < datetime.now(timezone.utc):
                    tier = "free"
            except ValueError:
                pass
        return {"tier": tier or "free", "productId": product_id, "expiresAt": expires_at}

    def _sqlite_set_subscription(
        self,
        subject_key: str,
        tier: str,
        product_id: Optional[str] = None,
        expires_at: Optional[str] = None,
    ) -> None:
        now_iso = datetime.now(timezone.utc).isoformat()
        with self._lock, sqlite3.connect(self.db_path) as conn:
            conn.execute(
                """
                insert into user_subscriptions (subject_key, tier, product_id, expires_at, updated_at)
                values (?, ?, ?, ?, ?)
                on conflict(subject_key) do update set
                    tier = excluded.tier,
                    product_id = excluded.product_id,
                    expires_at = excluded.expires_at,
                    updated_at = excluded.updated_at
                """,
                (subject_key, tier, product_id, expires_at, now_iso),
            )
            conn.commit()

    def _sqlite_clear_subject(self, subject_key: str) -> None:
        with self._lock, sqlite3.connect(self.db_path) as conn:
            conn.execute("delete from daily_quotas where subject_key = ?", (subject_key,))
            conn.execute("delete from user_subscriptions where subject_key = ?", (subject_key,))
            conn.execute("delete from ad_reward_claims where subject_key = ?", (subject_key,))
            conn.commit()

    def _sqlite_consume_ad_claim(self, subject_key: str, day_key: str, max_claims: int) -> tuple[bool, int]:
        with self._lock, sqlite3.connect(self.db_path) as conn:
            conn.execute("begin immediate")
            row = conn.execute(
                "select claim_count from ad_reward_claims where subject_key = ? and day_key = ?",
                (subject_key, day_key),
            ).fetchone()
            claimed = int(row[0]) if row else 0
            if claimed >= max_claims:
                conn.rollback()
                return False, claimed
            new_claimed = claimed + 1
            conn.execute(
                """
                insert into ad_reward_claims (subject_key, day_key, claim_count)
                values (?, ?, ?)
                on conflict(subject_key, day_key) do update set claim_count = excluded.claim_count
                """,
                (subject_key, day_key, new_claimed),
            )
            conn.commit()
            return True, new_claimed

    def _sqlite_get_used(self, subject_key: str, day_key: str) -> int:
        with self._lock, sqlite3.connect(self.db_path) as conn:
            row = conn.execute(
                "select used_count from daily_quotas where subject_key = ? and day_key = ?",
                (subject_key, day_key),
            ).fetchone()
            return int(row[0]) if row else 0

    def _sqlite_consume(self, subject_key: str, day_key: str, limit: int) -> tuple[bool, int, int]:
        with self._lock, sqlite3.connect(self.db_path) as conn:
            conn.execute("begin immediate")
            row = conn.execute(
                "select used_count from daily_quotas where subject_key = ? and day_key = ?",
                (subject_key, day_key),
            ).fetchone()
            used = int(row[0]) if row else 0
            if used >= limit:
                conn.rollback()
                return False, used, 0
            new_used = used + 1
            conn.execute(
                """
                insert into daily_quotas (subject_key, day_key, used_count)
                values (?, ?, ?)
                on conflict(subject_key, day_key) do update set used_count = excluded.used_count
                """,
                (subject_key, day_key, new_used),
            )
            conn.commit()
            return True, new_used, max(0, limit - new_used)

    def _sqlite_refund(self, subject_key: str, day_key: str) -> None:
        with self._lock, sqlite3.connect(self.db_path) as conn:
            conn.execute(
                """
                update daily_quotas
                set used_count = max(0, used_count - 1)
                where subject_key = ? and day_key = ?
                """,
                (subject_key, day_key),
            )
            conn.commit()

    async def get_subscription(self, subject_key: str) -> Dict[str, Any]:
        sub = await asyncio.to_thread(self._sqlite_get_subscription, subject_key)
        if sub["tier"] == "pro":
            return sub
        rpc_cfg = self._supabase_rpc_config()
        if rpc_cfg and subject_key.startswith("user:"):
            user_id = subject_key.split(":", 1)[1]
            url, service_key = rpc_cfg
            try:
                async with httpx.AsyncClient(timeout=5.0) as client:
                    res = await client.get(
                        f"{url}/rest/v1/profiles",
                        params={
                            "id": f"eq.{user_id}",
                            "select": "subscription_tier,subscription_product_id,subscription_expires_at",
                        },
                        headers={"apikey": service_key, "Authorization": f"Bearer {service_key}"},
                    )
                if res.status_code == 200 and res.json():
                    row = res.json()[0]
                    tier = row.get("subscription_tier") or "free"
                    expires_at = row.get("subscription_expires_at")
                    if tier == "pro" and expires_at:
                        try:
                            exp_dt = datetime.fromisoformat(str(expires_at).replace("Z", "+00:00"))
                            if exp_dt < datetime.now(timezone.utc):
                                tier = "free"
                        except ValueError:
                            pass
                    return {
                        "tier": tier,
                        "productId": row.get("subscription_product_id"),
                        "expiresAt": expires_at,
                    }
            except Exception:
                pass
        return sub

    async def set_subscription(
        self,
        subject_key: str,
        tier: str,
        *,
        product_id: Optional[str] = None,
        expires_at: Optional[str] = None,
    ) -> Dict[str, Any]:
        clean_tier = "pro" if tier == "pro" else "free"
        await asyncio.to_thread(
            self._sqlite_set_subscription, subject_key, clean_tier, product_id, expires_at
        )
        rpc_cfg = self._supabase_rpc_config()
        if rpc_cfg and subject_key.startswith("user:"):
            user_id = subject_key.split(":", 1)[1]
            url, service_key = rpc_cfg
            try:
                async with httpx.AsyncClient(timeout=8.0) as client:
                    await client.post(
                        f"{url}/rest/v1/profiles",
                        json={
                            "id": user_id,
                            "subscription_tier": clean_tier,
                            "subscription_status": "active" if clean_tier == "pro" else "inactive",
                            "subscription_product_id": product_id,
                            "subscription_expires_at": expires_at,
                        },
                        headers={
                            "apikey": service_key,
                            "Authorization": f"Bearer {service_key}",
                            "Prefer": "resolution=merge-duplicates,return=minimal",
                        },
                    )
            except Exception:
                pass
        return {"subject": subject_key, "tier": clean_tier, "productId": product_id, "expiresAt": expires_at}

    async def clear_subject(self, subject_key: str) -> None:
        await asyncio.to_thread(self._sqlite_clear_subject, subject_key)

    async def get_status(self, subject_key: str, is_authenticated: bool) -> Dict[str, Any]:
        day = utc_day_key()
        sub = await self.get_subscription(subject_key)
        tier = sub["tier"]
        limit = self.daily_limit(is_authenticated, tier)
        rpc_cfg = self._supabase_rpc_config()
        used = None

        if rpc_cfg:
            url, service_key = rpc_cfg
            try:
                async with httpx.AsyncClient(timeout=5.0) as client:
                    res = await client.get(
                        f"{url}/rest/v1/daily_quotas",
                        params={"subject_key": f"eq.{subject_key}", "day_key": f"eq.{day}", "select": "used_count"},
                        headers={"apikey": service_key, "Authorization": f"Bearer {service_key}"},
                    )
                if res.status_code == 200:
                    rows = res.json()
                    used = int(rows[0]["used_count"]) if rows else 0
            except Exception:
                used = None

        if used is None:
            used = await asyncio.to_thread(self._sqlite_get_used, subject_key, day)

        return {
            "subject": subject_key,
            "authenticated": is_authenticated,
            "tier": tier,
            "day": day,
            "used": used,
            "limit": limit,
            "remaining": max(0, limit - used),
            "resetAt": next_utc_reset_iso(),
            "storage": "supabase" if rpc_cfg else "sqlite",
        }

    async def consume(self, subject_key: str, ip_key: str, is_authenticated: bool) -> Dict[str, Any]:
        self._check_burst(ip_key)
        day = utc_day_key()
        sub = await self.get_subscription(subject_key)
        tier = sub["tier"]
        limit = self.daily_limit(is_authenticated, tier)
        rpc_cfg = self._supabase_rpc_config()

        allowed: Optional[bool] = None
        used = 0
        remaining = limit
        storage = "sqlite"

        if rpc_cfg:
            url, service_key = rpc_cfg
            try:
                async with httpx.AsyncClient(timeout=5.0) as client:
                    res = await client.post(
                        f"{url}/rest/v1/rpc/consume_daily_quota",
                        json={"p_subject": subject_key, "p_day": day, "p_limit": limit},
                        headers={"apikey": service_key, "Authorization": f"Bearer {service_key}"},
                    )
                if res.status_code == 200:
                    rows = res.json()
                    row = rows[0] if isinstance(rows, list) and rows else rows
                    if isinstance(row, dict) and "allowed" in row:
                        allowed = bool(row["allowed"])
                        used = int(row.get("used_count", 0))
                        remaining = int(row.get("remaining", max(0, limit - used)))
                        storage = "supabase"
            except Exception:
                allowed = None

        if allowed is None:
            allowed, used, remaining = await asyncio.to_thread(
                self._sqlite_consume, subject_key, day, limit
            )

        status = {
            "subject": subject_key,
            "authenticated": is_authenticated,
            "tier": tier,
            "day": day,
            "used": used,
            "limit": limit,
            "remaining": remaining,
            "resetAt": next_utc_reset_iso(),
            "storage": storage,
        }

        if not allowed:
            hint = (
                "Upgrade to Verbo AI Pro for unlimited daily coaching, or switch to Built-in Free Mode."
                if tier != "pro"
                else "Daily AI safety cap reached. Switch to Built-in Free Mode until reset."
            )
            raise QuotaExceededError(
                "DAILY_QUOTA_EXCEEDED",
                f"Daily AI quota reached ({used}/{limit}). {hint}",
                status,
            )

        return status

    async def refund(self, subject_key: str) -> None:
        day = utc_day_key()
        rpc_cfg = self._supabase_rpc_config()
        if rpc_cfg:
            url, service_key = rpc_cfg
            try:
                async with httpx.AsyncClient(timeout=5.0) as client:
                    res = await client.get(
                        f"{url}/rest/v1/daily_quotas",
                        params={"subject_key": f"eq.{subject_key}", "day_key": f"eq.{day}", "select": "used_count"},
                        headers={"apikey": service_key, "Authorization": f"Bearer {service_key}"},
                    )
                    if res.status_code == 200 and res.json():
                        cur = int(res.json()[0]["used_count"])
                        await client.patch(
                            f"{url}/rest/v1/daily_quotas",
                            params={"subject_key": f"eq.{subject_key}", "day_key": f"eq.{day}"},
                            json={"used_count": max(0, cur - 1)},
                            headers={"apikey": service_key, "Authorization": f"Bearer {service_key}"},
                        )
                        return
            except Exception:
                pass
        await asyncio.to_thread(self._sqlite_refund, subject_key, day)

    async def grant_ad_reward(
        self, subject_key: str, is_authenticated: bool, bonus: int = 2
    ) -> Dict[str, Any]:
        day = utc_day_key()
        max_claims = _env_int("MAX_DAILY_AD_REWARDS", 1)
        allowed, claimed = await asyncio.to_thread(
            self._sqlite_consume_ad_claim, subject_key, day, max_claims
        )
        if not allowed:
            status = await self.get_status(subject_key, is_authenticated)
            status["adClaimsUsed"] = claimed
            status["adClaimsLimit"] = max_claims
            raise QuotaExceededError(
                "AD_REWARD_LIMIT_EXCEEDED",
                f"Daily ad reward limit reached ({claimed}/{max_claims}). Upgrade to Pro or wait for daily reset.",
                status,
            )
        for _ in range(max(1, min(bonus, 5))):
            await self.refund(subject_key)
        return await self.get_status(subject_key, is_authenticated)
