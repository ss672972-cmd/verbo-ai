"""Lightweight Supabase Auth verification & Postgres RLS sync via httpx."""

from __future__ import annotations

import asyncio
import os
import time
from typing import Any, Dict, List, Optional, Tuple

import httpx


class SupabaseAuthError(RuntimeError):
    """Raised when a bearer token is invalid or Supabase auth rejects it."""


class SupabaseSyncService:
    """Verifies Supabase JWTs and syncs sessions + learner memories with Postgres."""

    def __init__(self) -> None:
        self._token_cache: Dict[str, Tuple[float, Dict[str, Any]]] = {}

    @staticmethod
    def _config() -> Optional[Tuple[str, str]]:
        url = (os.getenv("SUPABASE_URL") or "").strip().rstrip("/")
        anon_key = (os.getenv("SUPABASE_ANON_KEY") or "").strip()
        if url and anon_key:
            return url, anon_key
        return None

    def is_configured(self) -> bool:
        return self._config() is not None

    def public_config(self) -> Dict[str, Any]:
        cfg = self._config()
        if not cfg:
            return {"enabled": False, "url": None, "anonKey": None}
        url, anon_key = cfg
        return {"enabled": True, "url": url, "anonKey": anon_key}

    async def verify_user(self, token: str) -> Dict[str, Any]:
        cfg = self._config()
        if not cfg:
            raise SupabaseAuthError("Supabase is not configured on the server.")
        clean_token = (token or "").strip()
        if not clean_token:
            raise SupabaseAuthError("Missing Bearer token.")

        now = time.monotonic()
        cached = self._token_cache.get(clean_token)
        if cached and cached[0] > now:
            return cached[1]

        url, anon_key = cfg
        async with httpx.AsyncClient(timeout=8.0) as client:
            res = await client.get(
                f"{url}/auth/v1/user",
                headers={
                    "apikey": anon_key,
                    "Authorization": f"Bearer {clean_token}",
                },
            )
        if res.status_code != 200:
            self._token_cache.pop(clean_token, None)
            raise SupabaseAuthError("Invalid or expired Supabase session token.")

        user = res.json()
        info = {
            "id": user.get("id"),
            "email": user.get("email"),
            "full_name": (user.get("user_metadata") or {}).get("full_name") or user.get("email") or "Learner",
            "provider": (user.get("app_metadata") or {}).get("provider") or "email",
        }
        if not info["id"]:
            raise SupabaseAuthError("Supabase user response missing id.")

        # Cache valid token briefly (60s) to avoid repeated auth round-trips
        if len(self._token_cache) > 200:
            self._token_cache.clear()
        self._token_cache[clean_token] = (now + 60.0, info)
        return info

    async def fetch_cloud_state(self, user: Dict[str, Any], token: str) -> Dict[str, Any]:
        cfg = self._config()
        if not cfg:
            return {"cloudEnabled": False}
        url, anon_key = cfg
        headers = {
            "apikey": anon_key,
            "Authorization": f"Bearer {token}",
        }

        async with httpx.AsyncClient(timeout=10.0) as client:
            sess_res, mem_res = await asyncio.gather(
                client.get(
                    f"{url}/rest/v1/practice_sessions",
                    params={
                        "user_id": f"eq.{user['id']}",
                        "order": "ts.asc",
                        "limit": "200",
                    },
                    headers=headers,
                ),
                client.get(
                    f"{url}/rest/v1/learner_memories",
                    params={"user_id": f"eq.{user['id']}"},
                    headers=headers,
                ),
            )

        if sess_res.status_code >= 400 or mem_res.status_code >= 400:
            raise RuntimeError("Failed to read cloud state from Supabase Postgres.")

        sessions_out = [
            {
                "id": r["id"],
                "ts": r["ts"],
                "dateKey": r["date_key"],
                "mode": r["mode"],
                "label": r["label"],
                "band": float(r["band"]) if r.get("band") is not None else None,
                "overall": int(r.get("overall") or 0),
                "wpm": r.get("wpm"),
                "fillerCount": int(r.get("filler_count") or 0),
                "wordCount": int(r.get("word_count") or 0),
                "pillars": r.get("pillars"),
                "verdict": r.get("verdict") or "",
            }
            for r in sess_res.json()
        ]

        shared_memory: List[str] = []
        avatar_memories: Dict[str, List[str]] = {}
        for row in mem_res.json():
            scope = row.get("scope")
            notes = row.get("notes") if isinstance(row.get("notes"), list) else []
            if scope == "__shared__":
                shared_memory = [str(n) for n in notes]
            elif scope:
                avatar_memories[scope] = [str(n) for n in notes]

        return {
            "cloudEnabled": True,
            "user": user,
            "sessions": sessions_out,
            "sharedMemory": shared_memory,
            "avatarMemories": avatar_memories,
        }

    async def push_cloud_state(
        self,
        user: Dict[str, Any],
        token: str,
        *,
        sessions: List[Dict[str, Any]],
        shared_memory: List[str],
        avatar_memories: Dict[str, List[str]],
    ) -> Dict[str, Any]:
        cfg = self._config()
        if not cfg:
            return {"cloudEnabled": False}
        url, anon_key = cfg
        headers = {
            "apikey": anon_key,
            "Authorization": f"Bearer {token}",
            "Content-Type": "application/json",
            "Prefer": "resolution=merge-duplicates,return=minimal",
        }

        async with httpx.AsyncClient(timeout=12.0) as client:
            prof_res = await client.post(
                f"{url}/rest/v1/profiles",
                json={
                    "id": user["id"],
                    "email": user.get("email"),
                    "full_name": user.get("full_name"),
                },
                headers=headers,
            )
            if prof_res.status_code >= 400:
                raise RuntimeError(f"Profile sync failed ({prof_res.status_code}).")

            if sessions:
                rows = [
                    {
                        "id": str(s["id"]),
                        "user_id": user["id"],
                        "ts": s["ts"],
                        "date_key": s["dateKey"],
                        "mode": s["mode"],
                        "label": s["label"],
                        "band": s.get("band"),
                        "overall": int(s.get("overall") or 0),
                        "wpm": s.get("wpm"),
                        "filler_count": int(s.get("fillerCount") or 0),
                        "word_count": int(s.get("wordCount") or 0),
                        "pillars": s.get("pillars"),
                        "verdict": str(s.get("verdict") or "")[:180],
                    }
                    for s in sessions[-200:]
                ]
                sess_res = await client.post(
                    f"{url}/rest/v1/practice_sessions",
                    json=rows,
                    headers=headers,
                )
                if sess_res.status_code >= 400:
                    raise RuntimeError(f"Session sync failed ({sess_res.status_code}).")

            mem_rows = [
                {
                    "user_id": user["id"],
                    "scope": "__shared__",
                    "notes": [str(n) for n in shared_memory[:16]],
                }
            ]
            for avatar_id, notes in avatar_memories.items():
                if isinstance(notes, list):
                    mem_rows.append(
                        {
                            "user_id": user["id"],
                            "scope": str(avatar_id),
                            "notes": [str(n) for n in notes[:16]],
                        }
                    )

            mem_res = await client.post(
                f"{url}/rest/v1/learner_memories",
                json=mem_rows,
                headers=headers,
            )
            if mem_res.status_code >= 400:
                raise RuntimeError(f"Memory sync failed ({mem_res.status_code}).")

        return {"cloudEnabled": True, "syncedSessions": len(sessions[-200:])}

    async def delete_user_account(self, user: Dict[str, Any], token: str) -> Dict[str, Any]:
        """Delete user cloud records and Auth identity (Apple Guideline 5.1.1(v))."""
        cfg = self._config()
        if not cfg:
            return {"deleted": False, "reason": "Supabase not configured"}
        url, anon_key = cfg
        user_id = user["id"]
        user_headers = {
            "apikey": anon_key,
            "Authorization": f"Bearer {token}",
        }

        async with httpx.AsyncClient(timeout=12.0) as client:
            await asyncio.gather(
                client.delete(
                    f"{url}/rest/v1/practice_sessions",
                    params={"user_id": f"eq.{user_id}"},
                    headers=user_headers,
                ),
                client.delete(
                    f"{url}/rest/v1/learner_memories",
                    params={"user_id": f"eq.{user_id}"},
                    headers=user_headers,
                ),
                client.delete(
                    f"{url}/rest/v1/profiles",
                    params={"id": f"eq.{user_id}"},
                    headers=user_headers,
                ),
            )

            service_key = (os.getenv("SUPABASE_SERVICE_ROLE_KEY") or "").strip()
            auth_deleted = False
            if service_key:
                srv_headers = {
                    "apikey": service_key,
                    "Authorization": f"Bearer {service_key}",
                }
                await client.delete(
                    f"{url}/rest/v1/daily_quotas",
                    params={"subject_key": f"eq.user:{user_id}"},
                    headers=srv_headers,
                )
                auth_res = await client.delete(
                    f"{url}/auth/v1/admin/users/{user_id}",
                    headers=srv_headers,
                )
                auth_deleted = auth_res.status_code in (200, 204)

        self._token_cache.pop(token.strip(), None)
        return {"deleted": True, "authUserDeleted": auth_deleted}

    async def record_subscription_event(
        self,
        *,
        event_id: str,
        user_id: str,
        event_type: str,
        product_id: Optional[str],
        store: Optional[str],
        payload: Dict[str, Any],
    ) -> None:
        url = (os.getenv("SUPABASE_URL") or "").strip().rstrip("/")
        service_key = (os.getenv("SUPABASE_SERVICE_ROLE_KEY") or "").strip()
        if not url or not service_key:
            return
        try:
            async with httpx.AsyncClient(timeout=8.0) as client:
                await client.post(
                    f"{url}/rest/v1/subscription_events",
                    json={
                        "id": event_id,
                        "user_id": user_id,
                        "event_type": event_type,
                        "product_id": product_id,
                        "store": store,
                        "payload": payload,
                    },
                    headers={
                        "apikey": service_key,
                        "Authorization": f"Bearer {service_key}",
                        "Prefer": "resolution=merge-duplicates,return=minimal",
                    },
                )
        except Exception:
            pass

    async def send_email_otp(
        self,
        email: str,
        *,
        redirect_to: Optional[str] = None,
    ) -> Dict[str, Any]:
        cfg = self._config()
        if not cfg:
            raise SupabaseAuthError("Supabase is not configured on the server.")
        url, anon_key = cfg
        clean_email = (email or "").strip().lower()
        if "@" not in clean_email:
            raise ValueError("Please enter a valid email address.")
        clean_redirect = (redirect_to or "").strip()
        params = {"redirect_to": clean_redirect} if clean_redirect else None
        async with httpx.AsyncClient(timeout=10.0) as client:
            res = await client.post(
                f"{url}/auth/v1/otp",
                params=params,
                json={"email": clean_email, "create_user": True},
                headers={"apikey": anon_key, "Content-Type": "application/json"},
            )
        if res.status_code >= 400:
            detail = "Failed to send verification code."
            try:
                detail = res.json().get("msg") or res.json().get("error_description") or detail
            except Exception:
                pass
            raise SupabaseAuthError(detail)
        return {"sent": True, "email": clean_email}

    async def verify_email_otp(self, email: str, token: str) -> Dict[str, Any]:
        cfg = self._config()
        if not cfg:
            raise SupabaseAuthError("Supabase is not configured on the server.")
        url, anon_key = cfg
        clean_email = (email or "").strip().lower()
        clean_code = (token or "").strip()
        if "@" not in clean_email or not clean_code:
            raise ValueError("Enter both your email and the 6-digit code.")
        async with httpx.AsyncClient(timeout=10.0) as client:
            res = await client.post(
                f"{url}/auth/v1/verify",
                json={"email": clean_email, "token": clean_code, "type": "email"},
                headers={"apikey": anon_key, "Content-Type": "application/json"},
            )
        if res.status_code >= 400:
            detail = "Invalid or expired verification code."
            try:
                detail = res.json().get("msg") or res.json().get("error_description") or detail
            except Exception:
                pass
            raise SupabaseAuthError(detail)
        body = res.json()
        access_token = body.get("access_token")
        if not access_token:
            raise SupabaseAuthError("Verification succeeded without an access token.")
        user = body.get("user") or {}
        return {
            "accessToken": access_token,
            "user": {
                "id": user.get("id"),
                "email": user.get("email") or clean_email,
                "full_name": (user.get("user_metadata") or {}).get("full_name") or clean_email,
                "provider": (user.get("app_metadata") or {}).get("provider") or "email",
            },
        }
