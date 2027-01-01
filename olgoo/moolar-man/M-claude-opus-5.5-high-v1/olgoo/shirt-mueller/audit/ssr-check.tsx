import { renderToString } from "react-dom/server";
import App from "../src/ui/App";
const html = renderToString(<App />);
console.log(html.length, html.includes("الگوی پیراهن مردانه"), (html.match(/<path/g)||[]).length);
