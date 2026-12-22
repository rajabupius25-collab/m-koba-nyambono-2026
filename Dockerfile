# Multi-stage hardened full-stack Dockerfile for M-KOBA Nyambono (NYASECO)
FROM node:22-alpine AS builder
WORKDIR /app
COPY package.json package-lock.json* bun.lock* ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:22-alpine AS runtime
ENV NODE_ENV=production
ENV PORT=8080
WORKDIR /app
COPY package.json package-lock.json* bun.lock* ./
RUN npm ci --omit=dev && npm cache clean --force
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/server.ts ./server.ts
COPY --from=builder /app/firebase-applet-config.json ./firebase-applet-config.json
# Run with least privilege as non-root user
USER node
EXPOSE 8080
CMD ["node", "server.ts"]
