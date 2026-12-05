FROM node:22-slim
WORKDIR /app
# 典籍导入：PDF 文字提取与扫描版 OCR（简繁中文、竖排繁体）
RUN apt-get update && apt-get install -y --no-install-recommends poppler-utils tesseract-ocr tesseract-ocr-chi-sim tesseract-ocr-chi-tra tesseract-ocr-chi-tra-vert && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json* ./
COPY packages ./packages
COPY apps/server ./apps/server
COPY apps/web ./apps/web
COPY scripts ./scripts
COPY books ./books
RUN npm install --no-audit --no-fund && npm run build:web
ENV NODE_ENV=production PORT=8787 DATA_DIR=/app/data
VOLUME /app/data
EXPOSE 8787
CMD ["npx", "tsx", "apps/server/src/main.ts"]
