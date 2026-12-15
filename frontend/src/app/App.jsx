import { BrowserRouter, Routes, Route } from "react-router-dom";
import Header from "./Header";
import RolesProvider from "./RolesProvider";
import VerifyPage from "../features/verify/VerifyPage";
import IssuePage from "../features/issue/IssuePage";
import AdminPage from "../features/admin/AdminPage";

/**
 * Route map. Verify is the root on purpose: it is the public face — the page a
 * QR code lands on — and the only one that needs no wallet.
 */
export default function App() {
  return (
    <BrowserRouter>
      <RolesProvider>
        <Header />
        <main>
          <Routes>
            <Route path="/" element={<VerifyPage />} />
            <Route path="/issue" element={<IssuePage />} />
            <Route path="/admin" element={<AdminPage />} />
          </Routes>
        </main>
      </RolesProvider>
    </BrowserRouter>
  );
}
