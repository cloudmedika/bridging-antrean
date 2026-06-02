import { Elysia, t } from "elysia";
import { db } from "../db/prisma";

export const poliController = new Elysia({ prefix: "/api" })
  .group("/master-poli", (app) =>
    app
      // Get all master poli
      .get("/", async ({ set }) => {
        try {
          const poliList = await db.masterPoli.findMany({
            orderBy: { namaPoliklinik: "asc" }
          });
          return {
            success: true,
            message: "Berhasil mengambil daftar master poli",
            data: poliList,
          };
        } catch (error: any) {
          set.status = 500;
          return {
            success: false,
            message: "Gagal mengambil daftar master poli: " + error.message,
          };
        }
      }, {
        detail: {
          tags: ["Master Poli"],
          summary: "Mendapatkan semua daftar master poli",
        }
      })

      // Create new master poli
      .post("/", async ({ body, set }) => {
        try {
          // Cek apakah kode poli sudah terdaftar
          const existingKode = await db.masterPoli.findUnique({
            where: { kodePoli: body.kodePoli },
          });
          if (existingKode) {
            set.status = 400;
            return {
              success: false,
              message: `Kode Poli "${body.kodePoli}" sudah digunakan`,
            };
          }

          // Simpan master poli baru
          const newPoli = await db.masterPoli.create({
            data: {
              namaPoliklinik: body.namaPoliklinik,
              kodePoli: body.kodePoli,
            },
          });

          set.status = 201;
          return {
            success: true,
            message: "Master Poli berhasil disimpan",
            data: newPoli,
          };
        } catch (error: any) {
          set.status = 500;
          return {
            success: false,
            message: "Gagal menyimpan master poli: " + error.message,
          };
        }
      }, {
        body: t.Object({
          namaPoliklinik: t.String({ error: "Nama Poliklinik wajib diisi" }),
          kodePoli: t.String({ error: "Kode Poli wajib diisi" }),
        }),
        detail: {
          tags: ["Master Poli"],
          summary: "Menambahkan master poli baru",
        }
      })
  );
