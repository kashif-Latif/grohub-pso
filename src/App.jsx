import { useEffect, useState } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { supabase } from "./lib/supabase";
import Login from "./pages/Login";
import Till from "./pages/Till";

export default function App() {
  // undefined = still checking, null = signed out
  const [session, setSession] = useState(undefined);

  useEffect(() => {
    if (!supabase) {
      setSession(null);
      return;
    }
    supabase.auth.getSession().then(({ data }) => setSession(data.session ?? null));
    const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => setSession(s ?? null));
    return () => sub.subscription.unsubscribe();
  }, []);

  if (session === undefined) {
    return <div className="min-h-full bg-counter" aria-busy="true" />;
  }

  return (
    <Routes>
      <Route path="/login" element={session ? <Navigate to="/till" replace /> : <Login />} />
      <Route path="/till" element={session ? <Till session={session} /> : <Navigate to="/login" replace />} />
      <Route path="*" element={<Navigate to={session ? "/till" : "/login"} replace />} />
    </Routes>
  );
}
