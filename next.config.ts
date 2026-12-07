import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Solo la imagen de la instalación propia (Dockerfile) pide la salida autónoma; Vercel no cambia.
  output: process.env.NEXT_SALIDA === "standalone" ? "standalone" : undefined,
};

export default nextConfig;
