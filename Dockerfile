FROM node:24-bookworm-slim
WORKDIR /app
RUN mkdir /data && chown node:node /data
COPY package.json *.js *.mjs *.html *.css *.svg *.jpg ./
COPY pdfjs/ ./pdfjs/
COPY plates/ ./plates/
USER node
ENV HOST=0.0.0.0 PORT=3000 DB_PATH=/data/aero30.sqlite
VOLUME ["/data"]
EXPOSE 3000
CMD ["node", "server.mjs"]
