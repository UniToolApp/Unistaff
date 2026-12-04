import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { ConfirmProvider } from "./components/ui/dialog";
import { MenuProvider } from "./components/ui/menu";
import { ToastProvider } from "./components/ui/toast";
import "./index.css";
import { DropProvider } from "./lib/drop";
import { I18nProvider } from "./lib/i18n";
import { JobProvider } from "./lib/job";
import { NavProvider } from "./lib/navprefs";
import { SessionProvider } from "./lib/session";
import { applyLook, readLook, ThemeProvider } from "./lib/theme";

// preferences before the first paint: no flash
applyLook(readLook());
document.documentElement.dir = (localStorage.getItem("unistaff.lang") || "ar") === "ar" ? "rtl" : "ltr";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <I18nProvider>
      <ThemeProvider>
        <ToastProvider>
          <ConfirmProvider>
            <MenuProvider>
              <SessionProvider>
                <NavProvider>
                  <JobProvider>
                    <DropProvider>
                      <App />
                    </DropProvider>
                  </JobProvider>
                </NavProvider>
              </SessionProvider>
            </MenuProvider>
          </ConfirmProvider>
        </ToastProvider>
      </ThemeProvider>
    </I18nProvider>
  </StrictMode>,
);
