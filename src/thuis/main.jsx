import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./thuis.css";
import App from "./App.jsx";
import Login, { useAuth } from "./Login.jsx";

// Thema: eigen keuze onthouden, anders iPhone-instelling volgen.
const mq = window.matchMedia("(prefers-color-scheme: dark)");
export function applyTheme() {
  const pref = localStorage.getItem("thuis:theme");
  const dark = pref ? pref === "dark" : mq.matches;
  document.documentElement.classList.toggle("dark", dark);
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", dark ? "#07080A" : "#F4F3EF");
}
applyTheme();
localStorage.removeItem("thuis:ontwerp"); // keuze tussen twee ontwerpen bestaat niet meer
mq.addEventListener("change", applyTheme);

if ("serviceWorker" in navigator && import.meta.env.PROD) {
  navigator.serviceWorker.register("/thuis/sw.js", { scope: "/thuis/" }).catch(() => {});
}

// Inlog-poort: alleen als APP_PASSWORD in Vercel staat; anders opent de app direct.
function Gate() {
  const { auth, check } = useAuth();
  if (!auth) return <div className="login" />;
  if (auth.required && !auth.ok) return <Login onOk={check} />;
  return <App auth={auth} />;
}

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <Gate />
  </StrictMode>,
);
