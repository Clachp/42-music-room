FROM node:22-alpine

WORKDIR /app

COPY package*.json ./

RUN npm install

COPY entrypoint.sh ./

EXPOSE 4000

RUN chmod +x ./entrypoint.sh

ENTRYPOINT ["./entrypoint.sh"]