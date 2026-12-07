FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY index.html vite.config.js ./
COPY src ./src
COPY server/analysis.js ./server/analysis.js
RUN npm run build

FROM node:24-bookworm-slim
ENV NODE_ENV=production HOST=0.0.0.0 PORT=4100 DATA_DIR=/app/data APP_MODE=demo
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev && mkdir -p /app/data && chown node:node /app/data
COPY --from=build /app/dist ./dist
COPY server ./server
COPY reference/policies/lender-policy-reference-2026-11-24.json ./reference/policies/lender-policy-reference-2026-11-24.json
USER node
EXPOSE 4100
CMD ["node","server/index.js"]
