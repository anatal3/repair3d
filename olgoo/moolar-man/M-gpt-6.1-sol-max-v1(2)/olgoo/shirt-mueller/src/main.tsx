import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./Bootstrap";
import "./base.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
