import { createContext, useContext } from "react";

/**
 * Everything a signed-in screen needs: the session, the person's profile, the
 * shop they're acting on, the list they can switch to, and whether they're an
 * admin. Provided by AppShell, read with useApp().
 */
export const AppContext = createContext(null);
export const useApp = () => useContext(AppContext);
