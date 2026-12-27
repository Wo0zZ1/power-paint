import { Body, Controller, Param, Post } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { recoverNotebookPageSchema } from "@power-paint/contracts";
import { createZodDto } from "nestjs-zod";

import { CurrentUserId } from "../currentUserId.decorator";

import { RecoveryService } from "./recovery.service";

class RecoverNotebookPageDto extends createZodDto(recoverNotebookPageSchema) {}

@ApiTags("notebook pages")
@Controller("api/notebook-pages")
export class RecoveryController {
  constructor(private readonly recovery: RecoveryService) {}

  @Post(":id/recovery-copy")
  createCopy(
    @Param("id") id: string,
    @Body() data: RecoverNotebookPageDto,
    @CurrentUserId() userId: string,
  ) {
    return this.recovery.createCopy(id, data, userId);
  }
}
