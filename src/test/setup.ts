import { vi, beforeEach } from "vitest";

// Mock environment variables for tests
process.env.DATABASE_URL = "file:./test.db";

// Reset mocks between tests
beforeEach(() => {
  vi.clearAllMocks();
});
