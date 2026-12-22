from __future__ import annotations

from datetime import datetime, timedelta, timezone
import random

from sqlalchemy.orm import Session

from app.models import (
    APIKey,
    APIUsageStats,
    AlertSeverity,
    AuditLog,
    IPBlacklist,
    IPWhitelist,
    RateLimitRule,
    RequestLog,
    RuleAction,
    SecurityAlert,
    SecurityRule,
    SecurityRuleType,
    SystemSetting,
    User,
    UserRole,
)
from app.security.api_key_crypto import generate_api_key
from app.security.password import hash_password


DEFAULT_RATE_LIMITS = [
    ("/api/v1/auth/login", "POST", 5, 60),
    ("/api/v1/auth/register", "POST", 3, 60),
    ("/api/v1/demo/sensitive", "POST", 10, 60),
    ("/api/v1/demo/*", "ALL", 100, 60),
]

DEFAULT_SECURITY_RULES = [
    ("Block SQL Union / Tautology", SecurityRuleType.SQLI, r"(?i)(?:\bunion\s+select\b|\bor\s+1\s*=\s*1\b|\bdrop\s+table\b)", RuleAction.BLOCK, AlertSeverity.CRITICAL),
    ("Block Script Tag & Inline XSS", SecurityRuleType.XSS, r"(?i)(?:<\s*script\b|javascript:|onerror\s*=)", RuleAction.BLOCK, AlertSeverity.HIGH),
    ("Block Directory Traversal", SecurityRuleType.PATH_TRAVERSAL, r"(?i)(?:\.\./|\.\.\\|%2e%2e/)", RuleAction.BLOCK, AlertSeverity.HIGH),
    ("Alert Shell Command Injection", SecurityRuleType.COMMAND_INJECTION, r"(?:;\s*(?:cat|rm|curl|wget)\b|\$\([^)]{1,80}\))", RuleAction.BLOCK, AlertSeverity.CRITICAL),
    ("Log CRLF Header Injection", SecurityRuleType.HEADER_INJECTION, r"(?:%0d%0a|\r\n)", RuleAction.ALERT, AlertSeverity.MEDIUM),
]

DEFAULT_SETTINGS = {
    "global_rate_limit_rpm": {"value": 100, "desc": "Global default requests per minute for general endpoints"},
    "login_rate_limit_rpm": {"value": 5, "desc": "Login attempt threshold per minute per IP"},
    "max_failed_login_attempts": {"value": 5, "desc": "Failed attempts before temporary account lockout"},
    "lockout_minutes": {"value": 15, "desc": "Duration in minutes for temporary account lockout"},
    "log_retention_days": {"value": 30, "desc": "Number of days to retain detailed request telemetry"},
    "strict_validation_enabled": {"value": True, "desc": "Enforce strict input threat detection across API routes"},
    "auto_blacklist_on_critical": {"value": False, "desc": "Automatically blacklist IPs triggering Critical rules"},
    "csrf_enforcement_enabled": {"value": True, "desc": "Require X-CSRF-Token on cookie-authenticated refresh/logout"},
}


def ensure_baseline_defaults(db: Session) -> None:
    """Idempotently ensure core system settings, default rate limits, and WAF rules exist."""
    for endpoint, method, lim, win in DEFAULT_RATE_LIMITS:
        exists = db.query(RateLimitRule).filter(RateLimitRule.endpoint == endpoint, RateLimitRule.method == method).first()
        if not exists:
            db.add(RateLimitRule(endpoint=endpoint, method=method, limit=lim, time_window=win, is_active=True))

    for name, rtype, pattern, action, sev in DEFAULT_SECURITY_RULES:
        exists = db.query(SecurityRule).filter(SecurityRule.rule_name == name).first()
        if not exists:
            db.add(SecurityRule(rule_name=name, rule_type=rtype, pattern=pattern, action=action, severity=sev, is_active=True))

    for key, info in DEFAULT_SETTINGS.items():
        exists = db.query(SystemSetting).filter(SystemSetting.key == key).first()
        if not exists:
            db.add(SystemSetting(key=key, value={"v": info["value"]}, description=info["desc"]))

    db.commit()


