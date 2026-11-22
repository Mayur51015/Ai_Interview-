-- ========================================================================
-- Migration: 014_create_live_room_states.sql
-- Description: Creates live_room_states table for durable cross-instance
--              room lifecycle tracking and reconnection grace handling.
-- ========================================================================

CREATE TABLE IF NOT EXISTS live_room_states (
    room_id VARCHAR(64) PRIMARY KEY,
    session_type ENUM('expert_interview', 'live_connect', 'ai_practice') NOT NULL DEFAULT 'expert_interview',
    reference_id VARCHAR(64) NULL,
    lifecycle_status ENUM('SCHEDULED', 'ACTIVE', 'TEMPORARILY_DISCONNECTED', 'DISCONNECTED', 'COMPLETED', 'CANCELLED') NOT NULL DEFAULT 'SCHEDULED',
    disconnected_user_id VARCHAR(36) NULL,
    disconnected_at TIMESTAMP NULL,
    grace_expires_at TIMESTAMP NULL,
    started_at TIMESTAMP NULL,
    completed_at TIMESTAMP NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_live_room_lifecycle (lifecycle_status),
    INDEX idx_live_room_grace (grace_expires_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
