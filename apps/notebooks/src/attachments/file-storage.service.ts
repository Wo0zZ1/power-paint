import { Injectable } from "@nestjs/common";
import { ATTACHMENT_SIGNED_URL_TTL_SECONDS } from "@power-paint/contracts";
import { UTApi } from "uploadthing/server";

@Injectable()
export class FileStorageService {
  private readonly files = new UTApi();

  async deleteFile(key: string) {
    const result = await this.files.deleteFiles(key);
    if (!result.success) throw new Error("Attachment cleanup failed");
  }

  async generateSignedUrl(key: string) {
    const { ufsUrl } = await this.files.generateSignedURL(key, {
      expiresIn: ATTACHMENT_SIGNED_URL_TTL_SECONDS,
    });
    return ufsUrl;
  }
}
