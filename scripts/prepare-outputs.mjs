// Runs before `npm run build` (npm's "prebuild" hook).
//
// The app reads its backend settings from amplify_outputs.json, which
// `npm run sandbox` writes on a developer's machine and which is not committed.
// Amplify Gen 3 hosting only runs `npm ci` and `npm run build`, so on the
// hosted build the file does not exist: copy in the settings for the backend
// the hosted site uses, from deploy/hill-backend-outputs.json.
//
// These settings are public (user pool and API IDs, bucket name); they end up
// in the JavaScript every visitor downloads. They contain no secrets.
import { copyFileSync, existsSync } from "node:fs";

const target = new URL("../amplify_outputs.json", import.meta.url);
const hosted = new URL("../deploy/hill-backend-outputs.json", import.meta.url);

if (existsSync(target)) {
  console.log("amplify_outputs.json found: building against it.");
} else if (existsSync(hosted)) {
  copyFileSync(hosted, target);
  console.log("amplify_outputs.json missing: using deploy/hill-backend-outputs.json (the hosted site's backend).");
} else {
  console.error("No backend settings: run `npm run sandbox:once`, or add deploy/hill-backend-outputs.json.");
  process.exit(1);
}
