import { Elysia, t } from "elysia";
import { db } from "../db/prisma";

export const userController = new Elysia({ prefix: "/api" })
  .group("/users", (app) =>
    app
      // Get all users (Read)
      .get("/", async () => {
        try {
          const users = await db.user.findMany({
            select: {
              id: true,
              username: true,
              name: true,
              createdAt: true,
              updatedAt: true,
            },
          });
          return {
            success: true,
            message: "Berhasil mengambil daftar user",
            data: users,
          };
        } catch (error: any) {
          return {
            success: false,
            message: "Gagal mengambil daftar user: " + error.message,
          };
        }
      }, {
        detail: {
          tags: ["User"],
          summary: "Mendapatkan semua daftar user",
        }
      })

      // Get single user by id (Read One)
      .get("/:id", async ({ params: { id }, set }) => {
        try {
          const user = await db.user.findUnique({
            where: { id },
            select: {
              id: true,
              username: true,
              name: true,
              createdAt: true,
              updatedAt: true,
            },
          });

          if (!user) {
            set.status = 404;
            return {
              success: false,
              message: `User dengan ID ${id} tidak ditemukan`,
            };
          }

          return {
            success: true,
            message: "Berhasil mengambil detail user",
            data: user,
          };
        } catch (error: any) {
          set.status = 500;
          return {
            success: false,
            message: "Gagal mengambil detail user: " + error.message,
          };
        }
      }, {
        params: t.Object({
          id: t.Numeric(),
        }),
        detail: {
          tags: ["User"],
          summary: "Mendapatkan detail user berdasarkan ID",
        }
      })

      // Create new user (Create)
      .post("/", async ({ body, set }) => {
        try {
          // Cek apakah username sudah digunakan
          const existingUser = await db.user.findUnique({
            where: { username: body.username },
          });

          if (existingUser) {
            set.status = 400;
            return {
              success: false,
              message: "Username sudah digunakan",
            };
          }

          // Hash password menggunakan bcrypt bawaan Bun
          const hashedPassword = await Bun.password.hash(body.password, {
            algorithm: "bcrypt",
            cost: 10,
          });

          // Simpan user baru ke database
          const newUser = await db.user.create({
            data: {
              username: body.username,
              password: hashedPassword,
              name: body.name || null,
            },
            select: {
              id: true,
              username: true,
              name: true,
              createdAt: true,
              updatedAt: true,
            },
          });

          set.status = 201;
          return {
            success: true,
            message: "User berhasil ditambahkan",
            data: newUser,
          };
        } catch (error: any) {
          set.status = 500;
          return {
            success: false,
            message: "Gagal menambahkan user: " + error.message,
          };
        }
      }, {
        body: t.Object({
          username: t.String({ minLength: 3, error: "Username minimal 3 karakter" }),
          password: t.String({ minLength: 6, error: "Password minimal 6 karakter" }),
          name: t.Optional(t.String()),
        }),
        detail: {
          tags: ["User"],
          summary: "Menambahkan user baru (Create)",
        }
      })

      // Update user by id (Update)
      .put("/:id", async ({ params: { id }, body, set }) => {
        try {
          // Cari user terlebih dahulu
          const user = await db.user.findUnique({
            where: { id },
          });

          if (!user) {
            set.status = 404;
            return {
              success: false,
              message: `User dengan ID ${id} tidak ditemukan`,
            };
          }

          const updateData: any = {};

          if (body.username !== undefined) {
            // Jika username diganti, cek keunikan
            if (body.username !== user.username) {
              const existingUsername = await db.user.findUnique({
                where: { username: body.username },
              });
              if (existingUsername) {
                set.status = 400;
                return {
                  success: false,
                  message: "Username sudah digunakan oleh user lain",
                };
              }
            }
            updateData.username = body.username;
          }

          if (body.name !== undefined) {
            updateData.name = body.name;
          }

          if (body.password !== undefined) {
            updateData.password = await Bun.password.hash(body.password, {
              algorithm: "bcrypt",
              cost: 10,
            });
          }

          // Update data di DB jika ada perubahan
          if (Object.keys(updateData).length === 0) {
            set.status = 400;
            return {
              success: false,
              message: "Tidak ada data yang dikirim untuk diperbarui",
            };
          }

          const updatedUser = await db.user.update({
            where: { id },
            data: updateData,
            select: {
              id: true,
              username: true,
              name: true,
              createdAt: true,
              updatedAt: true,
            },
          });

          return {
            success: true,
            message: "Data user berhasil diperbarui",
            data: updatedUser,
          };
        } catch (error: any) {
          set.status = 500;
          return {
            success: false,
            message: "Gagal memperbarui user: " + error.message,
          };
        }
      }, {
        params: t.Object({
          id: t.Numeric(),
        }),
        body: t.Object({
          username: t.Optional(t.String({ minLength: 3 })),
          password: t.Optional(t.String({ minLength: 6 })),
          name: t.Optional(t.String()),
        }),
        detail: {
          tags: ["User"],
          summary: "Memperbarui data user berdasarkan ID (Update)",
        }
      })

      // Delete user by id (Delete)
      .delete("/:id", async ({ params: { id }, set }) => {
        try {
          const user = await db.user.findUnique({
            where: { id },
          });

          if (!user) {
            set.status = 404;
            return {
              success: false,
              message: `User dengan ID ${id} tidak ditemukan`,
            };
          }

          await db.user.delete({
            where: { id },
          });

          return {
            success: true,
            message: `User dengan ID ${id} berhasil dihapus`,
          };
        } catch (error: any) {
          set.status = 500;
          return {
            success: false,
            message: "Gagal menghapus user: " + error.message,
          };
        }
      }, {
        params: t.Object({
          id: t.Numeric(),
        }),
        detail: {
          tags: ["User"],
          summary: "Menghapus user berdasarkan ID (Delete)",
        }
      })
  );
