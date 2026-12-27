import { Injectable } from "@nestjs/common";
import { ATTACHMENT_SIGNED_URL_TTL_SECONDS } from "@power-paint/contracts";
import { UTApi } from "uploadthing/server";

@Injectable()
export class FileStorageService {
  private readonly files = new UTApi();

  async generateSignedUrl(key: string) {
    const { ufsUrl } = await this.files.generateSignedURL(key, {
      expiresIn: ATTACHMENT_SIGNED_URL_TTL_SECONDS,
    });
    return ufsUrl;
  }
}
