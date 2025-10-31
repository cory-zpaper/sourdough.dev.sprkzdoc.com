FROM oven/bun:1.3

# Install system dependencies for PDF processing
USER root
RUN apt-get update && apt-get install -y \
    poppler-utils \
    && rm -rf /var/lib/apt/lists/*

# Set up working directory with proper permissions
WORKDIR /app
RUN chown -R bun:bun /app

USER bun

# Copy package files
COPY --chown=bun:bun package.json bun.lockb* ./
RUN bun install --production

# Copy application code
COPY --chown=bun:bun index.ts ./

# Expose port
EXPOSE 3000

# Set environment variables
ENV NODE_ENV=production
ENV PORT=3000
ENV VERSION=1.0.0

# Run with Bun runtime
CMD ["bun", "run", "index.ts"]
