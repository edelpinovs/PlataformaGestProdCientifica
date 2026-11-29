-- CreateEnum
CREATE TYPE "TipoHistorialCa" AS ENUM ('ALTA_INTEGRANTE', 'BAJA_INTEGRANTE', 'CAMBIO_LIDER');

-- CreateTable
CREATE TABLE "HistorialCa" (
    "id" SERIAL NOT NULL,
    "cuerpoId" INTEGER NOT NULL,
    "tipo" "TipoHistorialCa" NOT NULL,
    "profesorId" INTEGER,
    "liderAnteriorId" INTEGER,
    "fechaEfectiva" DATE NOT NULL,
    "registradoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actorId" UUID,
    "actorCorreo" TEXT NOT NULL,

    CONSTRAINT "HistorialCa_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "HistorialCa_cuerpoId_fechaEfectiva_idx" ON "HistorialCa"("cuerpoId", "fechaEfectiva");

-- AddForeignKey
ALTER TABLE "HistorialCa" ADD CONSTRAINT "HistorialCa_cuerpoId_fkey" FOREIGN KEY ("cuerpoId") REFERENCES "CuerpoAcademico"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HistorialCa" ADD CONSTRAINT "HistorialCa_profesorId_fkey" FOREIGN KEY ("profesorId") REFERENCES "Profesor"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HistorialCa" ADD CONSTRAINT "HistorialCa_liderAnteriorId_fkey" FOREIGN KEY ("liderAnteriorId") REFERENCES "Profesor"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- RLS para tablas nuevas
ALTER TABLE "HistorialCa" ENABLE ROW LEVEL SECURITY;
