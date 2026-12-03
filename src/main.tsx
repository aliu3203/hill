import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Amplify } from "aws-amplify";
import outputs from "../amplify_outputs.json";
import "@aws-amplify/ui-react/styles.css";
import "maplibre-gl/dist/maplibre-gl.css";
import "./styles.css";
import { Root } from "./Root";

// amplify_outputs.json is written by `npm run sandbox` (or the Amplify Hosting
// build) and says where this environment's Cognito, AppSync and S3 live.
Amplify.configure(outputs);

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Root />
  </StrictMode>,
);
