"use client";
import dynamic from "next/dynamic";
const ShirtStudio = dynamic(() => import("../../olgoo/shirt-mueller/src/App"), { ssr: false, loading: () => <main dir="rtl" style={{ minHeight: "100vh", display: "grid", placeItems: "center", background: "#f6f5f1", color: "#77886a", fontFamily: "Tahoma,sans-serif" }}><div style={{ textAlign: "center" }}><div style={{ color: "#c47d4d", fontSize: 34, marginBottom: 14 }}>اُلگو.</div><p style={{ fontSize: 13 }}>در حال آماده‌کردن میز الگو…</p></div></main> });
export default function StudioClient() { return <ShirtStudio/>; }
