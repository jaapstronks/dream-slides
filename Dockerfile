FROM node:20-alpine

WORKDIR /app

# Install only production deps (there are currently none, but this keeps Docker builds stable if you add deps later)
COPY package.json package-lock.json* ./
RUN npm install --omit=dev || npm install

# App source
COPY . .

ENV NODE_ENV=production
ENV PORT=4177
ENV HOST=0.0.0.0

EXPOSE 4177

CMD ["node", "server/server.js"]


