import { createServer } from "./http/server.js";
import { config } from "./config.js";

createServer().listen(config.port, () => {
  console.log(`ecomm-store listening on http://localhost:${config.port}`);
});
