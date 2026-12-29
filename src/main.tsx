import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App";
import { initCordovaAds } from "./game/ads";

// Warm up the Tapsell Cordova plugin as soon as the native bridge is ready.
document.addEventListener("deviceready", () => initCordovaAds(), { once: true });

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
