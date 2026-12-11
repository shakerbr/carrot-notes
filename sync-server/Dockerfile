FROM node:22-alpine

WORKDIR /app

COPY server.mjs ./server.mjs

RUN mkdir -p /data && chown -R node:node /data /app

USER node

ENV PORT=8787
ENV HOST=0.0.0.0
ENV DATA_DIR=/data

EXPOSE 8787

HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD wget -qO- http://127.0.0.1:8787/health || exit 1

CMD ["node", "server.mjs"]
