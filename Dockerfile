FROM node:22-slim
WORKDIR /app
COPY package.json package-lock.json* ./
COPY packages ./packages
COPY apps/server ./apps/server
COPY apps/web ./apps/web
COPY scripts ./scripts
RUN npm install --no-audit --no-fund && npm run build:web
ENV NODE_ENV=production PORT=8787 DATA_DIR=/app/data
VOLUME /app/data
EXPOSE 8787
CMD ["npx", "tsx", "apps/server/src/main.ts"]
