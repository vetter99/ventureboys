# D80: the shared, hosted VentureBoys app (Fly.io). One process serves the web app and the API and runs the team.
# Build the web app.
FROM node:22-slim AS web
WORKDIR /app
COPY packages/domain packages/domain
COPY apps/web/package.json apps/web/package-lock.json apps/web/
RUN npm --prefix apps/web ci
COPY apps/web apps/web
RUN npm --prefix apps/web run build

# Run the server (TypeScript through tsx, as in development).
FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production HOSTED=1 DATA_DIR=/data PORT=8080
COPY packages/domain packages/domain
COPY apps/server/package.json apps/server/package-lock.json apps/server/
RUN npm --prefix apps/server ci --include=dev
COPY apps/server apps/server
COPY --from=web /app/apps/web/dist apps/web/dist
EXPOSE 8080
CMD ["npm", "--prefix", "apps/server", "start"]
