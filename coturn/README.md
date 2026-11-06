# MaVi AI Interview — Coturn Deployment & Firewall Documentation

## 1. Overview
Coturn provides RFC 5766/5389 compliant STUN/TURN/TURNS media relay for the MaVi AI Interview platform. It ensures reliable peer-to-peer audio, video, and screen-sharing connectivity across restrictive symmetric NATs, mobile carrier networks (CGNAT), and enterprise firewalls where direct WebRTC P2P communication is blocked.

---

## 2. Firewall Port Mapping Specifications

To ensure uninterrupted WebRTC media exchange, the following firewall rules must be configured on the host/VPC security group:

```
+-----------+---------------+-------------------------+-----------------------------------------------------------+
| Port      | Protocol      | Direction               | Function / Description                                    |
+-----------+---------------+-------------------------+-----------------------------------------------------------+
| 3478      | UDP           | Inbound & Outbound      | Standard STUN/TURN binding requests & media allocation    |
| 3478      | TCP           | Inbound & Outbound      | TURN over TCP (traverses UDP-blocked networks)            |
| 5349      | TCP           | Inbound & Outbound      | TURNS over TLS (traverses deep-packet inspection firewalls)|
| 49152–    | UDP           | Inbound & Outbound      | Dynamic WebRTC media relay (SRTP audio & video streams)   |
| 65535     |               |                         |                                                           |
+-----------+---------------+-------------------------+-----------------------------------------------------------+
```

---

## 3. Ephemeral HMAC-SHA1 Credential Architecture (RFC 5766)

The application implements the **TURN REST API authentication specification**:
- The static shared secret (`COTURN_SHARED_SECRET`) is stored **strictly on the Coturn server and backend application environment**. It is **never** sent to the client.
- When an authenticated candidate or recruiter requests ICE servers via `GET /api/v1/live/ice-servers`:
  1. The backend generates a time-windowed username: `<expiry_timestamp>:<user_id>`.
  2. The backend computes the HMAC-SHA1 signature:
     $$\text{credential} = \text{Base64}\Big(\text{HMAC-SHA1}\big(\text{secret}, \text{username}\big)\Big)$$
  3. The backend returns the ICE server array with the time-limited `username` and `credential`.
  4. The client presents these ephemeral credentials to Coturn to allocate relay ports.
  5. Tokens expire automatically after the configured TTL (default: 86,400 seconds / 24 hours).

---

## 4. Internal Network SSRF Protection
The Coturn configuration (`coturn/turnserver.conf`) explicitly blocks relaying to private and loopback address ranges:
- `10.0.0.0/8`
- `172.16.0.0/12`
- `192.168.0.0/16`
- `127.0.0.0/8`
- `169.254.0.0/16` (AWS/GCP metadata endpoints)
- `::1`

This prevents attackers from exploiting WebRTC TURN allocations to scan internal microservices, databases, or cloud instance metadata.

