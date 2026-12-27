import { Injectable } from "@nestjs/common";
import type { CreateAttachmentData } from "@power-paint/contracts";

import { PrismaService } from "../prisma.service";

@Injectable()
export class AttachmentRepository {
  constructor(private readonly prisma: PrismaService) {}

  create(pageId: string, uploadedBy: string, data: Omit<CreateAttachmentData, "receipt">) {
    return this.prisma.client.attachment.create({
      data: { pageId, uploadedBy, ...data, verified: true },
    });
  }

  findById(id: string) {
    return this.prisma.client.attachment.findUnique({ where: { id } });
  }

  findByPage(pageId: string) {
    return this.prisma.client.attachment.findMany({
      where: { pageId },
      orderBy: { createdAt: "asc" },
    });
  }
}
