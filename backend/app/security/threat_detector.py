from __future__ import annotations

import re
from dataclasses import dataclass
from typing import Any, Iterable, Optional

MAX_INSPECT_LENGTH = 4096

SENSITIVE_KEYS = frozenset({
    "password",
    "new_password",
    "current_password",
    "confirm_password",
    "token",
    "access_token",
    "refresh_token",
    "secret",
    "api_key",
    "x-api-key",
    "authorization",
    "cookie",
    "set-cookie",
    "password_hash",
    "key_hash",
})

# Bounded regex patterns (no nested backtracking quantifiers -> linear-time evaluation).
BUILTIN_SIGNATURES: list[tuple[str, re.Pattern[str], str]] = [
    (
        "SQLi",
        re.compile(
            r"(?i)(?:\bunion\s+(?:all\s+)?select\b|\bdrop\s+table\b|\bor\s+1\s*=\s*1\b|'\s*or\s*'1'\s*=\s*'1|\bexec\s*\(|;\s*--)"
        ),
        "Critical",
    ),
    (
        "XSS",
        re.compile(
            r"(?i)(?:<\s*script\b|javascript:|on(?:error|load|click|mouseover)\s*=|<\s*iframe\b)"
        ),
        "High",
    ),
    (
        "PathTraversal",
        re.compile(r"(?:\.\./|\.\.\\|%2e%2e%2f|%2e%2e/)", re.IGNORECASE),
        "High",
    ),
    (
        "CommandInjection",
        re.compile(r"(?:;\s*(?:rm|cat|curl|wget|powershell|cmd)\b|`[^`]{1,120}`|\$\([^)]{1,120}\))", re.IGNORECASE),
        "Critical",
    ),
    (
        "HeaderInjection",
        re.compile(r"(?:%0d%0a|\r\n|\r|\n)"),
        "Medium",
    ),
]


@dataclass
class ThreatFinding:
    detected: bool
    threat_type: Optional[str] = None
    severity: str = "Low"
    action: str = "Log"
    rule_name: Optional[str] = None


def compile_safe_pattern(pattern: str) -> re.Pattern[str]:
    if len(pattern) > 256:
        raise ValueError("Regex pattern length must not exceed 256 characters.")
    if re.search(r"\([^)]*[+*][^)]*\)[+*]", pattern):
        raise ValueError("Pattern rejected: potential catastrophic backtracking detected.")
    return re.compile(pattern, re.IGNORECASE)


def sanitize_dict(data: Any, depth: int = 0) -> Any:
    if depth > 4:
        return "[TRUNCATED]"
    if isinstance(data, dict):
        sanitized: dict[str, Any] = {}
        for idx, (k, v) in enumerate(data.items()):
            if idx >= 40:
                sanitized["_truncated"] = True
                break
            key_str = str(k)
            if key_str.lower() in SENSITIVE_KEYS:
                sanitized[key_str] = "[REDACTED]"
            else:
                sanitized[key_str] = sanitize_dict(v, depth + 1)
        return sanitized
    if isinstance(data, list):
        return [sanitize_dict(item, depth + 1) for item in data[:25]]
    if isinstance(data, str):
        return data[:300] + ("..." if len(data) > 300 else "")
    return data


def inspect_payload(
    text: str,
    custom_rules: Optional[Iterable[Any]] = None,
) -> ThreatFinding:
    if not text:
        return ThreatFinding(detected=False)

    bounded = text[:MAX_INSPECT_LENGTH]

    if custom_rules:
        for rule in custom_rules:
            if not getattr(rule, "is_active", False):
                continue
            try:
                compiled = compile_safe_pattern(rule.pattern)
                if compiled.search(bounded):
                    sev = getattr(rule.severity, "value", str(rule.severity))
                    act = getattr(rule.action, "value", str(rule.action))
                    rtype = getattr(rule.rule_type, "value", str(rule.rule_type))
                    return ThreatFinding(
                        detected=True,
                        threat_type=rtype,
                        severity=sev,
                        action=act,
                        rule_name=rule.rule_name,
                    )
            except re.error:
                continue

    for threat_type, regex, severity in BUILTIN_SIGNATURES:
        if regex.search(bounded):
            return ThreatFinding(
                detected=True,
                threat_type=threat_type,
                severity=severity,
                action="Block",
                rule_name=f"Builtin {threat_type} Shield",
            )

    return ThreatFinding(detected=False)
