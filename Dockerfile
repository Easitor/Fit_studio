FROM node:22-bookworm-slim
WORKDIR /app
ENV HOST=0.0.0.0 PORT=8081
COPY package.json server.js account-server.js advisor-server.js pilot-server.js config.js openai-provider.js ./
COPY index.html manifest.json sw.js ./
COPY js/ js/
COPY css/ css/
COPY icons/ icons/
USER node
EXPOSE 8081
CMD ["node","server.js"]
