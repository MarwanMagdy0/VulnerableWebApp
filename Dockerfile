# Use official Node image
FROM node:18-slim

# Create app directory
WORKDIR /usr/src/app

# Install app dependencies
COPY package.json package-lock.json* ./
RUN npm install --no-audit --no-fund

# Copy app source
COPY . .

# Ensure uploads and data directories exist
RUN mkdir -p /usr/src/app/uploads /usr/src/app/data

EXPOSE 3000

CMD ["node", "server.js"]
