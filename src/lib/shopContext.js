import { createContext, useContext } from "react";

/**
 * The shop the signed-in screens are acting on. A cashier is fixed to the shop
 * they signed in to; an admin can switch it (see AppShell + Sidebar).
 */
export const ShopContext = createContext({ shop: null, setShop: () => {} });

export const useShop = () => useContext(ShopContext);
