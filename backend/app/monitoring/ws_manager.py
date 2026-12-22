from __future__ import annotations

import asyncio
from collections import deque
from dataclasses import dataclass
from typing import Any, Deque, Dict, Optional

from fastapi import WebSocket


@dataclass
class WSClient:
    websocket: WebSocket
    user_id: int
    role: str
    allowed_key_ids: set[int]


class MonitoringWSManager:
    """Manages authenticated WebSocket clients with bounded queues and RBAC isolation."""

    def __init__(self, history_limit: int = 120) -> None:
        self._clients: list[WSClient] = []
        self._history: Deque[dict[str, Any]] = deque(maxlen=history_limit)
        self._lock = asyncio.Lock()

    async def connect(self, websocket: WebSocket, user_id: int, role: str, allowed_key_ids: set[int]) -> WSClient:
        await websocket.accept()
        client = WSClient(
            websocket=websocket,
            user_id=user_id,
            role=role,
            allowed_key_ids=allowed_key_ids,
        )
        async with self._lock:
            self._clients.append(client)
        # Send recent authorized events immediately
        for event in list(self._history)[-25:]:
            filtered = self._filter_for_client(event, client)
            if filtered is not None:
                try:
                    await websocket.send_json({"type": "event", "data": filtered})
                except Exception:
                    break
        return client

    async def disconnect(self, client: WSClient) -> None:
        async with self._lock:
            if client in self._clients:
                self._clients.remove(client)

    @staticmethod
    def _filter_for_client(event: Dict[str, Any], client: WSClient) -> Optional[Dict[str, Any]]:
        if client.role == "ADMIN":
            return event
        key_id = event.get("api_key_id")
        owner_id = event.get("user_id")
        if client.role == "DEVELOPER":
            if key_id in client.allowed_key_ids or owner_id == client.user_id:
                return event
            return None
        # VIEWER receives sanitized aggregate-safe monitoring events without request/response payloads
        sanitized = dict(event)
        sanitized["api_key_prefix"] = "redacted" if event.get("api_key_prefix") else None
        sanitized.pop("request_data", None)
        sanitized.pop("response_data", None)
        return sanitized

    async def broadcast(self, event: Dict[str, Any]) -> None:
        self._history.append(event)
        async with self._lock:
            clients = list(self._clients)
        stale: list[WSClient] = []
        for client in clients:
            payload = self._filter_for_client(event, client)
            if payload is None:
                continue
            try:
                await asyncio.wait_for(
                    client.websocket.send_json({"type": "event", "data": payload}),
                    timeout=1.5,
                )
            except Exception:
                stale.append(client)
        if stale:
            async with self._lock:
                for client in stale:
                    if client in self._clients:
                        self._clients.remove(client)


ws_manager = MonitoringWSManager()
