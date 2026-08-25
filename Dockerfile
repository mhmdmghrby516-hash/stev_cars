FROM node:20-alpine

WORKDIR /app

# Copy package files first for better caching
COPY package.json package-lock.json ./

# Install production dependencies only
RUN npm ci --omit=dev

# Copy the rest of the application
COPY . .

# Create images directory if it doesn't exist
RUN mkdir -p front/images

# Expose the port (Railway sets PORT env var)
EXPOSE 3000

# Start the application
CMD ["node", "app.js"]
