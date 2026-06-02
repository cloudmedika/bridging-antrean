import { Elysia, t } from "elysia";
import { db } from "../db/prisma";

export const jadwalController = new Elysia({ prefix: "/api" })
  .group("/jadwal-dokter", (app) =>
    app
      // Get all jadwal dokter (dengan info poli)
      .get("/", async ({ set }) => {
        try {
          const jadwalList = await db.jadwalDokter.findMany({
            include: {
              poli: true // Menyertakan informasi master poli terkait
            },
            orderBy: [
              { hari: "asc" },
              { namaDokter: "asc" }
            ]
          });
          return {
            success: true,
            message: "Berhasil mengambil daftar jadwal dokter",
            data: jadwalList,
          };
        } catch (error: any) {
          set.status = 500;
          return {
            success: false,
            message: "Gagal mengambil daftar jadwal dokter: " + error.message,
          };
        }
      }, {
        detail: {
          tags: ["Jadwal Dokter"],
          summary: "Mendapatkan semua daftar jadwal dokter",
        }
      })

      // Create new jadwal dokter
      .post("/", async ({ body, set }) => {
        try {
          // Validasi keberadaan master poli terkait
          const existingPoli = await db.masterPoli.findUnique({
            where: { id: body.poliId },
          });
          if (!existingPoli) {
            set.status = 400;
            return {
              success: false,
              message: `Poli dengan ID ${body.poliId} tidak ditemukan`,
            };
          }

          // Simpan jadwal dokter baru
          const newJadwal = await db.jadwalDokter.create({
            data: {
              hari: body.hari,
              namaHari: body.namaHari,
              kodeDokter: body.kodeDokter,
              namaDokter: body.namaDokter,
              jamPraktek: body.jamPraktek,
              poliId: body.poliId,
            },
            include: {
              poli: true // Sertakan info poli pada response
            }
          });

          set.status = 201;
          return {
            success: true,
            message: "Jadwal dokter berhasil disimpan",
            data: newJadwal,
          };
        } catch (error: any) {
          set.status = 500;
          return {
            success: false,
            message: "Gagal menyimpan jadwal dokter: " + error.message,
          };
        }
      }, {
        body: t.Object({
          hari: t.Numeric({ error: "Hari (tipe number) wajib diisi" }),
          namaHari: t.String({ error: "Nama Hari wajib diisi" }),
          kodeDokter: t.String({ error: "Kode Dokter wajib diisi" }),
          namaDokter: t.String({ error: "Nama Dokter wajib diisi" }),
          jamPraktek: t.String({ error: "Jam Praktek wajib diisi" }),
          poliId: t.Numeric({ error: "Poli ID (tipe number) wajib diisi" }),
        }),
        detail: {
          tags: ["Jadwal Dokter"],
          summary: "Menambahkan jadwal dokter baru",
        }
      })
  );
