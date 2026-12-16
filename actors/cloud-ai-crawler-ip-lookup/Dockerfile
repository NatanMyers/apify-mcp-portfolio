FROM apify/actor-node:22 AS builder

WORKDIR /usr/src/app
COPY package*.json ./
RUN npm install --include=dev --no-audit --no-fund
COPY tsconfig.json ./
COPY src ./src
RUN npm run build

FROM apify/actor-node:22

WORKDIR /usr/src/app
COPY package*.json ./
RUN npm install --omit=dev --no-audit --no-fund && npm cache clean --force
COPY --from=builder /usr/src/app/dist ./dist
COPY .actor ./.actor
COPY README.md ./

CMD ["node", "dist/main.js"]
