# SENTINEL Database Entity-Relationship Diagram

```mermaid
erDiagram
    users ||--o{ api_keys : owns
    users ||--o{ refresh_tokens : maintains
    users ||--o{ password_reset_tokens : requests
    users ||--o{ security_alerts : triggers
    users ||--o{ audit_logs : performs
    api_keys ||--o{ request_logs : authenticates
    api_keys ||--o{ security_alerts : associated_with
    api_keys ||--o{ api_usage_stats : aggregates

    users {
        int id PK
        string full_name
        string email UK
        string username UK
        string password_hash
        enum role "ADMIN | DEVELOPER | VIEWER"
        boolean is_active
        int failed_login_attempts
        datetime locked_until
        datetime last_login
        datetime created_at
        datetime updated_at
    }

    api_keys {
        int id PK
        string key_hash UK
        string key_prefix
        string name
        int user_id FK
        json permissions
        int rate_limit
        boolean is_active
        datetime expires_at
        datetime last_used_at
        datetime created_at
        datetime updated_at
    }

    rate_limit_rules {
        int id PK
        string endpoint
        string method
        int limit_count
        int time_window
        boolean is_active
    }

    rate_limit_records {
        int id PK
        string identifier
        string endpoint
        string method
        int request_count
        datetime window_start
        datetime window_end
    }

    ip_whitelist {
        int id PK
        string ip_address UK
        string description
        boolean is_active
    }

    ip_blacklist {
        int id PK
        string ip_address UK
        string reason
        boolean is_active
        datetime expires_at
    }

    request_logs {
        int id PK
        int api_key_id FK
        string endpoint
        string method
        string ip_address
        int status_code
        float response_time
        json request_data
        boolean is_threat
        string threat_type
        datetime created_at
    }

    security_alerts {
        int id PK
        string alert_type
        enum severity "Low | Medium | High | Critical"
        text message
        string ip_address
        int user_id FK
        int api_key_id FK
        boolean is_resolved
        datetime resolved_at
        datetime created_at
    }

    security_rules {
        int id PK
        string rule_name UK
        enum rule_type
        string pattern
        enum action "Block | Log | Alert"
        enum severity
        boolean is_active
    }

    api_usage_stats {
        int id PK
        int api_key_id FK
        date date
        int total_requests
        int successful_requests
        int failed_requests
        int blocked_requests
        float average_response_time
    }
```
