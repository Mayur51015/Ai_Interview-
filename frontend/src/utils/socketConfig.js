/**
 * Resolves the Socket.io connection URL dynamically.
 * Prioritizes VITE_SOCKET_URL and VITE_API_URL environment variables,
 * gracefully falling back to same-origin in production (behind Nginx reverse proxy),
 * or current hostname:5000 in local development mode.
 * Strictly eliminates hardcoded 'localhost' dependencies and supports SSR/testing environments.
 */
export const getSocketBaseUrl = () => {
  const envObj = (typeof import.meta !== 'undefined' && import.meta.env)
    ? import.meta.env
    : (typeof process !== 'undefined' && process.env ? process.env : {});

  if (envObj.VITE_SOCKET_URL) {
    return envObj.VITE_SOCKET_URL;
  }
  if (envObj.VITE_API_URL) {
    return envObj.VITE_API_URL;
  }
  if (typeof window !== 'undefined') {
    // In local Vite dev mode on port 5173, point to backend on port 5000
    if (window.location.port === '5173') {
      return `${window.location.protocol}//${window.location.hostname}:5000`;
    }
    // In production behind reverse proxy (Nginx/Cloudflare/ALB), connect to current origin
    return window.location.origin;
  }
  return '';
};

export default getSocketBaseUrl;
