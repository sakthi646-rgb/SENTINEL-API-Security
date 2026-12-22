# SENTINEL System Architecture & Security Workflows

## 1. Authentication & Refresh Rotation Flow

```mermaid
sequenceDiagram
    participant U as Operator Browser
    participant A as FastAPI /api/v1/auth
    participant DB as MySQL (users & refresh_tokens)

    U->>A: POST /login (username_or_email, password)
    A->>DB: Verify Passlib bcrypt hash & check locked_until
    alt Invalid Password
        A->>DB: Increment failed_login_attempts (+ SecurityAlert)
        A-->>U: 401 Unauthorized (or 423 Locked >= 5 attempts)
    else Valid Password
        A->>DB: Store SHA-256 hashed refresh_token (JTI)
        A-->>U: 200 OK (JWT access_token + HttpOnly refresh cookie + sentinel_csrf_token)
    end
    U->>A: POST /refresh (X-CSRF-Token + refresh token)
    A->>DB: Mark old refresh token is_revoked=True, issue new pair
    Note over A,DB: Reusing a revoked refresh token triggers CRITICAL alert & revokes all user sessions
```

## 2. Gateway Rate Limiting & Threat Inspection Flow

```mermaid
flowchart TD
    Req["Incoming Request (/api/v1/*)"] --> SizeCheck{"Body <= 1MB & Valid Content-Type?"}
    SizeCheck -- No --> R413["Return 413 / 415"]
    SizeCheck -- Yes --> IPCheck{"Check Blacklist then Whitelist\n(Deny overrides Allow)"}
    IPCheck -- Blacklisted --> R403IP["Log BlacklistedIP + Alert -> Return 403"]
    IPCheck -- Allowed --> RateCheck{"Atomic UPDATE/INSERT on rate_limit_records\n(Skipped if Whitelisted)"}
    RateCheck -- Exceeded --> R429["Attach X-RateLimit-* & Retry-After -> Return 429"]
    RateCheck -- Within Quota --> WAF{"Bounded Regex Inspection\n(SQLi, XSS, Traversal, Cmd, Custom Rules)"}
    WAF -- Block Rule Matched --> R403WAF["Log Threat + SecurityAlert -> Return 403"]
    WAF -- Clean / Alert --> Route["Execute FastAPI Endpoint"]
    Route --> LogDB["Redact Sensitive Fields -> Save RequestLog & APIUsageStats -> Broadcast WS & Prometheus"]
```

## 3. Trusted Reverse Proxy Policy

Forwarded headers (`X-Forwarded-For`, `X-Real-IP`) are ignored unless the immediate socket peer IP belongs to `TRUSTED_PROXIES` configured in `.env`. This prevents client IP spoofing from bypassing per-IP rate limits or blacklists.
