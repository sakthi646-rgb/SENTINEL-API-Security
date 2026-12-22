-- SENTINEL — API Security & Rate Limiting System
-- MySQL 8.x Database Initialization Script
-- Creates the dedicated database and least-privilege database user.
-- Never run destructive commands against unrelated databases.

CREATE DATABASE IF NOT EXISTS api_security_db
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

-- Replace 'CHANGE_ME_STRONG_PASSWORD' before executing in production or staging.
CREATE USER IF NOT EXISTS 'security_user'@'localhost'
  IDENTIFIED BY 'CHANGE_ME_STRONG_PASSWORD';

CREATE USER IF NOT EXISTS 'security_user'@'127.0.0.1'
  IDENTIFIED BY 'CHANGE_ME_STRONG_PASSWORD';

GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, ALTER, INDEX, REFERENCES, DROP
  ON api_security_db.* TO 'security_user'@'localhost';

GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, ALTER, INDEX, REFERENCES, DROP
  ON api_security_db.* TO 'security_user'@'127.0.0.1';

FLUSH PRIVILEGES;
