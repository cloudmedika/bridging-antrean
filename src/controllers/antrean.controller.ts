import { Elysia, t } from "elysia";
import { db } from "../db/prisma";
import { jwt } from "@elysiajs/jwt";

// Fungsi helper untuk generate string alphanumeric acak
function generateAlphanumeric(length: number): string {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
  let result = "";
  for (let i = 0; i < length; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
}

export const antreanController = new Elysia({ prefix: "/api" })
  // Kita perlu memanggil plugin jwt lagi di scope ini agar fungsi verifikasinya mengenali format
  .use(
    jwt({
      name: "jwt",
      secret: process.env.JWT_SECRET || "rahasia_super_aman_bridging_antrean_123!",
    })
  )
  .post("/ambil-antrean", async ({ headers, body, jwt, set }) => {
    // 1. Validasi Header (Token dan Username)
    const token = headers["x-token"];
    const username = headers["x-username"];

    if (!token || !username) {
      set.status = 401;
      return {
        metadata: { message: "Header x-token dan x-username wajib diisi", code: 401 }
      };
    }

    const payload = await jwt.verify(token);
    if (!payload) {
      set.status = 401;
      return {
        metadata: { message: "Token tidak valid atau sudah kadaluwarsa", code: 401 }
      };
    }

    // (Opsional) pastikan token benar-benar milik username yang dikirim
    if (payload.username !== username) {
      set.status = 401;
      return {
        metadata: { message: "Token tidak sesuai dengan username", code: 401 }
      };
    }

    try {
      // 2. Tahap 1: Cari Pasien berdasarkan NIK
      const pasien = await db.pasien.findUnique({
        where: { nik: body.nik }
      });

      if (!pasien) {
        set.status = 202; // Pasien tidak ditemukan
        return {
          metadata: { message: "Pasien tidak ditemukan", code: 202 }
        };
      }

      // 3. Tahap 2: Cari Jadwal Praktek Dokter
      const dateObj = new Date(body.tanggalperiksa);
      const hariInt = dateObj.getDay(); // Mendapatkan id hari (0 = Minggu, 1 = Senin, dst)
      const kodeDokterStr = body.kodedokter.toString();

      const jadwal = await db.jadwalDokter.findFirst({
        where: {
          hari: hariInt,
          kodeDokter: kodeDokterStr,
          jamPraktek: body.jampraktek,
          poli: {
            kodePoli: body.kodepoli
          }
        },
        include: {
          poli: true
        }
      });

      if (!jadwal) {
        set.status = 201; // Jadwal dokter tidak ada
        return {
          metadata: { message: "Jadwal dokter tidak ada atau sudah tutup", code: 201 }
        };
      }

      // 4. Tahap 3: Cegah pengambilan antrean double di hari dan jadwal yang sama
      const existingAntrean = await db.antrean.findFirst({
        where: {
          pasienId: pasien.id,
          jadwalDokterId: jadwal.id,
          tanggalPeriksa: dateObj
        }
      });

      if (existingAntrean) {
        set.status = 201;
        return {
          metadata: { message: "Antrean hanya bisa diambil 1 kali oleh pasien pada jadwal yang sama", code: 201 }
        };
      }

      // 5. Tahap 4: Urutkan antrean, generate nomor dan kode booking
      const countAntrean = await db.antrean.count({
        where: {
          jadwalDokterId: jadwal.id,
          tanggalPeriksa: dateObj
        }
      });

      const angkaAntrean = countAntrean + 1;
      const inisialPoli = jadwal.poli.namaPoliklinik.charAt(0).toUpperCase() || "A";
      const nomorAntrean = `${inisialPoli}-${angkaAntrean}`;

      // Buat kode booking (misal Format: DDMMYY + InisialPoli + 3 karakter random)
      const d = dateObj.getDate().toString().padStart(2, '0');
      const m = (dateObj.getMonth() + 1).toString().padStart(2, '0');
      const yy = dateObj.getFullYear().toString().slice(-2);
      const randomStr = generateAlphanumeric(3);
      const kodeBooking = `${d}${m}${yy}${inisialPoli}${randomStr}`;

      // Hitung sisa kuota (default kuota = 30)
      const kuotaJkn = 30;
      const kuotaNonJkn = 30;
      let sisaKuotaJkn = kuotaJkn;
      let sisaKuotaNonJkn = kuotaNonJkn;

      // Logika pengurangan kuota bisa dipisah sesuai jeniskunjungan, contoh sederhana ini mengurang total yg ada
      if (body.jeniskunjungan === 1) { // 1 Misal Rujukan JKN
        sisaKuotaJkn = Math.max(0, kuotaJkn - angkaAntrean);
      } else { // Selainnya kita kurangi non-JKN
        sisaKuotaNonJkn = Math.max(0, kuotaNonJkn - angkaAntrean);
      }

      // 6. Tahap 5: Estimasi waktu dilayani (epoch timestamp millisecond)
      const jamMulaiStr = jadwal.jamPraktek.split("-")[0].trim(); // Ambil dari "08:00 - 16:00" -> "08:00"
      const [jam, menit] = jamMulaiStr.split(":").map(Number);
      
      const estimasiDate = new Date(dateObj); // Kloning tanggal
      estimasiDate.setHours(jam, menit, 0, 0); // Set ke jam buka
      
      // Berikan selisih 6 menit dari antrean sebelumnya
      estimasiDate.setMinutes(estimasiDate.getMinutes() + (angkaAntrean - 1) * 6);
      const estimasiDilayaniEpoch = estimasiDate.getTime();

      // 7. Tahap 6: Simpan ke DB
      const newAntrean = await db.antrean.create({
        data: {
          kodeBooking: kodeBooking,
          nomorAntrean: nomorAntrean,
          angkaAntrean: angkaAntrean,
          tanggalPeriksa: dateObj,
          jenisKunjungan: body.jeniskunjungan.toString(),
          nomorReferensi: body.nomorreferensi || null,
          estimasiDilayani: estimasiDilayaniEpoch.toString(),
          sisaKuotaJkn: sisaKuotaJkn,
          kuotaJkn: kuotaJkn,
          sisaKuotaNonJkn: sisaKuotaNonJkn,
          kuotaNonJkn: kuotaNonJkn,
          keterangan: "Peserta harap 30 menit lebih awal guna pencatatan administrasi.",
          pasienId: pasien.id,
          jadwalDokterId: jadwal.id
        }
      });

      // 8. Berikan respons sukses
      set.status = 200;
      return {
        response: {
          nomorantrean: nomorAntrean,
          angkaantrean: angkaAntrean,
          kodebooking: kodeBooking,
          norm: pasien.norm,
          namapoli: jadwal.poli.namaPoliklinik,
          namadokter: jadwal.namaDokter,
          estimasidilayani: estimasiDilayaniEpoch,
          sisakuotajkn: sisaKuotaJkn,
          kuotajkn: kuotaJkn,
          sisakuotanonjkn: sisaKuotaNonJkn,
          kuotanonjkn: kuotaNonJkn,
          keterangan: newAntrean.keterangan
        },
        metadata: {
          message: "Ok",
          code: 200
        }
      };

    } catch (error: any) {
      set.status = 500;
      return {
        metadata: { message: "Terjadi kesalahan sistem: " + error.message, code: 500 }
      };
    }
  }, {
    headers: t.Object({
      "x-token": t.String({ error: "Header x-token wajib diisi" }),
      "x-username": t.String({ error: "Header x-username wajib diisi" })
    }),
    body: t.Object({
      nomorkartu: t.Optional(t.String()),
      nik: t.String({ error: "NIK wajib diisi" }),
      nohp: t.String({ error: "Nomor HP wajib diisi" }),
      kodepoli: t.String({ error: "Kode Poli wajib diisi" }),
      norm: t.String({ error: "Nomor RM wajib diisi" }),
      tanggalperiksa: t.String({ error: "Tanggal periksa wajib diisi (format: YYYY-MM-DD)" }),
      kodedokter: t.Union([t.String(), t.Numeric()], { error: "Kode dokter wajib diisi" }),
      jampraktek: t.String({ error: "Jam praktek wajib diisi" }),
      jeniskunjungan: t.Numeric({ error: "Jenis kunjungan wajib diisi (number)" }),
      nomorreferensi: t.Optional(t.String())
    }),
    detail: {
      tags: ["Antrean"],
      summary: "Membuat / mengambil antrean BPJS (POST)"
    }
  });
