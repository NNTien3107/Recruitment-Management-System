FROM node:22-slim AS base

# openssl cho Prisma, procps để Nest tắt tiến trình cũ khi hot-reload
RUN apt-get update -y && apt-get install -y openssl procps && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Stage phát triển (local hot-reload)
FROM base AS development
COPY package*.json ./
RUN npm ci
COPY . .
EXPOSE 3000
CMD ["sh", "-c", "npx prisma generate && npx prisma migrate deploy && npm run start:dev"]

# Stage build production
FROM base AS builder
COPY package*.json ./
RUN npm ci
COPY . .
RUN npx prisma generate && npm run build

# Stage chạy production (chỉ giữ production dependencies + dist + Prisma CLI đúng phiên bản)
FROM base AS production
ENV NODE_ENV=production
COPY package*.json ./
RUN npm ci --omit=dev && npm install --no-save prisma@6.19.3
COPY --from=builder /app/prisma ./prisma
COPY --from=builder /app/node_modules/.prisma ./node_modules/.prisma
COPY --from=builder /app/dist ./dist
RUN mkdir -p /app/uploads && chown -R node:node /app
USER node
EXPOSE 3000
CMD ["sh", "-c", "./node_modules/.bin/prisma migrate deploy && exec node dist/main"]
