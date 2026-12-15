import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./thuis.css";
import App from "./App.jsx";

// Thema: eigen keuze onthouden, anders iPhone-instelling volgen.
const mq = window.matchMedia("(prefers-color-scheme: dark)");
export function applyTheme() {
  const pref = localStorage.getItem("thuis:theme");
  const dark = pref ? pref === "dark" : mq.matches;
  document.documentElement.classList.toggle("dark", dark);
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", dark ? "#07080A" : "#F4F3EF");
}
applyTheme();
mq.addEventListener("change", applyTheme);

if ("serviceWorker" in navigator && import.meta.env.PROD) {
  navigator.serviceWorker.register("/thuis/sw.js", { scope: "/thuis/" }).catch(() => {});
}

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
