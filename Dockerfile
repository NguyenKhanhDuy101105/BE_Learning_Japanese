# Stage 1: Build TypeScript & Generate Prisma Client
FROM node:20-alpine AS builder
WORKDIR /app

COPY package.json package-lock.json* ./
COPY prisma ./prisma/

RUN npm ci
COPY . .

# Generate Prisma Client và compile TS sang JS
RUN npx prisma generate
RUN npm run build

# Stage 2: Production Runner
FROM node:20-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production

COPY package.json package-lock.json* ./
COPY prisma ./prisma/

# Chỉ cài dependencies chạy thực tế và generate lại Prisma Client cho môi trường prod
RUN npm ci --omit=dev && npx prisma generate

# Copy code đã biên dịch từ Stage 1
COPY --from=builder /app/dist ./dist

EXPOSE 8080
ENV PORT=8080

CMD ["node", "dist/server.js"]