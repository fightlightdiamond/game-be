FROM node:22-bookworm

WORKDIR /app

COPY package.json package-lock.json ./
ENV HUSKY=0
RUN npm ci && npm rebuild bcrypt

COPY . .
RUN mkdir -p public \
  && npx nest build \
  && npx tsc -p tsconfig.services.build.json --pretty false

ENV NODE_ENV=production
EXPOSE 3003

CMD ["node", "dist/main.js"]
