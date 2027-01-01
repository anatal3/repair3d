import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "../olgoo/final-v2/src/index.css";
import App from "./App";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
