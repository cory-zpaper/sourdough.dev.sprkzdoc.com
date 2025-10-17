FROM oven/bun:1.3
WORKDIR /app

# Copy package files
COPY package.json bun.lockb* ./
RUN bun install --production

# Copy application code
COPY index.ts ./

# Expose port
EXPOSE 3000

# Set environment variables
ENV NODE_ENV=production
ENV PORT=3000
ENV VERSION=1.0.0

# Run with Bun runtime
CMD ["bun", "run", "index.ts"]
