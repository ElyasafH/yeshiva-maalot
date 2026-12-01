import { useMemo } from "react";
import { parseRoute } from "./lib/route.js";
import Landing from "./Landing.jsx";
import YeshivaApp from "./YeshivaApp.jsx";
import PlatformApp from "./platform/PlatformApp.jsx";

export default function App() {
  const route = useMemo(() => parseRoute(window.location.pathname), []);
  if (route.name === "yeshiva") return <YeshivaApp key={route.slug} slug={route.slug} />;
  if (route.name === "platform") return <PlatformApp />;
  return <Landing />;
}
