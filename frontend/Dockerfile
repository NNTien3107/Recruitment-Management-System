FROM node:22-slim AS base

WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY . .

# Stage phát triển (local hot-reload)
FROM base AS development
EXPOSE 5173
CMD ["npm", "run", "dev", "--", "--host", "0.0.0.0"]

# Stage build production
FROM base AS builder
RUN npm run build

# Stage chạy production (Nginx serve static + proxy /api)
FROM nginx:1.27-alpine AS production
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /app/dist /usr/share/nginx/html
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
