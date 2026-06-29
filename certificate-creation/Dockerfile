FROM node:26-slim

WORKDIR /app
RUN npm install node-forge@1.4.0 --save-exact
COPY create-ca.mjs .
COPY create-cert.mjs .
