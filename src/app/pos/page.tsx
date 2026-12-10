import type { Metadata } from "next";
import { PosClient } from "./PosClient";

export const metadata: Metadata = { title: "POS · Tentpole" };

export default function PosPage() {
  return <PosClient />;
}
