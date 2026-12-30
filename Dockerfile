FROM node:26-slim
WORKDIR /app
COPY index.html favicon.svg robots.txt package.json ./
COPY css css
COPY js js
COPY img img
COPY data data
COPY server server
COPY fuentes fuentes
RUN mkdir /datos && chown node:node /datos
USER node
ENV NODE_ENV=production HOST=0.0.0.0 PORT=4173 DATA_DIR=/datos TRUST_PROXY=1
VOLUME /datos
EXPOSE 4173
HEALTHCHECK CMD node -e "fetch('http://127.0.0.1:4173/api/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"
CMD ["node","server/index.cjs"]