def seed_presentation_demo_data(db: Session) -> dict:
    """Optional explicitly labeled demo dataset for internship presentation."""
    ensure_baseline_defaults(db)

    created_summary = {"users": 0, "keys": 0, "logs": 0, "alerts": 0}

    demo_accounts = [
        ("Alex Mercer", "admin@sentinel-demo.example", "sentinel_admin", "Sentinel@2026!", UserRole.ADMIN),
        ("Elena Vance", "dev@sentinel-demo.example", "elena_dev", "Developer@2026!", UserRole.DEVELOPER),
        ("Marcus Cole", "viewer@sentinel-demo.example", "marcus_soc", "Viewer@2026!", UserRole.VIEWER),
    ]
    users_by_name: dict[str, User] = {}
    for full_name, email, username, raw_pwd, role in demo_accounts:
        u = db.query(User).filter(User.username == username).first()
        if not u:
            u = User(
                full_name=full_name,
                email=email,
                username=username,
                password_hash=hash_password(raw_pwd),
                role=role,
                is_active=True,
            )
            db.add(u)
            db.flush()
            created_summary["users"] += 1
        users_by_name[username] = u

    dev_user = users_by_name["elena_dev"]
    admin_user = users_by_name["sentinel_admin"]

    sample_keys = [
        ("Payment Gateway Production [DEMO]", admin_user.id, ["demo:read", "demo:write", "metrics:read"], 250),
        ("Mobile Client Edge [DEMO]", dev_user.id, ["demo:read"], 120),
        ("CI Telemetry Worker [DEMO]", dev_user.id, ["demo:read", "demo:write"], 60),
    ]
    demo_keys: list[APIKey] = []
    for kname, uid, perms, rpm in sample_keys:
        k = db.query(APIKey).filter(APIKey.name == kname).first()
        if not k:
            _, khash, kprefix = generate_api_key()
            k = APIKey(
                key_hash=khash,
                key_prefix=kprefix,
                name=kname,
                user_id=uid,
                permissions=perms,
                rate_limit=rpm,
                is_active=True,
                expires_at=datetime.now(timezone.utc) + timedelta(days=90),
            )
            db.add(k)
            db.flush()
            created_summary["keys"] += 1
        demo_keys.append(k)

    # Whitelist / Blacklist samples
    if not db.query(IPWhitelist).filter(IPWhitelist.ip_address == "127.0.0.1").first():
        db.add(IPWhitelist(ip_address="127.0.0.1", description="Local Loopback SOC Gateway [DEMO]", is_active=True))
    if not db.query(IPBlacklist).filter(IPBlacklist.ip_address == "198.51.100.44").first():
        db.add(
            IPBlacklist(
                ip_address="198.51.100.44",
                reason="Automated credential stuffing scanner [DEMO]",
                is_active=True,
                expires_at=datetime.now(timezone.utc) + timedelta(days=7),
            )
        )

    # Telemetry sample logs only if RequestLog has fewer than 10 rows
    if db.query(RequestLog).count() < 10:
        now = datetime.now(timezone.utc)
        endpoints = ["/api/v1/demo/data", "/api/v1/demo/echo", "/api/v1/demo/sensitive", "/api/v1/keys", "/api/v1/auth/login"]
        methods = ["GET", "POST", "POST", "GET", "POST"]
        ips = ["203.0.113.10", "192.0.2.77", "198.51.100.44", "10.20.4.18", "172.16.8.90"]
        threats = [None, None, None, None, "SQLi", "XSS", "PathTraversal"]
        rng = random.Random(42)

        for i in range(48):
            idx = i % len(endpoints)
            threat = threats[i % len(threats)]
            if i % 9 == 0:
                status = 429
            elif threat:
                status = 403
            elif i % 11 == 0:
                status = 401
            else:
                status = 200
            ts = now - timedelta(minutes=(48 - i) * 18)
            k = demo_keys[i % len(demo_keys)]
            latency = round(rng.uniform(8.5, 92.0) + (45.0 if status >= 400 else 0.0), 2)
            db.add(
                RequestLog(
                    api_key_id=k.id,
                    endpoint=endpoints[idx],
                    method=methods[idx],
                    ip_address=ips[i % len(ips)],
                    user_agent="Sentinel-Demo-Client/1.0",
                    status_code=status,
                    response_time=latency,
                    request_data={"sample_event": True, "source": "demo_seed"},
                    is_threat=bool(threat),
                    threat_type=threat,
                    created_at=ts,
                )
            )
            created_summary["logs"] += 1

        for k in demo_keys:
            today = now.date()
            if not db.query(APIUsageStats).filter(APIUsageStats.api_key_id == k.id, APIUsageStats.date == today).first():
                db.add(
                    APIUsageStats(
                        api_key_id=k.id,
                        date=today,
                        total_requests=16,
                        successful_requests=11,
                        failed_requests=5,
                        blocked_requests=3,
                        average_response_time=34.2,
                    )
                )

    if db.query(SecurityAlert).count() == 0:
        sample_alerts = [
            ("SQLi Probe Blocked", AlertSeverity.CRITICAL, "Blocked UNION SELECT injection attempt on /api/v1/demo/echo [DEMO]", "198.51.100.44", demo_keys[0].id),
            ("Rate Limit Exceeded", AlertSeverity.HIGH, "Burst limit 100/min exceeded by client telemetry worker [DEMO]", "192.0.2.77", demo_keys[2].id),
            ("XSS Payload Neutralized", AlertSeverity.MEDIUM, "Blocked inline script payload in query parameters [DEMO]", "203.0.113.10", demo_keys[1].id),
            ("Invalid API Key Attempt", AlertSeverity.LOW, "Unrecognized API key prefix rejected at gateway [DEMO]", "172.16.8.90", None),
        ]
        for atype, sev, msg, ip, kid in sample_alerts:
            db.add(SecurityAlert(alert_type=atype, severity=sev, message=msg, ip_address=ip, api_key_id=kid))
            created_summary["alerts"] += 1

    db.add(
        AuditLog(
            user_id=admin_user.id,
            action="DEMO_SEED_EXECUTED",
            target_type="System",
            target_id="seed",
            ip_address="127.0.0.1",
            details={"note": "Explicit presentation demo dataset seeded"},
        )
    )
    db.commit()
    return created_summary
