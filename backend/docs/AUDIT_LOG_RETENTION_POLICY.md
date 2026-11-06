# MaVi AI Interview — Audit Log Retention & Cold Storage Archival Policy
**Document Version:** 1.1.0 (Hardened Verification Edition)  
**Phase:** 7 — Production Readiness, Infrastructure Hardening & Deployment Preparation  
**Workstream:** 4 — Audit Log Retention & Cold Storage Archival  
**Classification:** Information Governance & Security Compliance  

---

## 1. Executive Summary & Retention Mandate

The MaVi AI Interview platform maintains immutable audit trails across two dedicated MySQL relational tables:
1. `audit_logs`: User-level activity, authentication events, resume operations, and platform resource mutations.
2. `security_audit_logs`: Administrative governance actions, user status changes, account deletions, disaster recovery executions, and cold storage archival records.

### Retention Tier Architecture
| Storage Tier | Retention Window | Storage Medium | Query Latency | Purpose |
| :--- | :--- | :--- | :--- | :--- |
| **Hot Storage** | **0 to 90 Days** | MySQL Relational Store (`audit_logs`, `security_audit_logs`) | Real-time ($< 20\text{ms}$) | Immediate incident response, active admin dashboard inspection, real-time alerting. |
| **Cold Storage** | **90 Days to 7 Years** | Compressed NDJSON GZIP Archives with HMAC-SHA256 Signed Manifests | Low ($< 500\text{ms}$) | Regulatory compliance, historical forensics, legal discovery, annual audits. |

---

## 2. 90-Day Cutoff Logic & Timestamp Consistency

### 2.1 Single Consistent Cutoff Calculation
- The cutoff date is calculated once per run:
  $$\text{cutoffDate} = \text{Date.now}() - (\text{cutoffDays} \times 24 \times 60 \times 60 \times 1000)$$
- **Strict Query Boundary:** Candidate records are queried strictly with:
  ```sql
  SELECT * FROM audit_logs WHERE created_at < ? ORDER BY created_at ASC
  SELECT * FROM security_audit_logs WHERE created_at < ? ORDER BY created_at ASC
  ```
- **Invariant Assertion:** Before writing any archive, the engine iterates through all retrieved records and asserts:
  $$\forall r \in \text{records}, \quad \text{created\_at}(r) < \text{cutoffDate}$$
  If even a single record has $\text{created\_at} \ge \text{cutoffDate}$, the operation **aborts immediately** with a `CUTOFF_VIOLATION`.
- **Date Range Authenticity:** `manifest.dateRange.earliest` and `manifest.dateRange.latest` are computed strictly from the timestamps of actual archived records, guaranteeing that $\text{latest} < \text{cutoffDate}$.

---

## 3. Archive Format & Cryptographic Tamper-Evidence

### 3.1 File Structure & Naming
Cold archives are generated in timestamped directories under `backend/archives/audit/audit_archive_<YYYY-MM-DD_HH-MM-SS>/`:
```
backend/archives/audit/audit_archive_2026-11-06_15-37-23/
├── manifest.json                  # Cryptographic manifest signed with HMAC-SHA256
├── audit_logs.ndjson.gz           # Gzipped Newline-Delimited JSON of audit_logs
└── security_audit_logs.ndjson.gz  # Gzipped Newline-Delimited JSON of security_audit_logs
```

### 3.2 Atomic Directory Staging
To prevent corrupted or incomplete archives in case of process termination:
1. Files are initially written to `.tmp_audit_archive_<timestamp>/`.
2. The staging archive undergoes full self-verification (`verifyArchive`).
3. Only upon successful cryptographic verification is the directory atomically renamed to `audit_archive_<timestamp>/`.
4. Staging directories (`.tmp_*`) are ignored by listing and search queries.

### 3.3 Key Versioning, Recursive Canonical Serialization & Verification
- **Key Versioning:** Manifests carry `keyVersion: "v1"` (or `"v2"`, etc.).
- **Recursive Canonical Serialization:** The manifest metadata is canonicalized using an RFC 8785 subset algorithm:
  - All nested object keys are recursively sorted in ascending lexicographical order (`dateRange`, `checksums`, `recordCounts`, `policy`, `checksums.auditLogs`, etc.).
  - Array element order is strictly preserved.
  - `manifestSignature` is excluded from the signable payload.
  - Undefined and function properties are omitted.
