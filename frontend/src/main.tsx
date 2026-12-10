import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { getTheme } from "./lib/storage";
import "./styles/tokens.css";
import "./styles/app.css";
import "./styles/editor.css";
import "./styles/subtitle.css";

document.documentElement.setAttribute("data-theme", getTheme());

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
