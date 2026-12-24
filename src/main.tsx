import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
// index.css also pulls in Sonido, in the cascade order it needs.
import "./index.css";

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
