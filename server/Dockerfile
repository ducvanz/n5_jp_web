FROM node:22-alpine
WORKDIR /app
COPY server.js .
RUN mkdir /data && chown node:node /data
USER node
ENV NODE_NO_WARNINGS=1
EXPOSE 3000
HEALTHCHECK --interval=10s --timeout=3s --start-period=5s CMD wget -qO- http://127.0.0.1:3000/api/health >/dev/null || exit 1
CMD ["node", "server.js"]
