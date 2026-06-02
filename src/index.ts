import { Elysia, t } from "elysia";
import { swagger } from "@elysiajs/swagger";
import { cors } from "@elysiajs/cors";
import { jwt } from "@elysiajs/jwt";
import { db } from "./db/prisma";
import { userController } from "./controllers/user.controller";
import { pasienController } from "./controllers/pasien.controller";
import { poliController } from "./controllers/poli.controller";
import { jadwalController } from "./controllers/jadwal.controller";
import { antreanController } from "./controllers/antrean.controller";

const app = new Elysia()
  // Penanganan CORS untuk integrasi frontend
  .use(cors())

  // Konfigurasi JWT dengan nama 'jwt' dan waktu kadaluwarsa 3 hari (3d)
  .use(
    jwt({
      name: "jwt",
      secret: process.env.JWT_SECRET || "rahasia_super_aman_bridging_antrean_123!",
      exp: "3d",
    })
  )
  
  // Swagger UI untuk dokumentasi REST API otomatis
  .use(
    swagger({
      path: "/swagger",
      documentation: {
        info: {
          title: "Bridging Antrean REST API",
          description: "Dokumentasi REST API Antrean menggunakan Bun, ElysiaJS, dan Prisma ORM",
          version: "1.0.0",
        },
      },
    })
  )

  // Registrasi Controller
  .use(userController)
  .use(pasienController)
  .use(poliController)
  .use(jadwalController)
  .use(antreanController)

  // Welcome Route
  .get("/", () => {
    return {
      message: "API Bridging Antrean aktif",
      status: "Running",
      docs: "/swagger"
    };
  })

  // Endpoint /get-token (GET) dengan Custom Headers x-username dan x-password
  .get("/get-token", async ({ headers, jwt, set }) => {
    const username = headers["x-username"];
    const password = headers["x-password"];

    if (!username || !password) {
      set.status = 401;
      return {
        metadata: {
          message: "Username dan password diperlukan pada custom header (x-username & x-password)",
          code: 401
        }
      };
    }

    try {
      // Cari user berdasarkan username di database
      const user = await db.user.findUnique({
        where: { username }
      });

      // Jika user tidak ditemukan
      if (!user) {
        set.status = 401;
        return {
          metadata: {
            message: "Username atau password tidak valid",
            code: 401
          }
        };
      }

      // Verifikasi password hash bcrypt
      const isPasswordValid = await Bun.password.verify(password, user.password);
      if (!isPasswordValid) {
        set.status = 401;
        return {
          metadata: {
            message: "Username atau password tidak valid",
            code: 401
          }
        };
      }

      // Generate JWT Token dengan expiry 3 hari (sesuai konfigurasi plugin '3d')
      const token = await jwt.sign({
        id: user.id,
        username: user.username,
        name: user.name
      });

      return {
        response: {
          token: token
        },
        metadata: {
          message: "Ok",
          code: 200
        }
      };
    } catch (error: any) {
      set.status = 500;
      return {
        metadata: {
          message: "Terjadi kesalahan internal: " + error.message,
          code: 500
        }
      };
    }
  }, {
    headers: t.Object({
      "x-username": t.String({ error: "x-username header wajib diisi" }),
      "x-password": t.String({ error: "x-password header wajib diisi" })
    }),
    detail: {
      tags: ["Auth"],
      summary: "Mendapatkan JWT token dengan custom headers (x-username & x-password)"
    }
  })

  // Jalankan server
  .listen(process.env.PORT || 3000);

console.log(
  `🚀 Server berjalan di http://${app.server?.hostname}:${app.server?.port}`
);
console.log(
  `📖 Dokumentasi API Swagger tersedia di http://${app.server?.hostname}:${app.server?.port}/swagger`
);

