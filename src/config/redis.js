"use strict";

const Redis = require("ioredis");
const logger = require("./logger");

let redisClient = null;

async function connectRedis() {
  try {
    redisClient = new Redis({
      host: process.env.REDIS_HOST || "localhost",
      port: parseInt(process.env.REDIS_PORT) || 6379,
      password: process.env.REDIS_PASSWORD || undefined,
      retryStrategy(times) {
        if (times > 3) {
          logger.warn("Redis connection failed after 3 retries. Running without cache.");
          return null; // stop retrying
        }
        return Math.min(times * 100, 3000);
      },
      enableOfflineQueue: false,
    });

    redisClient.on("connect", () => {
      logger.info("Redis connected");
    });

    redisClient.on("error", (err) => {
      logger.warn("Redis error (non-fatal):", err.message);
    });

    redisClient.on("close", () => {
      logger.warn("Redis connection closed");
    });

    // Test connection
    await redisClient.ping();
    return redisClient;
  } catch (error) {
    logger.warn("Redis unavailable, running without cache:", error.message);
    redisClient = null;
    return null;
  }
}

function getRedis() {
  return redisClient;
}

// Safe cache operations that fail gracefully
const cache = {
  async get(key) {
    if (!redisClient) return null;
    try {
      const value = await redisClient.get(key);
      return value ? JSON.parse(value) : null;
    } catch {
      return null;
    }
  },

  async set(key, value, ttlSeconds = 300) {
    if (!redisClient) return;
    try {
      await redisClient.setex(key, ttlSeconds, JSON.stringify(value));
    } catch {
      // ignore
    }
  },

  async del(key) {
    if (!redisClient) return;
    try {
      await redisClient.del(key);
    } catch {
      // ignore
    }
  },

  async delPattern(pattern) {
    if (!redisClient) return;
    try {
      const keys = await redisClient.keys(pattern);
      if (keys.length > 0) {
        await redisClient.del(...keys);
      }
    } catch {
      // ignore
    }
  },

  async flush() {
    if (!redisClient) return;
    try {
      await redisClient.flushdb();
    } catch {
      // ignore
    }
  },
};

module.exports = { connectRedis, getRedis, cache };
