# MaVi AI Interview — WebRTC & Coturn Staging Connectivity Test Plan

## 1. Overview & Objective
This test plan provides comprehensive verification procedures to validate WebRTC audio, video, and screen-sharing reliability across varied network topologies, including symmetric NAT, 4G/5G mobile carriers, and strict enterprise firewalls where direct peer-to-peer (P2P) UDP connections are blocked.

---

## 2. Test Scenarios & Execution Matrix

```
+-----------+-----------------------------------+-----------------------------------+-------------------------------------------+
| Scenario  | Network Condition                 | Expected ICE Candidate Pair       | Verification Target                       |
+-----------+-----------------------------------+-----------------------------------+-------------------------------------------+
| 1. P2P    | Both peers on open/full-cone NAT  | srflx <-> srflx (STUN UDP:19302)  | Direct P2P media exchange; lowest latency |
| 2. TURN   | Restrictive Symmetric NAT / CGNAT | relay (TURN UDP:3478)             | Media relays via Coturn UDP port 3478     |
| 3. TCP    | Outbound UDP Blocked by Firewall  | relay (TURN TCP:3478)             | Media relays via Coturn TCP port 3478     |
| 4. TURNS  | Corporate Deep Packet Inspection  | relay (TURNS TLS:5349)            | Media relays via Coturn TLS port 5349     |
| 5. Grace  | Sudden network disconnect / drop  | 30s Grace Timer holds room state  | Seamless reconnection within grace window |
| 6. Exit   | Clean interview conclusion        | Session status set to 'completed' | TURN ports deallocated; room destroyed   |
+-----------+-----------------------------------+-----------------------------------+-------------------------------------------+
```

---

## 3. Step-by-Step Staging Test Procedures

### Scenario 1: Baseline Direct P2P Connectivity (Open NAT)
1. Peer A (Candidate) connects from Staging Network 1 (e.g. Office WiFi).
2. Peer B (Recruiter) connects from Staging Network 2 (e.g. Home Broadband).
3. Both peers join room via `/interview/live?roomId=<uuid>&role=candidate|recruiter`.
4. Open Chrome WebRTC diagnostics: `chrome://webrtc-internals`.
5. **Assertion:** Verify `selectedCandidatePair` displays `srflx` or `host` candidate pair. Audio and 720p/1080p video stream smoothly with `< 100ms` round-trip time (RTT).

### Scenario 2: Restrictive Symmetric NAT / Mobile Carrier (TURN UDP Relay)
1. Peer A connects via 4G/5G Mobile Hotspot (Carrier-Grade NAT / Symmetric NAT).
2. Peer B connects from corporate LAN behind symmetric NAT.
3. Observe ICE candidate gathering in browser console.
4. **Assertion:** Direct P2P fails due to symmetric port translation. WebRTC automatically falls back to Coturn TURN UDP relay:
   - In `chrome://webrtc-internals`, verify `candidateType` is `relay`.
   - Verify `relayProtocol` is `udp`.
   - Verify Coturn server IP (`turn.maviai.interview`) is the active remote relay address.

### Scenario 3: Enterprise Firewall with Outbound UDP Blocked (TURN TCP Relay)
1. On Peer A's machine, block all outbound UDP traffic using firewall rules:
   - *Windows (PowerShell as Admin):*
     ```powershell
     New-NetFirewallRule -DisplayName "Block UDP Staging" -Direction Outbound -Protocol UDP -Action Block
     ```
   - *Linux / macOS:*
     ```bash
     sudo iptables -A OUTPUT -p udp -j DROP
     ```
2. Initiate video interview between Peer A and Peer B.
3. **Assertion:**
   - STUN UDP binding requests fail as expected.
   - WebRTC automatically falls back to `turn:turn.maviai.interview:3478?transport=tcp`.
   - In `chrome://webrtc-internals`, verify active candidate pair is `relay` with `relayProtocol: tcp`.
   - Audio and video connect successfully with zero packet loss over TCP.
4. Remove the temporary UDP firewall block rule.

### Scenario 4: Restrictive Corporate DPI Proxy (TURNS over TLS Port 5349)
1. Simulate deep-packet-inspection corporate proxy by forcing WebRTC client configuration:
   - Set client configuration `iceTransportPolicy: 'relay'`.
   - Block TCP port 3478, leaving only port 5349 open.
2. **Assertion:**
   - WebRTC client connects to `turns:turn.maviai.interview:5349?transport=tcp`.
   - Validates TLS handshake against valid staging certificates.
   - Media exchange proceeds over encrypted TLS tunnel.

### Scenario 5: Disconnection Grace Period & Network Reconnection
1. During an active video interview, disconnect Peer A's network interface (disable WiFi or simulate network drop).
2. Peer B's client displays toast: `"Candidate temporarily disconnected. Waiting 30s for reconnection..."`.
3. In backend logs, verify `disconnectTimers.set('${roomId}:${userId}')` is active.
4. Re-enable Peer A's network within 20 seconds.
5. Peer A re-establishes WebSocket handshake and emits `join-room`.
6. **Assertion:**
   - Backend cancels the 30-second disconnect timer (`disconnectTimers.delete`).
   - Backend broadcasts `peer-reconnected` to Peer B.
   - WebRTC negotiation resumes without terminating the interview session or resetting interview scores.

### Scenario 6: Clean Room Teardown & Resource Deallocation
1. Recruiter clicks **"End Interview"**.
2. Client emits `end-interview` socket event.
3. **Assertion:**
   - Relational database `interview_requests` transitions status to `'completed'`.
   - Both clients receive `interview-ended` event and navigate to evaluation report.
   - WebRTC peer connection tracks are stopped (`track.stop()`) and peer connection closed (`pc.close()`).
   - Coturn deallocates relay channels (`channel-lifetime: 600s` or immediate teardown on channel close).

---

## 4. Verification Checklists & Metric Thresholds

- **Audio Latency:** `< 200 ms` end-to-end.
- **Video Bitrate:** Automatically adapted between `500 kbps` (poor network) and `2.5 Mbps` (optimal).
- **Packet Loss:** `< 2%` on direct P2P / TURN UDP; `0%` on TURN TCP.
- **Connection Establishment Time:** `< 1.8 seconds` on P2P; `< 2.5 seconds` on TURN relay.

