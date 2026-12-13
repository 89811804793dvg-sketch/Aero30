FROM node:24-bookworm-slim
WORKDIR /app
COPY package.json ./
RUN npm install --omit=dev --omit=optional --ignore-scripts --no-audit --no-fund \
    && mkdir /data && chown node:node /data
COPY *.js *.mjs *.html *.css *.svg *.jpg ./
USER node
ENV HOST=0.0.0.0 PORT=3000 DB_PATH=/data/aero30.sqlite
VOLUME ["/data"]
EXPOSE 3000
CMD ["node", "server.mjs"]
