jest.mock("pg", () => ({
  ...jest.requireActual("pg"),
  Pool: jest.fn(),
}));

import { createPrismaClient } from "@power-paint/db/client";
import { Pool } from "pg";

test("Пул Prisma создаётся с UTC-сессией независимо от TimeZone базы", () => {
  const fakePool = { end: jest.fn().mockResolvedValue(undefined) };
  jest.mocked(Pool).mockImplementation(() => fakePool as never);

  createPrismaClient("postgresql://user:password@localhost:5432/db");

  expect(Pool).toHaveBeenCalledWith({
    connectionString: "postgresql://user:password@localhost:5432/db",
    options: "-c TimeZone=UTC",
  });
});
