FROM node:20-bookworm-slim
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev --ignore-scripts || npm install --omit=dev --ignore-scripts
COPY . .
# Bake the 3D engine for Beast Mode into the image (needs network at build time only)
RUN node scripts/get-three.js || echo "three.js will be downloaded on first use"
ENV PORT=3000 HOST=0.0.0.0 ORIN_ALLOW_LAN=1
EXPOSE 3000
VOLUME ["/root/orin-ide-projects"]
CMD ["node", "backend/server.js"]
