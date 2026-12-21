import { Route, Routes } from "react-router-dom";
import Landing from "./pages/Landing";
import Layout from "./components/Layout";
import Archive from "./pages/Archive";
import Intelligence from "./pages/Intelligence";
import Observatory from "./pages/Observatory";
import Sources from "./pages/Sources";
import Assistant from "./pages/Assistant";
import Documents from "./pages/Documents";

export default function App() {
  return (
    <Routes>
      <Route index element={<Landing />} />
      <Route element={<Layout />}>
        <Route path="observatory" element={<Observatory />} />
        <Route path="archive" element={<Archive />} />
        <Route path="intelligence" element={<Intelligence />} />
        <Route path="sources" element={<Sources />} />
        <Route path="documents" element={<Documents />} />
        <Route path="assistant" element={<Assistant />} />
      </Route>
    </Routes>
  );
}
