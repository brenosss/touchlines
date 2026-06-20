FROM oven/bun:1-alpine AS deps
WORKDIR /app
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile

FROM oven/bun:1-alpine AS final
WORKDIR /app

COPY --from=deps /app/node_modules ./node_modules
COPY . .

# Bootstrap game data from the committed example snapshot
RUN cp -R src/example_data/. src/Data/

ENV NODE_ENV=production
ENV PORT=3000

EXPOSE 3000


CMD ["bun", "src/index.ts"]
