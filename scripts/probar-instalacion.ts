// Prueba de humo de una instalación propia recién creada. Escribe datos ficticios: solo para
// instalaciones de prueba (exige PGPC_PRUEBA=1). La usa .github/workflows/instalador.yml.
import assert from "node:assert/strict";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { asignarContrasenaTemporal, conectar, invitar } from "./lib/invitacion";

const BUCKET = "resultados-convocatorias";
const CORREO = "prueba@example.com";

async function main() {
  assert.equal(process.env.PGPC_PRUEBA, "1", "Define PGPC_PRUEBA=1: esta prueba escribe datos.");
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const llave = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
  const admin = conectar();
  try {
    const { contrasena } = await asignarContrasenaTemporal(admin, CORREO, "ADMINISTRADOR");

    const galletas = new Map<string, string>();
    const sesion = createServerClient(url, llave, {
      cookies: {
        getAll: () => [...galletas].map(([name, value]) => ({ name, value })),
        setAll: (nuevas) => nuevas.forEach(({ name, value }) => galletas.set(name, value)),
      },
    });
    const entrada = await sesion.auth.signInWithPassword({ email: CORREO, password: contrasena });
    assert.ifError(entrada.error);
    console.log("✓ inicio de sesión");

    const cookie = [...galletas].map(([n, v]) => `${n}=${v}`).join("; ");
    const pagina = await fetch(`${url}/administracion/sistema`, { headers: { cookie }, redirect: "manual" });
    const html = await pagina.text();
    assert.equal(pagina.status, 200, "La aplicación no reconoció la sesión.");
    assert.match(html, /Almacenamiento de archivos/);
    assert.doesNotMatch(html, /No se pudo consultar la base|Sin él no se pueden cargar/);
    console.log("✓ la aplicación llega a la base y al almacenamiento");

    // El mismo camino de la carga de resultados: URL firmada con la sesión de la persona (políticas RLS).
    const ruta = `prueba/${Date.now()}.pdf`;
    const firma = await sesion.storage.from(BUCKET).createSignedUploadUrl(ruta);
    assert.ifError(firma.error);
    const archivo = new Blob(["%PDF-1.4 ficticio"], { type: "application/pdf" });
    const subida = await sesion.storage
      .from(BUCKET)
      .uploadToSignedUrl(ruta, firma.data!.token, archivo, { contentType: "application/pdf" });
    assert.ifError(subida.error);
    const descarga = await sesion.storage.from(BUCKET).download(ruta);
    assert.ifError(descarga.error);
    console.log("✓ carga y descarga de archivos");

    const invitacion = await invitar(admin, "invitado@example.com", "DOCENTE");
    const token = new URL(invitacion.enlace).searchParams.get("token_hash")!;
    const anonimo = createClient(url, llave, { auth: { persistSession: false } });
    const canje = await anonimo.auth.verifyOtp({ type: "invite", token_hash: token });
    assert.ifError(canje.error);
    console.log("✓ enlace de invitación");

    // El camino del login SIIAU: cuenta sin contraseña y sesión abierta desde el servidor (D-313).
    const alta = await admin.supabase.auth.admin.createUser({ email: "udg@example.com", email_confirm: true });
    assert.ifError(alta.error);
    const magico = await admin.supabase.auth.admin.generateLink({ type: "magiclink", email: "udg@example.com" });
    assert.ifError(magico.error);
    const abierta = await anonimo.auth.verifyOtp({ type: "email", token_hash: magico.data.properties!.hashed_token });
    assert.ifError(abierta.error);
    assert.equal(abierta.data.user?.id, alta.data.user!.id);
    console.log("✓ sesión sin contraseña (SIIAU)");

    const registro = await anonimo.auth.signUp({ email: "intruso@example.com", password: "Clave-ficticia-123" });
    assert.ok(registro.error, "El registro abierto debe estar desactivado.");
    const rest = await fetch(`${url}/rest/v1/Perfil`, { headers: { apikey: llave }, redirect: "manual" });
    assert.notEqual(rest.status, 200, "La Data API no debe estar expuesta.");
    console.log("✓ registro abierto y Data API cerrados");
  } finally {
    await admin.prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
