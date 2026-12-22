from __future__ import annotations

import ipaddress
from typing import Iterable

from fastapi import Request


def validate_ip_address(value: str) -> str:
    raw = (value or "").strip()
    if "/" in raw:
        net = ipaddress.ip_network(raw, strict=False)
        return str(net)
    addr = ipaddress.ip_address(raw)
    return str(addr)


def ip_matches_entry(client_ip: str, entry_ip: str) -> bool:
    try:
        client = ipaddress.ip_address(client_ip)
        if "/" in entry_ip:
            return client in ipaddress.ip_network(entry_ip, strict=False)
        return client == ipaddress.ip_address(entry_ip)
    except ValueError:
        return client_ip == entry_ip


def extract_client_ip(request: Request, trusted_proxies: Iterable[str]) -> str:
    peer_ip = request.client.host if request.client and request.client.host else "127.0.0.1"
    trusted_set = {p.strip() for p in trusted_proxies if p.strip()}

    # Only trust forwarded headers when the direct socket peer is an explicitly trusted proxy.
    if peer_ip in trusted_set:
        xff = request.headers.get("X-Forwarded-For", "").strip()
        if xff:
            candidate = xff.split(",")[0].strip()
            try:
                ipaddress.ip_address(candidate)
                return candidate
            except ValueError:
                pass
        x_real = request.headers.get("X-Real-IP", "").strip()
        if x_real:
            try:
                ipaddress.ip_address(x_real)
                return x_real
            except ValueError:
                pass

    return peer_ip
