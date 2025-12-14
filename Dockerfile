FROM node:20-alpine

WORKDIR /app

# Install only production deps (there are currently none, but this keeps Docker builds stable if you add deps later)
COPY package.json package-lock.json* ./
# `npm install` triggers `postinstall`, which needs this script present.
COPY scripts/vendor-phosphor.js ./scripts/vendor-phosphor.js
COPY shared/phosphor-icons.js ./shared/phosphor-icons.js
RUN npm install --omit=dev || npm install

# App source
COPY . .

ENV NODE_ENV=production
ENV PORT=4177
ENV HOST=0.0.0.0

EXPOSE 4177

CMD ["node", "server/server.js"]


