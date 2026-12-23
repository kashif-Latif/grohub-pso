import { useEffect, useState } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { supabase } from "./lib/supabase";
import { Splash } from "./components/Loader";
import AppShell from "./components/AppShell";
import Login from "./pages/Login";
import Dashboard from "./pages/Dashboard";
import Sale from "./pages/Sale";
import Sales from "./pages/Sales";
import Stock from "./pages/Stock";
import Receive from "./pages/Receive";
import SendStock from "./pages/SendStock";
import Transfers from "./pages/Transfers";
import Products from "./pages/Products";
import Ledger from "./pages/Ledger";
import Expenses from "./pages/Expenses";
import DayClose from "./pages/DayClose";
import Reports from "./pages/Reports";
import Fbr from "./pages/Fbr";
import StockCount from "./pages/StockCount";
import Customers from "./pages/Customers";
import Suppliers from "./pages/Suppliers";
import Salespeople from "./pages/Salespeople";
import PurchaseOrders from "./pages/PurchaseOrders";
import SupplierReturns from "./pages/SupplierReturns";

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
        <Route path="expenses" element={<Expenses />} />
        <Route path="closing" element={<DayClose />} />
        <Route path="reports" element={<Reports />} />
        <Route path="fbr" element={<Fbr />} />
      </Route>
      <Route path="*" element={<Navigate to={session ? "/till" : "/login"} replace />} />
    </Routes>
  );
}
