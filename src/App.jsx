import { lazy, useEffect, useState } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { supabase } from "./lib/supabase";
import { Splash } from "./components/Loader";
import AppShell from "./components/AppShell";
import Login from "./pages/Login";
import Dashboard from "./pages/Dashboard";
import Sale from "./pages/Sale";

// Screens other than the till load only when opened, so the till starts fast.
const Sales = lazy(() => import("./pages/Sales"));
const Stock = lazy(() => import("./pages/Stock"));
const Receive = lazy(() => import("./pages/Receive"));
const SendStock = lazy(() => import("./pages/SendStock"));
const Transfers = lazy(() => import("./pages/Transfers"));
const Products = lazy(() => import("./pages/Products"));
const Ledger = lazy(() => import("./pages/Ledger"));
const Expenses = lazy(() => import("./pages/Expenses"));
const DayClose = lazy(() => import("./pages/DayClose"));
const Reports = lazy(() => import("./pages/Reports"));
const Fbr = lazy(() => import("./pages/Fbr"));
const StockCount = lazy(() => import("./pages/StockCount"));
const Customers = lazy(() => import("./pages/Customers"));
const Suppliers = lazy(() => import("./pages/Suppliers"));
const Salespeople = lazy(() => import("./pages/Salespeople"));
const PurchaseOrders = lazy(() => import("./pages/PurchaseOrders"));
const SupplierReturns = lazy(() => import("./pages/SupplierReturns"));
const ShopLogins = lazy(() => import("./pages/ShopLogins"));
const Labels = lazy(() => import("./pages/Labels"));

export default function App() {
  const [session, setSession] = useState(undefined);

  useEffect(() => {
    if (!supabase) {
      setSession(null);
      return;
    }
    supabase.auth.getSession().then(({ data }) => setSession(data.session ?? null));
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s ?? null));
    return () => sub.subscription.unsubscribe();
  }, []);

  if (session === undefined) return <Splash label="Starting" />;

  return (
    <Routes>
      <Route path="/login" element={session ? <Navigate to="/till" replace /> : <Login />} />
      <Route path="/till" element={session ? <AppShell session={session} /> : <Navigate to="/login" replace />}>
        <Route index element={<Dashboard />} />
        <Route path="sale" element={<Sale />} />
        <Route path="sales" element={<Sales />} />
        <Route path="stock" element={<Stock />} />
        <Route path="receive" element={<Receive />} />
        <Route path="send" element={<SendStock />} />
        <Route path="transfers" element={<Transfers />} />
        <Route path="products" element={<Products />} />
        <Route path="ledger" element={<Ledger />} />
        <Route path="count" element={<StockCount />} />
        <Route path="customers" element={<Customers />} />
        <Route path="suppliers" element={<Suppliers />} />
        <Route path="salespeople" element={<Salespeople />} />
        <Route path="purchase-orders" element={<PurchaseOrders />} />
        <Route path="supplier-returns" element={<SupplierReturns />} />
        <Route path="logins" element={<ShopLogins />} />
        <Route path="labels" element={<Labels />} />
        <Route path="expenses" element={<Expenses />} />
        <Route path="closing" element={<DayClose />} />
        <Route path="reports" element={<Reports />} />
        <Route path="fbr" element={<Fbr />} />
      </Route>
      <Route path="*" element={<Navigate to={session ? "/till" : "/login"} replace />} />
    </Routes>
  );
}
