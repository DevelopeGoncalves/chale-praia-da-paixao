import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "../styles/style.css";
import "../styles/admin.css";
import { ToastProvider } from "../components/Toast.jsx";
import App from "./App.jsx";
import { registrarSW } from "./push.js";

registrarSW(); // app instalável + notificações

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <ToastProvider>
      <App />
    </ToastProvider>
  </StrictMode>
);
