import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Session, createMemoryStorage } from "@untangph/auth";
import { AuthProvider } from "@untangph/auth/react";
import { App } from "./App";
import "./styles.css";

const session = new Session(
    createMemoryStorage(),
    import.meta.env.VITE_API_URL || "http://127.0.0.1:8000/v1",
);
const root = document.getElementById("root");
if (!root) throw new Error("Application root is missing.");
createRoot(root).render(
    <StrictMode>
        <AuthProvider session={session}>
            <App />
        </AuthProvider>
    </StrictMode>,
);
