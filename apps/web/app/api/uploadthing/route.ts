import { createRouteHandler } from "uploadthing/next";

import { uploadRouter } from "./router";

export const { GET, POST } = createRouteHandler({
  router: uploadRouter,

  // config: { ... },
});
