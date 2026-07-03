const rateLimitMap = new Map<string, { count: number, resetTime: number }>();

export const rateLimit = (ip: string, limit: number, windowMs: number) => {
  const now = Date.now();
  const record = rateLimitMap.get(ip);
  
  // Clean up old entries occasionally to prevent memory leak (basic implementation)
  if (Math.random() < 0.05) {
    for (const [key, val] of rateLimitMap.entries()) {
      if (now > val.resetTime) {
        rateLimitMap.delete(key);
      }
    }
  }
  
  if (!record || now > record.resetTime) {
    rateLimitMap.set(ip, { count: 1, resetTime: now + windowMs });
    return true;
  }
  
  if (record.count >= limit) {
    return false;
  }
  
  record.count += 1;
  return true;
};
