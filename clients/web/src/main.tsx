import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router";
import { AuthProvider } from "@untangph/auth/react";
import { App } from "./App";
import { createWebSession } from "./session";
import "./styles.css";
import "./public.css";

const session = createWebSession(
    import.meta.env.VITE_API_URL || `${window.location.origin}/v1`,
);
const root = document.getElementById("root");
if (!root) throw new Error("Application root is missing.");
createRoot(root).render(
    <StrictMode>
        <AuthProvider session={session}>
            <BrowserRouter>
                <App />
            </BrowserRouter>
        </AuthProvider>
    </StrictMode>,
);
