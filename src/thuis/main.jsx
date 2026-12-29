import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./thuis.css";
import App from "./App.jsx";
import { pasToe } from "./thema.js";
import { volgNieuweVersie } from "./nieuweVersie.js";
import Login, { useAuth } from "./Login.jsx";

pasToe();
volgNieuweVersie(() => location.hash === "#wand"); // elders kun je iets aan het invullen zijn
localStorage.removeItem("thuis:ontwerp"); // keuze tussen twee ontwerpen bestaat niet meer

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
