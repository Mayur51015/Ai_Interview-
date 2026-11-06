# ===================================================
# MaVi AI Interview Platform — Backend Dockerfile
# Production-ready Node.js 20 Alpine container
# ===================================================

FROM node:20-alpine AS base

# Install security updates and utilities
RUN apk update && apk upgrade && apk add --no-cache dumb-init wget curl

WORKDIR /usr/src/app

# Set production environment
ENV NODE_ENV=production
ENV PORT=5000

# Install dependencies first for optimal Docker layer caching
COPY package*.json ./
RUN npm ci --only=production && npm cache clean --force

# Copy application code
COPY . .

# Create logs directory and ensure appropriate permissions
RUN mkdir -p logs && chown -R node:node /usr/src/app

# Run as non-privileged user for container security
USER node

# Expose backend API and WebSocket port
EXPOSE 5000

# Container healthcheck targeting the production health check endpoint
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://localhost:5000/api/v1/health || exit 1

# Launch application using dumb-init for proper signal forwarding and PID 1 reaping
CMD ["dumb-init", "node", "server.js"]

