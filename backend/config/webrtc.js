const crypto = require('crypto');
const env = require('./env');

/**
 * Returns WebRTC ICE servers configuration.
 *
 * Implements RFC 5766 REST API ephemeral credentials:
 * - Secure time-windowed HMAC-SHA1 credentials generated exclusively on the backend.
 * - The static shared secret is strictly NEVER returned or exposed to the client.
 * - Supports STUN, TURN over UDP (low latency), TURN over TCP (firewall fallback),
 *   and TURNS over TLS on port 5349 (corporate restrictive proxies).
 *
 * @param {object|string} user - Authenticated user context or user ID
 * @returns {object} { iceServers, expiresAt, ttlSeconds }
 */
function getIceServers(user = null) {
  const iceServers = [];

  // 1. STUN Servers (always included for direct peer discovery)
  const stunUrls = env.STUN_SERVERS && env.STUN_SERVERS.length > 0
    ? env.STUN_SERVERS
    : [
        'stun:stun.l.google.com:19302',
        'stun:stun1.l.google.com:19302',
        'stun:stun2.l.google.com:19302',
      ];

  iceServers.push({ urls: stunUrls });

  const ttlSeconds = env.TURN_TTL_SECONDS || 3600; // 1 hour default (3600s, configurable up to 7200s)
  const expiryTimestamp = Math.floor(Date.now() / 1000) + ttlSeconds;
  const expiresAt = new Date(expiryTimestamp * 1000).toISOString();

  // 2. Ephemeral Coturn TURN / TURNS Credentials
  if (env.TURN_SECRET && env.TURN_HOST) {
    const userId = typeof user === 'string'
      ? user
      : (user?.id || user?.uuid || user?.mongoId || 'participant');

    // RFC 5766 REST API credential format: <timestamp>:<username>
    const username = `${expiryTimestamp}:${userId}`;
    const hmac = crypto.createHmac('sha1', env.TURN_SECRET);
    hmac.update(username);
    const credential = hmac.digest('base64');

    const host = env.TURN_HOST;
    const udpPort = env.TURN_PORT || 3478;
    const tlsPort = env.TURN_TLS_PORT || 5349;

    // A. TURN over UDP (Lowest latency for standard networks)
    iceServers.push({
      urls: [`turn:${host}:${udpPort}?transport=udp`],
      username,
      credential,
    });

    // B. TURN over TCP (Traverses networks blocking outbound UDP traffic)
    iceServers.push({
      urls: [`turn:${host}:${udpPort}?transport=tcp`],
      username,
      credential,
    });

    // C. TURNS over TLS/TCP (Traverses deep-packet-inspection corporate proxies)
    if (tlsPort) {
      iceServers.push({
        urls: [`turns:${host}:${tlsPort}?transport=tcp`],
        username,
        credential,
      });
    }
  } else if (env.TURN_SERVER_URL) {
    // 3. Static TURN Server Configuration Fallback (e.g. 3rd-party provider)
    const turnConfig = {
      urls: env.TURN_SERVER_URL,
    };
    if (env.TURN_USERNAME) {
      turnConfig.username = env.TURN_USERNAME;
    }
    if (env.TURN_CREDENTIAL) {
      turnConfig.credential = env.TURN_CREDENTIAL;
    }
    iceServers.push(turnConfig);
  }

  return {
    iceServers,
    expiresAt,
    ttlSeconds,
  };
}

module.exports = {
  getIceServers,
};
