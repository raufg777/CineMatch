FROM node:22-bookworm-slim

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

COPY tsconfig.json ./
COPY src ./src
COPY public ./public
COPY mocks ./mocks

CMD ["npm", "run", "dev", "--", "--hostname", "0.0.0.0", "--webpack"]