- **HMAC-SHA256 Signature:** Computed over the canonical JSON string using `crypto.createHmac('sha256', secret)`. Any alteration to nested metadata (e.g. byte counts, checksums, date ranges) breaks the signature.
- **Constant-Time Comparison:** Evaluated using `crypto.timingSafeEqual` with buffer length validation to prevent side-channel timing attacks.
- **Key Rotation & Historical Verification:**
  - Active signing key is identified by version (`AUDIT_SIGNING_SECRET_V1`, `AUDIT_SIGNING_SECRET_V2`).
  - Historical archives signed with `v1` continue to verify against `AUDIT_SIGNING_SECRET_V1` indefinitely.
  - Signing keys are strictly excluded from manifests, error payloads, and logs.
  - **Key Backup & Recovery Procedure:** Signing keys must be stored in encrypted key vaults (e.g. AWS KMS, HashiCorp Vault, or Google Secret Manager). To recover historical archives during disaster recovery, the corresponding versioned key is restored to the environment configuration.

---

## 4. Archive-Only Default & Purge Protection Barrier

### 4.1 Strict Archive-Only Mode
By default, the archival service operates in **Archive-Only mode** (`deleteHotRecords: false`):
- Records older than 90 days are copied into cold archives.
- **Zero records are deleted from hot database storage**.
- Archival never removes active or unverified records.

### 4.2 Exact ID Purge Protection Barrier & Transaction Isolation
Purging hot records requires documented management authorization and **BOTH** of the following explicit parameters:
1. `--enable-purge`
2. `--confirm-purge "CONFIRM_PURGE_HOT_AUDIT_LOGS_OLDER_THAN_<cutoffDays>"`

If the confirmation token is missing or mismatched, **the operation terminates immediately at step 0 with zero deletions**.

Furthermore, hot deletion only executes if:
1. The cold archive file was completely generated and finalized.
2. Immediate self-verification passes 100% of SHA-256 checksums and row counts.
3. **Exact Archived ID Purge:** Deletions are bounded strictly by the exact IDs that exist in the verified archive (`id IN (...) AND created_at < ?`), executed in chunked batches of 500 inside an ACID database transaction. It does NOT delete arbitrary ranges or unverified IDs.
4. **Purge is NOT exposed through any HTTP API or frontend route**. It is strictly a protected CLI tool.

---

## 5. Cold Storage Search & Administrative Export APIs

Administrative users (`role = 'ADMIN'`) can search and export cold storage audit archives via dedicated endpoints:

| Endpoint | Method | Role | Description |
| :--- | :---: | :---: | :--- |
| `/api/v1/admin/audit-logs/archives` | `GET` | `ADMIN` | Lists all cold storage audit archives with record counts and signature validity. |
| `/api/v1/admin/audit-logs/cold-search` | `GET` | `ADMIN` | Streams and searches compressed archives using query filters (`search`, `action`, `userId`, `startDate`, `endDate`). |
| `/api/v1/admin/audit-logs/archive` | `POST` | `ADMIN` | Triggers on-demand archival job with configurable `cutoffDays` (Archive-Only). |
| `/api/v1/admin/audit-logs/archives/:id/download` | `GET` | `ADMIN` | Streams cold archive file for compliance export (protected against path traversal and symlinks). |
| `/api/v1/admin/audit-logs/archives/:id/verify` | `POST` | `ADMIN` | Runs cryptographic verification on a cold archive on demand. |

### 5.1 Sensitive Data & PII Redaction
Cold storage search results automatically sanitize sensitive keys (passwords, JWT tokens, access secrets, credentials) across nested objects and arrays in both `details` and `affected_records` to `[REDACTED_PII]` prior to returning payloads to the frontend or API consumers.

### 5.2 Symlink & Directory Containment Protection
The download endpoint strictly verifies:
- Archive ID matches `^audit_archive_[a-zA-Z0-9_\-]+$`.
- File name is in the whitelist (`manifest.json`, `audit_logs.ndjson.gz`, `security_audit_logs.ndjson.gz`).
- Target file and archive directory are not symbolic links (`lstat.isSymbolicLink() === false`).
- Canonical realpath (`fs.realpathSync`) resides strictly within the configured archive root.

### 5.3 Access Audit Logging & Non-Recursion
Every administrative cold search and archive download records an audit entry in `audit_logs` (`action = 'COLD_AUDIT_SEARCH'` / `'COLD_AUDIT_DOWNLOAD'`).
Because these logs are created at `NOW()`, their `created_at` timestamp is newer than any 90-day retention cutoff, guaranteeing they can never cause recursive archival loops.

---

## 6. Secondary Independent Storage Clarification

- **Supported Storage Type:** The `--destination` parameter and `AUDIT_COLD_STORAGE_PATH` environment variable support **independent filesystem destinations** (such as separate physical drives, network-attached storage / NFS / SMB shares, or cloud-backed storage mounts like AWS `s3fs` / GCP `gcsfuse`).
- **Integrity Validation:** Every file copied to secondary storage is digested at the destination; the copy is only considered successful if `sha256(destination) === sha256(source)`.
- **Cloud Direct Integration Note:** Native cloud REST API uploads (AWS S3 SDK, GCP Cloud Storage Client) are architectural options for future cloud deployments, but are currently handled via mounted paths. No direct cloud API integration is claimed.
