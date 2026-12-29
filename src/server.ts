import { createApp } from "./app.js";
import { config } from "./config.js";
import { createPool } from "./db.js";

const db = createPool(config.databaseUrl);
const app = createApp({ db });

app.listen(config.port, () => {
  console.log(`PayFlow API listening on http://localhost:${config.port}`);
});
