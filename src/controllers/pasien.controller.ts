import { Elysia, t } from "elysia";
import { db } from "../db/prisma";

export const pasienController = new Elysia({ prefix: "/api" })
  .group("/pasien", (app) =>
    app
      // Get all pasien
      .get("/", async ({ set }) => {
        try {
          const pasienList = await db.pasien.findMany({
            orderBy: { createdAt: "desc" }
          });
          return {
            success: true,
            message: "Berhasil mengambil daftar pasien",
            data: pasienList,
          };
        } catch (error: any) {
          set.status = 500;
          return {
            success: false,
            message: "Gagal mengambil daftar pasien: " + error.message,
          };
        }
      }, {
        detail: {
          tags: ["Pasien"],
          summary: "Mendapatkan semua daftar pasien",
        }
      })

      // Create new pasien
      .post("/", async ({ body, set }) => {
        try {
          // Cek apakah NIK sudah terdaftar
          const existingNik = await db.pasien.findUnique({
            where: { nik: body.nik },
          });
          if (existingNik) {
            set.status = 400;
            return {
              success: false,
              message: "NIK sudah terdaftar di sistem",
            };
          }

          // Cek apakah No RM sudah terdaftar
          const existingNorm = await db.pasien.findUnique({
            where: { norm: body.norm },
          });
          if (existingNorm) {
            set.status = 400;
            return {
              success: false,
              message: "Nomor RM sudah terdaftar di sistem",
            };
          }

          // Simpan pasien baru
          const newPasien = await db.pasien.create({
            data: {
              nik: body.nik,
              nomorkartu: body.nomorkartu || null,
              norm: body.norm,
              noHp: body.noHp,
            },
          });

          set.status = 201;
          return {
            success: true,
            message: "Pasien berhasil disimpan",
            data: newPasien,
          };
        } catch (error: any) {
          set.status = 500;
          return {
            success: false,
            message: "Gagal menyimpan pasien: " + error.message,
          };
        }
      }, {
        body: t.Object({
          nik: t.String({ error: "NIK wajib diisi" }),
          nomorkartu: t.Optional(t.Nullable(t.String())),
          norm: t.String({ error: "Nomor RM wajib diisi" }),
          noHp: t.String({ error: "No HP wajib diisi" }),
        }),
        detail: {
          tags: ["Pasien"],
          summary: "Menambahkan pasien baru",
        }
      })
  );
