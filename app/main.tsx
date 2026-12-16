import {createRoot} from "react-dom/client";
import Game from "./page";
import "./globals.css";

createRoot(document.getElementById("game")!).render(<Game/>);
