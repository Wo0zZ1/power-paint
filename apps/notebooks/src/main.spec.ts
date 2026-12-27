import "reflect-metadata";

jest.mock("@nestjs/core", () => {
  const actual = jest.requireActual<typeof import("@nestjs/core")>(
    "@nestjs/core",
  );
  return {
    ...actual,
    NestFactory: {
      ...actual.NestFactory,
      create: jest.fn().mockResolvedValue({
        use: jest.fn(),
        listen: jest.fn().mockResolvedValue(undefined),
      }),
    },
  };
});

jest.mock("@nestjs/swagger", () => {
  const actual = jest.requireActual<typeof import("@nestjs/swagger")>(
    "@nestjs/swagger",
  );
  return {
    ...actual,
    SwaggerModule: {
      ...actual.SwaggerModule,
      createDocument: jest.fn(),
      setup: jest.fn(),
    },
  };
});

import { randomUUID } from "node:crypto";
import type { AddressInfo } from "node:net";

import type { INestApplication } from "@nestjs/common";
import { Body, Controller, Module, Post } from "@nestjs/common";

import * as main from "./main";
import { RecoveryController } from "./pages/recovery.controller";
import { RecoveryService } from "./pages/recovery.service";

const recovery = { createCopy: jest.fn() };

@Controller("api/body-limit-probe")
class BodyLimitProbeController {
  @Post()
  create(@Body() body: unknown) {
    return body;
  }
}

@Module({
  controllers: [RecoveryController, BodyLimitProbeController],
  providers: [{ provide: RecoveryService, useValue: recovery }],
})
class BodyLimitModule {}

const actualNestFactory = jest.requireActual<typeof import("@nestjs/core")>(
  "@nestjs/core",
).NestFactory;

describe("Notebook JSON body limits", () => {
  let app: INestApplication;
  let origin: string;

  beforeAll(async () => {
    const exported: unknown = Reflect.get(main, "configureBodyLimits");
    const configureBodyLimits =
      typeof exported === "function"
        ? (exported as (application: INestApplication) => void)
        : undefined;
    app = await actualNestFactory.create(BodyLimitModule, {
      bodyParser: configureBodyLimits === undefined,
      logger: false,
    });
    configureBodyLimits?.(app);
    await app.listen(0, "127.0.0.1");
    const address = app.getHttpServer().address() as AddressInfo;
    origin = `http://127.0.0.1:${address.port}`;
  }, 30_000);

  afterAll(async () => app?.close());

  beforeEach(() => {
    recovery.createCopy.mockReset();
    recovery.createCopy.mockResolvedValue({ id: "recovered-page" });
  });

  const post = (path: string, body: unknown) =>
    fetch(origin + path, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-user-id": "user-1",
      },
      body: JSON.stringify(body),
    });

  it("Принимает валидный recovery-copy больше 100 КиБ", async () => {
    const pageId = randomUUID();
    const input = {
      title: "Recovered",
      clientPageId: randomUUID(),
      operationId: randomUUID(),
      state: "A".repeat(150 * 1024),
    };

    const response = await post(
      `/api/notebook-pages/${pageId}/recovery-copy`,
      input,
    );

    expect(response.status).toBe(201);
    expect(recovery.createCopy).toHaveBeenCalledWith(
      pageId,
      expect.objectContaining({ state: input.state }),
      "user-1",
    );
  });

  it("Отклоняет recovery-copy выше согласованного лимита", async () => {
    const response = await post(
      `/api/notebook-pages/${randomUUID()}/recovery-copy`,
      {
        title: "Too large",
        clientPageId: randomUUID(),
        operationId: randomUUID(),
        state: "A".repeat(46 * 1024 * 1024),
      },
    );

    expect(response.status).toBe(413);
    expect(recovery.createCopy).not.toHaveBeenCalled();
  }, 30_000);

  it("Сохраняет лимит 100 КиБ для остальных JSON routes", async () => {
    const response = await post("/api/body-limit-probe", {
      value: "A".repeat(150 * 1024),
    });

    expect(response.status).toBe(413);
  });
});
